import {
  canonical,
  InvalidCandidate,
  portable,
} from "../packages/semantic-engine/index.ts";
import {
  type Store,
  Problem,
  demand,
  hash,
  id,
  secret,
  derived,
  now,
  charge,
  purge,
  ROOM_TTL,
} from "./store.ts";
import {
  type Actor,
  type State,
  type Proposal,
  load,
  save,
  fitsAfterEvent,
  seed,
  emit,
  EVENT_ADMISSION_LIMIT,
  versions,
  fingerprint,
  source,
} from "./model.ts";
import {
  command,
  selection,
  selKeys,
  keys,
  txt,
  strings,
  canWrite,
  checkDraftContext,
  lookup,
  mayRevise,
  closedVersion,
  activateRevision,
  type Body,
} from "./commands.ts";
import { prepare } from "./review.ts";
import {
  freezeContext,
  prepareInterpretationContext,
  interpret,
  requestPreflight,
  readExplicitOutcome,
  TARGET_SCOPE_REVISION,
  CORRECTIVE_SCOPE_REVISION,
  SELECTED_EDIT_REVISION,
  SOURCE_PROOF_REVISION,
  SOURCE_AUTHORITY_REVISION,
  WORKSHOP_ASSIGNMENT_REVISION,
  WORKSHOP_AUTHORITY_REVISION,
  NAMED_FIELD_DECLARATION_REVISION,
  NAMED_DROPDOWN_REVISION,
  WORKSHOP_DECISION_SUBJECT_REVISION,
  CALENDAR_SCOPE_REVISION,
  SETTING_PROOF_REVISION,
  PROMPT_REVISION,
  DECISION_APPLICABILITY_REVISION,
  STANDING_RATE_REVISION,
  DESTINATION_REVISION,
  SCOPE_PATCH_REVISION,
  DIRECTIVE_REVISION,
  RATE_DIRECTIVE_REVISION,
  VERIFIED_SELECTION_REVISION,
  type Provider,
} from "./ai.ts";

export interface Options {
  /** Server-selected protocol for reproducing a previous release. */
  interpreterRevision?:
    | typeof NAMED_FIELD_DECLARATION_REVISION
    | typeof NAMED_DROPDOWN_REVISION
    | typeof WORKSHOP_DECISION_SUBJECT_REVISION
    | typeof WORKSHOP_AUTHORITY_REVISION
    | typeof WORKSHOP_ASSIGNMENT_REVISION
    | typeof SOURCE_AUTHORITY_REVISION
    | typeof SOURCE_PROOF_REVISION
    | typeof SELECTED_EDIT_REVISION
    | typeof CALENDAR_SCOPE_REVISION
    | typeof PROMPT_REVISION
    | typeof TARGET_SCOPE_REVISION
    | typeof CORRECTIVE_SCOPE_REVISION
    | typeof SETTING_PROOF_REVISION
    | typeof DESTINATION_REVISION
    | typeof STANDING_RATE_REVISION
    | typeof DECISION_APPLICABILITY_REVISION
    | typeof SCOPE_PATCH_REVISION
    | typeof DIRECTIVE_REVISION
    | typeof RATE_DIRECTIVE_REVISION
    | typeof VERIFIED_SELECTION_REVISION;
  mode?: "local" | "hosted";
  provider?: Provider;
  onChange?: (room: string, seq: number) => void;
  audit?: (entry: {
    requestId: string;
    action: string;
    status: number;
    latencyMs: number;
  }) => void;
  beforeCommit?: () => void;
  afterCommit?: () => void; // injection points for local durability tests only
}
export function json(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
export function failure(e: unknown) {
  if (e instanceof Problem)
    return json({ error: { code: e.code, message: e.message } }, e.status);
  if (e instanceof InvalidCandidate)
    return json(
      { error: { code: "invalid_proposal", message: e.message } },
      422,
    );
  return json(
    {
      error: {
        code: "internal_error",
        message:
          "The room could not complete this action. Retry with the same request key.",
      },
    },
    500,
  );
}
export function originCheck(req: Request) {
  const origin = req.headers.get("Origin");
  demand(
    !origin || origin === new URL(req.url).origin,
    403,
    "invalid_origin",
    "Use this room from its own origin.",
  );
}
function guard(value: unknown, depth = 0) {
  demand(
    depth <= 12,
    422,
    "invalid_input",
    "The request is nested too deeply.",
  );
  if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) {
      demand(
        !["constructor", "prototype", "__proto__"].includes(k),
        422,
        "invalid_input",
        "Unsupported object key.",
      );
      guard(v, depth + 1);
    }
}
export async function readBody(req: Request): Promise<Body> {
  demand(
    req.headers.get("content-type")?.split(";")[0] === "application/json",
    415,
    "content_type",
    "Send JSON request data.",
  );
  demand(
    Number(req.headers.get("content-length") ?? 0) <= 16384,
    413,
    "body_too_large",
    "This request exceeds 16 KiB.",
  );
  const reader = req.body?.getReader();
  let length = 0;
  const chunks: Uint8Array[] = [];
  if (reader)
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 16384) {
        await reader.cancel();
        throw new Problem(
          413,
          "body_too_large",
          "This request exceeds 16 KiB.",
        );
      }
      chunks.push(value);
    }
  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Problem(400, "invalid_json", "Supply a JSON object.");
  }
  demand(
    data && typeof data === "object" && !Array.isArray(data),
    422,
    "invalid_input",
    "Supply a JSON object.",
  );
  guard(data);
  return data;
}
export function authenticated(store: Store, room: string, token: string) {
  demand(
    /^[A-Za-z0-9_-]{43}$/.test(token),
    401,
    "unauthorized",
    "A scoped room session is required.",
  );
  const s = load(store, room);
  const session = s.sessions.find((x) => x.hash === hash(token));
  demand(
    session,
    403,
    "permission_denied",
    "This session does not have access to this room.",
  );
  return { s, actor: session.actor };
}
function stateView(s: State, actor: Actor, options: Options) {
  const { sessions, invites, approvals, ...state } = s;
  return {
    ...state,
    actor,
    mode: options.mode ?? "local",
    ai: {
      available: !!options.provider,
      ...(options.provider
        ? { promptRevision: options.interpreterRevision ?? PROMPT_REVISION }
        : {}),
      reason: options.provider
        ? "Verified free binding enabled."
        : "Live inference is unavailable. Curated and structured edits use the real checker.",
    },
    approvals: approvals.map((a) => ({
      id: a.id,
      actor: a.actor,
      time: a.time,
      candidateHash: a.candidateHash,
      evidenceHash: a.evidenceHash,
      applied: a.applied,
    })),
    ...(actor.role === "owner"
      ? {
          access: [
            ...sessions.map((x) => x.actor),
            ...invites.map(({ id, role, name, expiresAt }) => ({
              id,
              role,
              name,
              expiresAt,
            })),
          ],
        }
      : {}),
  };
}
export function bootstrapSecret(value: unknown): string | undefined {
  if (value === undefined) return;
  demand(
    typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value),
    422,
    "invalid_bootstrap",
    "Use a fresh, randomly generated 32-byte bootstrap key.",
  );
  return value;
}
export function createRoom(
  store: Store,
  roomId: string,
  expires: number,
  key?: string,
) {
  const token = key ? derived(key, "owner/" + roomId) : secret();
  return store.transaction(() => {
    const record = store.rows("SELECT room FROM rooms WHERE room=?", roomId)[0];
    if (record) {
      const room = load(store, roomId);
      demand(
        key &&
          room.sessions.some(
            (s) => s.actor.role === "owner" && s.hash === hash(token),
          ),
        409,
        "duplicate_room",
        "This room was created with a different request.",
      );
    } else {
      demand(
        expires > now(),
        410,
        "room_expired",
        "The reserved room expired. Open a new workshop.",
      );
      seed(store, roomId, token, expires);
    }
    return { roomId, token };
  });
}
export function admitRoom(store: Store, peer: string, key?: string) {
  const time = now();
  const day = new Date(time).toISOString().slice(0, 10),
    end = Date.parse(day + "T00:00:00Z") + 86400000;
  return store.transaction(() => {
    const keyHash = key ? hash(key) : undefined;
    if (keyHash) {
      const previous = store.rows(
        "SELECT room,expires FROM admissions WHERE key_hash=? AND expires>?",
        keyHash,
        time,
      )[0];
      if (previous)
        return {
          roomId: String(previous.room),
          expires: Number(previous.expires),
        };
    }
    charge(store, "create/all/" + day, 500, end);
    charge(store, "create/" + hash(peer) + "/" + day, 64, end);
    const roomId = id(),
      expires = time + ROOM_TTL;
    if (keyHash)
      store.rows(
        "INSERT OR REPLACE INTO admissions(key_hash,room,expires) VALUES(?,?,?)",
        keyHash,
        roomId,
        expires,
      );
    return { roomId, expires };
  });
}
export function joinRoom(store: Store, b: Body) {
  keys(b, ["code", "bootstrapKey"]);
  const key = bootstrapSecret(b.bootstrapKey);
  const code = txt(b.code, "Invite code", 120);
  const [roomId, cap] = code.split(".");
  demand(
    /^[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/.test(code),
    403,
    "invalid_invite",
    "The invitation is invalid, expired or already used.",
  );
  return store.transaction(() => {
    const s = load(store, roomId);
    const keyHash = key ? hash(key) : undefined;
    const inviteHash = hash(cap);
    const token = key ? derived(key, "join/" + code) : secret();
    if (keyHash) {
      const joined = s.sessions.find(
        (session) => session.bootstrap?.keyHash === keyHash,
      );
      if (joined) {
        demand(
          joined.bootstrap?.inviteHash === inviteHash &&
            joined.hash === hash(token),
          409,
          "idempotency_conflict",
          "This bootstrap key was used for another invitation.",
        );
        return { roomId, token };
      }
    }
    const invite = s.invites.find(
      (x) => x.hash === inviteHash && x.expiresAt > now(),
    );
    demand(
      invite,
      403,
      "invalid_invite",
      "The invitation is invalid, expired or already used.",
    );
    demand(
      s.sessions.length < 16,
      429,
      "room_full",
      "This room has reached its session limit.",
    );
    s.invites = s.invites.filter((x) => x !== invite);
    const actor = { id: id(), name: invite.name, role: invite.role };
    s.sessions.push({
      hash: hash(token),
      actor,
      ...(keyHash ? { bootstrap: { keyHash, inviteHash } } : {}),
    });
    emit(store, s, "session.joined", { actor });
    save(store, s);
    return { roomId, token };
  });
}

// Allow both 20-second provider attempts and reservation/transport overhead.
// A process loss can leave a durable draft without a live completion handler.
const interpretationDeadlineMs = 120_000;
function overdue(p: Proposal, time: number) {
  return (
    p.status === "interpreting" &&
    p.createdAt + interpretationDeadlineMs <= time
  );
}
function interruptDraft(store: Store, s: State, p: Proposal) {
  p.status = "error";
  // Even a previously admitted 900,000-byte snapshot must remain readable.
  // This replacement frees four bytes, including room for cursor growth.
  p.interpretation = "Revise draft.";
  p.inference = { ...p.inference, code: "interrupted" };
  emit(store, s, "interpretation.interrupted", { proposalId: p.id });
}

export function createApp(store: Store, options: Options = {}) {
  async function handle(req: Request, peer = "loopback") {
    originCheck(req);
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/api/rooms") {
      const body = await readBody(req);
      keys(body, ["bootstrapKey"]);
      const key = bootstrapSecret(body.bootstrapKey);
      purge(store);
      const grant = admitRoom(store, peer, key);
      return json(createRoom(store, grant.roomId, grant.expires, key), 201);
    }
    if (req.method === "POST" && url.pathname === "/api/join") {
      const result = joinRoom(store, await readBody(req));
      options.onChange?.(result.roomId, load(store, result.roomId).seq);
      return json(result);
    }
    const path = /^\/api\/rooms\/([a-f0-9-]{36})\/([a-z]+)$/.exec(url.pathname);
    demand(path, 404, "not_found", "Unknown room endpoint.");
    const [, room, route] = path;
    const token =
      req.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
    const session = authenticated(store, room, token);
    const actor = session.actor;
    let s = session.s;
    const time = now();
    if (s.proposals.some((p) => overdue(p, time))) {
      let changed = false;
      s = store.transaction(() => {
        const current = authenticated(store, room, token).s;
        for (const p of current.proposals) {
          if (overdue(p, time)) {
            interruptDraft(store, current, p);
            changed = true;
          }
        }
        if (changed) save(store, current);
        return current;
      });
      if (changed) options.onChange?.(room, s.seq);
    }
    if (req.method === "GET" && route === "state")
      return json(stateView(s, actor, options));
    if (req.method === "GET" && route === "receipt") {
      const approval = s.approvals.find(
        (a) => a.id === url.searchParams.get("id"),
      );
      demand(
        approval,
        404,
        "approval_missing",
        "This review receipt does not exist in the room.",
      );
      return json(approval);
    }
    if (req.method === "GET" && route === "events") {
      const after = Number(url.searchParams.get("after") ?? 0);
      demand(
        Number.isSafeInteger(after) && after >= 0 && after <= s.seq,
        409,
        "resync_required",
        "Fetch an authoritative snapshot to resume.",
      );
      const events = store
        .rows(
          "SELECT event FROM events WHERE room=? AND seq>? AND seq<=? ORDER BY seq LIMIT 200",
          room,
          after,
          s.seq,
        )
        .map((x) => JSON.parse(String(x.event)));
      return json({
        events,
        seq: s.seq,
        more: (events.at(-1)?.seq ?? after) < s.seq,
      });
    }
    demand(
      req.method === "POST",
      405,
      "method_not_allowed",
      "Use a supported request method.",
    );
    const b = await readBody(req);
    if (route === "preview" || route === "export") {
      const live = authenticated(store, room, token).s;
      keys(
        b,
        route === "export"
          ? [...selKeys, "candidateHash", "evidenceHash"]
          : selKeys,
      );
      const review = prepare(live, selection(b));
      if (route === "preview") return json(review.view);
      if (b.candidateHash !== undefined || b.evidenceHash !== undefined) {
        demand(
          [b.candidateHash, b.evidenceHash].every(
            (v) => typeof v === "string" && /^[0-9a-f]{64}$/.test(v),
          ),
          422,
          "invalid_review_digests",
          "Supply both the candidate and evidence digests from the review.",
        );
        demand(
          b.candidateHash === review.view.candidateHash &&
            b.evidenceHash === review.view.evidenceHash,
          409,
          "stale_evidence",
          "The reviewed evidence changed. Recheck the candidate before exporting.",
        );
      }
      return json(portable(review.input));
    }
    const key = req.headers.get("Idempotency-Key");
    demand(
      key && /^[a-zA-Z0-9_-]{8,96}$/.test(key),
      400,
      "key_required",
      "Supply a unique idempotency key for this change.",
    );
    const payload = hash(canonical({ route, b })),
      provider = options.provider;
    let inference:
      | {
          context: ReturnType<typeof freezeContext>;
          sourceTitles: Map<string, string>;
          pid: string;
          parentStatus?: string;
          parentCommentId?: string;
        }
      | undefined;
    let seq: number | undefined;
    let stillRunning = false;
    let response = store.transaction(() => {
      const { s, actor } = authenticated(store, room, token);
      canWrite(actor);
      const old = store.rows(
        "SELECT payload,response FROM retries WHERE room=? AND actor=? AND k=?",
        room,
        actor.id,
        key,
      )[0];
      if (old) {
        demand(
          old.payload === payload,
          409,
          "key_reused",
          "This request key already identifies different content.",
        );
        const receipt = JSON.parse(String(old.response));
        stillRunning =
          route === "interpret" &&
          lookup(s, receipt.proposalId).status === "interpreting";
        return receipt;
      }
      demand(
        s.seq < EVENT_ADMISSION_LIMIT,
        429,
        "room_full",
        "The room has reached its event limit. Open a fresh workshop.",
      );
      const minute = Math.floor(now() / 60000);
      charge(store, "writes/" + room + "/" + minute, 100, (minute + 1) * 60000);
      let out;
      if (route === "interpret") {
        keys(b, [
          "request",
          "sourceIds",
          "sourceVersions",
          "baseHead",
          "parentId",
        ]);
        const request = txt(b.request, "Request", 800),
          src = b.sourceIds === undefined ? ["brief"] : strings(b.sourceIds, 3);
        demand(
          src.length > 0 && s.proposals.length < 96,
          422,
          "invalid_input",
          "Choose at least one source in a room with space for a request.",
        );
        const preflight = requestPreflight(
          request,
          b.parentId === undefined ? s.spec : undefined,
          options.interpreterRevision,
        );
        let scopeRefusal = preflight?.output;
        let scopeCode = preflight?.code;
        checkDraftContext(s, b, src);
        const parent =
          b.parentId === undefined ? undefined : lookup(s, b.parentId);
        if (parent) mayRevise(s, actor, parent);
        const requestSource = source(
          "request-" + id(),
          1,
          "Original request",
          request,
        );
        s.sources.push(requestSource);
        s.sourceHistory.push(requestSource);
        src.push(requestSource.id);
        const sourceVersions = versions(s, src),
          selected = s.sources.filter((x) =>
            Object.hasOwn(sourceVersions, x.id),
          );
        const sourceTitles = new Map(
          selected.map((item) => [item.id, item.title]),
        );
        const frozen = prepareInterpretationContext(
          s,
          actor,
          request,
          selected,
          parent?.id,
          options.interpreterRevision,
          sourceTitles,
        );
        const context = frozen.context;
        const candidateReading =
          scopeRefusal || options.interpreterRevision === SCOPE_PATCH_REVISION
            ? undefined
            : (frozen.reading ??
              readExplicitOutcome(
                context,
                options.interpreterRevision,
                sourceTitles,
              ));
        const reading = candidateReading?.output;
        if (
          candidateReading?.code === "source_verified_edit" ||
          candidateReading?.code === "named_field_definition"
        )
          scopeCode = candidateReading.code;
        const direct = reading?.kind === "proposal" ? reading : undefined;
        if (reading && reading.kind !== "proposal") {
          scopeRefusal = reading;
          scopeCode = candidateReading!.code;
        }
        demand(
          scopeRefusal || direct || provider,
          503,
          "ai_unavailable",
          "Live inference is unavailable. Use a curated or structured proposal.",
        );
        const p: Proposal = {
          id: id(),
          author: actor,
          baseHead: s.head,
          sourceIds: src,
          sourceVersions,
          ops: direct?.ops ?? [],
          ...(direct && { anchors: direct.refs }),
          request,
          interpretation:
            scopeRefusal?.kind === "clarification"
              ? scopeRefusal.question
              : (scopeRefusal?.reason ??
                direct?.interpretation ??
                "Awaiting the provider response."),
          mode: scopeRefusal
            ? "scope check"
            : direct
              ? "explicit directive"
              : "live",
          status: scopeRefusal?.kind ?? (direct ? "pending" : "interpreting"),
          createdAt: now(),
          ...(parent ? { parentId: parent.id } : {}),
          inference: {
            context,
            ...(scopeRefusal || direct
              ? { code: scopeCode ?? "explicit_directive", attempts: [] }
              : { model: provider?.model }),
            promptRevision: options.interpreterRevision ?? PROMPT_REVISION,
          },
        };
        s.proposals.push(p);
        if (scopeRefusal || direct) {
          if (direct) prepare(s, { proposalIds: [p.id] });
          activateRevision(s, p);
          emit(store, s, "interpretation.completed", {
            proposalId: p.id,
            status: p.status,
            code: scopeCode ?? "explicit_directive",
          });
        } else {
          emit(store, s, "interpretation.started", { proposalId: p.id });
          inference = {
            context,
            sourceTitles,
            pid: p.id,
            parentStatus: parent?.status,
            parentCommentId: s.comments.findLast(
              (c) => c.proposalId === parent?.id,
            )?.id,
          };
        }
        out = { proposalId: p.id };
      } else out = command(store, s, actor, route, b, key, token);
      save(store, s);
      store.rows(
        "INSERT INTO retries(room,actor,k,payload,response) VALUES(?,?,?,?,?)",
        room,
        actor.id,
        key,
        payload,
        JSON.stringify(out),
      );
      options.beforeCommit?.();
      seq = s.seq;
      return out;
    });
    if (seq !== undefined) options.onChange?.(room, seq);
    if (inference && provider) {
      const { context, sourceTitles, pid, parentStatus, parentCommentId } =
        inference;
      const result = await interpret(
        provider,
        room,
        actor.id,
        context,
        options.interpreterRevision ?? PROMPT_REVISION,
        sourceTitles,
      );
      store.transaction(() => {
        let s = load(store, room);
        const p = lookup(s, pid),
          out = result.output;
        if (overdue(p, now())) interruptDraft(store, s, p);
        if (p.inference?.code === "interrupted") {
          // Late evidence goes in the ordered log so it fits even when intervening
          // writes have filled the snapshot. No returned operation can enter review.
          emit(store, s, "interpretation.late", {
            proposalId: pid,
            attempts: result.attempts,
            lateResult: out?.kind ?? "error",
            code: result.code ?? null,
          });
          save(store, s);
          seq = s.seq;
          return;
        }
        // Returning inference can only fill its own attributed draft.
        p.inference = {
          ...p.inference,
          attempts: result.attempts,
          code: result.code ?? null,
        };
        // Keep even a late response inspectable without reopening a closed version.
        if (out?.kind === "proposal") {
          p.ops = out.ops;
          p.interpretation = out.interpretation;
          p.anchors = out.refs;
        } else if (out?.kind === "clarification") {
          p.interpretation = out.question;
          p.inference.choices = out.choices;
        } else {
          p.interpretation =
            out?.reason ?? result.reason ?? "The interpretation failed.";
        }
        const parent = p.parentId ? lookup(s, p.parentId) : undefined;
        if (p.status !== "interpreting") {
          p.inference.lateResult = out?.kind ?? "error";
        } else if (!out) {
          p.status = "error";
        } else if (
          !s.sessions.some((session) => session.actor.id === actor.id) ||
          p.baseHead !== s.head ||
          context.data.dataVersion !== s.dataVersion ||
          fingerprint(p.sourceVersions) !==
            fingerprint(versions(s, p.sourceIds)) ||
          (parent &&
            (closedVersion(parent) || parent.status !== parentStatus)) ||
          s.comments.findLast((c) => c.proposalId === p.parentId)?.id !==
            parentCommentId ||
          s.comments.some((c) => c.proposalId === p.id)
        ) {
          p.status = "stale";
        } else {
          p.status = out.kind === "proposal" ? "pending" : out.kind;
          try {
            if (p.status === "pending") prepare(s, { proposalIds: [p.id] });
            activateRevision(s, p);
          } catch (e) {
            p.status = "error";
            p.interpretation =
              e instanceof Error ? e.message : "Invalid proposal.";
          }
        }
        let refusal =
          result.code === "quota_exhausted"
            ? { code: result.code, message: result.reason }
            : undefined;
        if (fitsAfterEvent(s)) {
          emit(store, s, "interpretation.completed", {
            proposalId: pid,
            status: p.status,
          });
        } else {
          // Discard the uncommitted result, including any proposed parent or
          // sibling changes. Preserve the attempt and stable retry response in
          // separate SQLite rows in this same transaction.
          s = load(store, room);
          const original = lookup(s, pid);
          if (original.status === "interpreting") original.status = "error";
          original.interpretation = "Room full";
          original.inference = { ...original.inference, code: "room_full" };
          refusal = {
            code: "room_full",
            message:
              "This room is full. Open a fresh workshop to submit the request again.",
          };
          emit(store, s, "interpretation.completed", {
            proposalId: pid,
            status: original.status,
            code: refusal.code,
            resultKind: out?.kind ?? "error",
            providerCode: result.code ?? null,
            attempts: result.attempts,
          });
        }
        save(store, s);
        seq = s.seq;
        if (refusal) {
          const error = {
            error: refusal,
            proposalId: pid,
          };
          store.rows(
            "UPDATE retries SET response=? WHERE room=? AND actor=? AND k=?",
            JSON.stringify(error),
            room,
            actor.id,
            key,
          );
          response = error;
        }
      });
      options.onChange?.(room, seq!);
    }
    if (route === "invite")
      response = {
        ...response,
        code: room + "." + derived(token, "invite/" + room + "/" + key),
      };
    options.afterCommit?.();
    return json(
      response,
      ["quota_exhausted", "room_full"].includes(response?.error?.code)
        ? 429
        : stillRunning
          ? 202
          : 200,
    );
  }
  return {
    fetch: async (req: Request, peer?: string) => {
      const start = performance.now(),
        requestId = id();
      let response;
      try {
        response = await handle(req, peer);
      } catch (e) {
        response = failure(e);
      }
      response.headers.set("X-Request-ID", requestId);
      if (options.audit) {
        const path = new URL(req.url).pathname.split("/").at(-1) ?? "";
        const actions = [
          "rooms",
          "join",
          "state",
          "events",
          "receipt",
          "preview",
          "export",
          "interpret",
          "register",
          "propose",
          "confirmprice",
          "refresh",
          "comment",
          "reject",
          "source",
          "restore",
          "approve",
          "apply",
          "invite",
          "revoke",
        ];
        options.audit({
          requestId,
          action: actions.includes(path) ? path : "unknown",
          status: response.status,
          latencyMs: Math.round(performance.now() - start),
        });
      }
      return response;
    },
  };
}
