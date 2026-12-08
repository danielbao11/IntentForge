/// <reference types="@cloudflare/workers-types" />
import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { settings } from "../eval/language-context.mjs";
import { frozenEvaluation } from "./frozen-evaluation.ts";
import {
  frozenBudgetPolicy,
  frozenOperator,
  frozenRoom,
  reserveFrozenAttempt,
} from "./frozen-budget.ts";
import {
  bindingInput,
  checkBindingInput,
  attemptReservation,
} from "./model-input.ts";
import {
  createApp,
  createRoom,
  joinRoom,
  admitRoom,
  bootstrapSecret,
  roomTemplate,
  json,
  failure,
  originCheck,
  readBody,
  authenticated,
} from "../server/http.ts";
import { load } from "../server/model.ts";
import {
  type Store,
  type SqlValue,
  initialize,
  demand,
  reserveAttempt,
  purge,
  Problem,
} from "../server/store.ts";
import { type Provider } from "../server/ai.ts";
import { readBindingReply } from "./model-reply.ts";

interface Env {
  ROOMS: DurableObjectNamespace;
  GATE: DurableObjectNamespace;
  ASSETS: Fetcher;
  AI?: Ai;
  VERIFIED_FREE_AI?: string;
  FROZEN_EVAL_ALLOWANCE_UTC_DAY?: string;
  FROZEN_EVAL_ELECTION?: string;
}
function sqlite(ctx: DurableObjectState, checkAvailable?: () => void): Store {
  return {
    rows(query, ...args: SqlValue[]) {
      checkAvailable?.();
      return ctx.storage.sql.exec(query, ...args).toArray() as Record<
        string,
        SqlValue
      >[];
    },
    transaction(fn) {
      checkAvailable?.();
      return ctx.storage.transactionSync(fn);
    },
  };
}
const globalGate = (env: Env) =>
  env.GATE.get(env.GATE.idFromName("utc-budget-and-room-admission"));
const getRoom = (env: Env, key: string) =>
  env.ROOMS.get(env.ROOMS.idFromName(key));
function internal(path: string, data: unknown) {
  return new Request("https://authority.internal/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

// No public route forwards arbitrary input to this coordinator.
export class Gate extends DurableObject<Env> {
  store: Store;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = sqlite(ctx);
    this.store.transaction(() => initialize(this.store));
  }
  async fetch(req: Request) {
    try {
      const path = new URL(req.url).pathname;
      purge(this.store);
      if (path.startsWith("/frozen/")) {
        const provider = modelProvider(this.env, this.store);
        return frozenEvaluation(
          req,
          provider && { ...provider, settings },
          this.store,
          frozenBudgetPolicy(
            this.env.FROZEN_EVAL_ALLOWANCE_UTC_DAY,
            Date.now(),
            this.env.FROZEN_EVAL_ELECTION,
          ),
        );
      }
      const b = await readBody(req);
      if (path === "/create")
        return json(
          admitRoom(
            this.store,
            String(b.peer),
            bootstrapSecret(b.bootstrapKey),
            roomTemplate(b.template),
          ),
        );
      else if (path === "/reserve" || path === "/reserve-frozen")
        reserveAttempt(
          this.store,
          String(b.room),
          String(b.actor),
          attemptReservation,
        );
      else throw new Problem(404, "not_found", "Unknown admission action.");
      return json({ ok: true });
    } catch (e) {
      return failure(e);
    }
  }
}
const model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
function modelProvider(env: Env, localGate?: Store): Provider | undefined {
  // Deployment intentionally has neither an AI binding nor this attestation by default.
  if (!env.AI || env.VERIFIED_FREE_AI !== "free-account-and-model-verified-v1")
    return undefined;
  const ai = env.AI;
  return {
    model,
    supportsReadbacks: true,
    checkInput: checkBindingInput,
    async reserve(room, actor) {
      if (localGate) {
        demand(
          room === frozenRoom && actor === frozenOperator,
          403,
          "permission_denied",
          "This binding admits only the frozen evaluator.",
        );
        reserveFrozenAttempt(
          localGate,
          env.FROZEN_EVAL_ALLOWANCE_UTC_DAY,
          Date.now(),
          env.FROZEN_EVAL_ELECTION,
        );
        return;
      }
      const answer = await globalGate(env).fetch(
        internal("reserve", { room, actor }),
      );
      demand(
        answer.ok,
        429,
        "quota_exhausted",
        "The inference reservation could not be made. Use the structured editor.",
      );
    },
    async run(system, context) {
      const payload = bindingInput(system, context);
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const call = ai
          .run(model, payload, { returnRawResponse: true })
          .then(readBindingReply);
        const raw = await Promise.race([
          call,
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () =>
                reject(new DOMException("Inference timed out", "TimeoutError")),
              20000,
            );
          }),
        ]);
        const usage: Record<string, number> = {};
        if (Number.isSafeInteger(raw.usage?.prompt_tokens))
          usage.promptTokens = raw.usage!.prompt_tokens!;
        if (Number.isSafeInteger(raw.usage?.completion_tokens))
          usage.outputTokens = raw.usage!.completion_tokens!;
        return {
          text:
            typeof raw.response === "string"
              ? raw.response
              : JSON.stringify(raw.response ?? null),
          usage,
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export class FrozenEvaluation extends WorkerEntrypoint<Env> {
  async fetch(req: Request) {
    const route = new URL(req.url).pathname;
    return globalGate(this.env).fetch(
      new Request("https://authority.internal/frozen" + route, req),
    );
  }
}

type SocketIdentity = { room: string; actorId: string };
export class Room extends DurableObject<Env> {
  store: Store;
  private initialized: boolean;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.initialized =
      sqlite(ctx).rows(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='rooms'",
      ).length > 0;
    this.store = sqlite(ctx, () =>
      demand(
        this.initialized,
        410,
        "room_expired",
        "This room has expired or is unavailable. Open a new fictional workshop.",
      ),
    );
  }
  changed(room: string, seq: number) {
    const s = load(this.store, room);
    for (const ws of this.ctx.getWebSockets()) {
      const identity = ws.deserializeAttachment() as SocketIdentity;
      try {
        if (
          identity.room !== room ||
          !s.sessions.some((x) => x.actor.id === identity.actorId)
        ) {
          // A transport can stay in CLOSING after revocation. Signal the
          // authenticated tab to discard its room view before that handshake.
          try {
            ws.send(JSON.stringify({ type: "session.ended" }));
          } finally {
            ws.close(1008, "Session ended");
          }
        } else ws.send(JSON.stringify({ seq }));
      } catch {
        try {
          ws.close(1011, "Reconnect for the accepted state");
        } catch {}
      }
    }
  }
  async fetch(req: Request) {
    try {
      const path = new URL(req.url).pathname;
      if (new URL(req.url).host === "authority.internal" && path === "/init") {
        const b = await readBody(req);
        // Persist the expiry alarm first; an interrupted bootstrap leaves at most an empty room.
        const expires = Number(b.expires);
        demand(
          expires > Date.now(),
          410,
          "room_expired",
          "This room reservation expired.",
        );
        await this.ctx.storage.setAlarm(expires + 2000);
        if (!this.initialized) {
          const storage = sqlite(this.ctx);
          storage.transaction(() => initialize(storage));
          this.initialized = true;
        }
        return json(
          createRoom(
            this.store,
            String(b.room),
            expires,
            bootstrapSecret(b.bootstrapKey),
            roomTemplate(b.template),
          ),
          201,
        );
      }
      if (path === "/api/join") {
        originCheck(req);
        const joined = joinRoom(this.store, await readBody(req));
        this.changed(joined.roomId, load(this.store, joined.roomId).seq);
        return json(joined);
      }
      const upgrade = /^\/api\/rooms\/([a-f0-9-]{36})\/socket$/.exec(path);
      if (upgrade) {
        originCheck(req);
        demand(
          req.method === "GET" &&
            req.headers.get("Upgrade")?.toLowerCase() === "websocket",
          426,
          "upgrade_required",
          "A WebSocket upgrade is required.",
        );
        const protocols =
          req.headers
            .get("Sec-WebSocket-Protocol")
            ?.split(",")
            .map((x) => x.trim()) ?? [];
        demand(
          protocols.includes("intentforge-v1"),
          400,
          "invalid_protocol",
          "Unsupported socket protocol.",
        );
        const token =
          protocols.find((x) => x.startsWith("session."))?.slice(8) ?? "";
        const { s, actor } = authenticated(this.store, upgrade[1], token);
        demand(
          this.ctx.getWebSockets().length < 16,
          429,
          "connection_limit",
          "This room has reached its connection limit.",
        );
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment({ room: s.roomId, actorId: actor.id });
        pair[1].send(JSON.stringify({ seq: s.seq }));
        return new Response(null, {
          status: 101,
          webSocket: pair[0],
          headers: { "Sec-WebSocket-Protocol": "intentforge-v1" },
        });
      }
      return createApp(this.store, {
        mode: "hosted",
        provider: modelProvider(this.env),
        onChange: (room, seq) => this.changed(room, seq),
      }).fetch(req);
    } catch (e) {
      return failure(e);
    }
  }
  webSocketMessage(ws: WebSocket) {
    ws.close(1008, "Socket is receive only");
  }
  webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code);
    } catch {}
  }
  async alarm() {
    this.initialized = false;
    for (const ws of this.ctx.getWebSockets()) ws.close(1001, "Room expired");
    await this.ctx.storage.deleteAll();
  }
}
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      const url = new URL(req.url);
      if (!url.pathname.startsWith("/api/"))
        return env.ASSETS.fetch(req) as unknown as Response;
      originCheck(req);
      if (url.pathname === "/api/rooms" && req.method === "POST") {
        const body = await readBody(req);
        demand(
          Object.keys(body).every(
            (k) => k === "bootstrapKey" || k === "template",
          ),
          422,
          "unknown_field",
          "Unknown room creation field.",
        );
        const key = bootstrapSecret(body.bootstrapKey);
        const template = roomTemplate(body.template);
        const grant = await globalGate(env).fetch(
          internal("create", {
            peer: req.headers.get("CF-Connecting-IP") ?? "local",
            bootstrapKey: key,
            template,
          }),
        );
        if (!grant.ok) return grant;
        const { roomId, expires } = (await grant.json()) as {
          roomId: string;
          expires: number;
        };
        return getRoom(env, roomId).fetch(
          internal("init", {
            room: roomId,
            expires,
            bootstrapKey: key,
            template,
          }),
        );
      }
      if (url.pathname === "/api/join" && req.method === "POST") {
        const body = await readBody(req);
        demand(
          typeof body.code === "string" &&
            /^[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/.test(body.code),
          403,
          "invalid_invite",
          "The invitation is invalid.",
        );
        return getRoom(env, body.code.split(".")[0]).fetch(
          new Request(req.url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
        );
      }
      const path = /^\/api\/rooms\/([a-f0-9-]{36})\/[a-z]+$/.exec(url.pathname);
      demand(path, 404, "not_found", "Unknown room endpoint.");
      return getRoom(env, path[1]).fetch(req);
    } catch (e) {
      return failure(e);
    }
  },
};
