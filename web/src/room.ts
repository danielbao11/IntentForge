import { useCallback, useEffect, useRef, useState } from "react";
import type { Room, Session } from "./types";
import { digest } from "../../packages/semantic-engine/index.ts";
const KEY = "intentforge.active-room.v1";
const BOOTSTRAP = "intentforge.bootstrap.v1";
type Bootstrap = { code: string; key: string; started: number };
function readBootstrap(): Bootstrap | null {
  try {
    return JSON.parse(sessionStorage.getItem(BOOTSTRAP) || "null");
  } catch {
    return null;
  }
}
function newBootstrap(code: string): Bootstrap {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const key = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return { code, key, started: Date.now() };
}
const RETRY_PREFIX = "intentforge.pending.v1.";
function clearPendingRequests() {
  for (const k of Object.keys(sessionStorage))
    if (k.startsWith(RETRY_PREFIX)) sessionStorage.removeItem(k);
}

function readSession(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
}
export class RoomError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(message: string, code: string, status = 0) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
async function api<T>(path: string, opts: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { cache: "no-store", ...opts });
  } catch {
    throw new RoomError(
      "The connection was interrupted. Your entered work is still here.",
      "disconnected",
    );
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    const problem = body as {
      error?: { message?: string; code?: string };
    } | null;
    throw new RoomError(
      problem?.error?.message || "The room service is unavailable.",
      problem?.error?.code || "disconnected",
      response.status,
    );
  }
  return body as T;
}
export function useRoom() {
  const [room, setRoom] = useState<Room | null>(null),
    [issue, setIssue] = useState<RoomError | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const sessionRef = useRef<Session | null>(null),
    seq = useRef(-1),
    generation = useRef(0);

  const read = useCallback(async (current: Session) => {
    const data = await api<Room>(
      "/api/rooms/" + encodeURIComponent(current.roomId) + "/state",
      { headers: { Authorization: "Bearer " + current.token } },
    );
    if (current !== sessionRef.current) return;
    if (data.seq >= seq.current) {
      seq.current = data.seq;
      setRoom(data);
    }
    setIssue(null);
    return data;
  }, []);
  const boot = useCallback(
    async (reset = false, shareCode = "") => {
      const g = ++generation.current;
      setIssue(null);
      try {
        const url = new URL(location.href);
        const fragment = new URLSearchParams(url.hash.slice(1));
        const previous = readBootstrap();
        const suppliedCode = shareCode || fragment.get("join") || "";
        const code = reset ? "" : suppliedCode || previous?.code || "";
        const saved = readSession();
        let next = saved;
        if (code || reset || !saved || previous) {
          const expired = previous && Date.now() - previous.started >= 86400000;
          if (expired && !reset && previous.code === code)
            throw new RoomError(
              "The interrupted room request expired. Open a new workshop or use a new invitation.",
              "room_expired",
              410,
            );
          const attempt =
            !expired && previous?.code === code ? previous : newBootstrap(code);
          // Save before the first byte leaves this tab. Neither the secret nor the
          // invite is put in a query string, a server receipt or a public snapshot.
          sessionStorage.setItem(BOOTSTRAP, JSON.stringify(attempt));
          if (url.hash) {
            url.hash = "";
            history.replaceState(null, "", url);
          }
          sessionRef.current = null;
          setSession(null);
          setRoom(null);
          next = await api<Session>(code ? "/api/join" : "/api/rooms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...(code ? { code } : {}),
              bootstrapKey: attempt.key,
            }),
          });
        }
        if (g !== generation.current || !next) return;
        if (reset || !saved || saved.token !== next.token)
          clearPendingRequests();
        sessionStorage.setItem(KEY, JSON.stringify(next));
        sessionStorage.removeItem(BOOTSTRAP);
        sessionRef.current = next;
        seq.current = -1;
        setSession(next);
        await read(next);
      } catch (e) {
        if (g === generation.current) setIssue(e as RoomError);
      }
    },
    [read],
  );
  useEffect(() => {
    void boot();
    const joinFromFragment = () => {
      if (new URLSearchParams(location.hash.slice(1)).has("join")) void boot();
    };
    window.addEventListener("hashchange", joinFromFragment);
    return () => window.removeEventListener("hashchange", joinFromFragment);
  }, [boot]);
  const mode = room?.mode;
  useEffect(() => {
    if (!session || !mode) return;
    let active = true,
      inFlight = false,
      queued = false,
      terminal = false;
    let socket: WebSocket | undefined;
    let reconnect: number | undefined;
    let backoff = 1000;
    const sync = async () => {
      if (!active || document.hidden || terminal) return;
      if (inFlight) {
        queued = true;
        return;
      }
      inFlight = true;
      try {
        const after = Math.max(0, seq.current);
        const data = await api<{
          seq: number;
          events: { seq: number }[];
          more: boolean;
        }>("/api/rooms/" + session.roomId + "/events?after=" + after, {
          headers: { Authorization: "Bearer " + session.token },
        });
        if (!active) return;
        // Sockets only announce a sequence. The authority supplies ordered events and the current view.
        const gap = data.events.some((event, i) => event.seq !== after + i + 1);
        if (gap || data.more || data.seq !== seq.current) await read(session);
        else setIssue(null);
      } catch (e) {
        if (!active) return;
        const problem = e as RoomError;
        if (problem.code === "resync_required") {
          try {
            await read(session);
          } catch (err) {
            if (active) setIssue(err as RoomError);
          }
        } else {
          setIssue(problem);
          terminal = [
            "unauthorized",
            "permission_denied",
            "room_expired",
          ].includes(problem.code);
        }
      } finally {
        inFlight = false;
        if (queued) {
          queued = false;
          void sync();
        }
      }
    };
    const connect = () => {
      if (!active || terminal) return;
      const url = new URL(
        "/api/rooms/" + session.roomId + "/socket",
        location.origin,
      );
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(url, [
        "intentforge-v1",
        "session." + session.token,
      ]);
      socket.onopen = () => {
        backoff = 1000;
        void sync();
      };
      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (Number.isSafeInteger(msg.seq) && msg.seq > seq.current)
            void sync();
        } catch {
          void sync();
        }
      };
      socket.onclose = () => {
        if (!active) return;
        setIssue(
          new RoomError(
            "The shared connection closed. Reconnecting to the workshop…",
            "disconnected",
          ),
        );
        void sync().then(() => {
          if (!active || terminal) return;
          reconnect = window.setTimeout(connect, backoff);
          backoff = Math.min(30000, backoff * 2);
        });
      };
    };
    const poll = mode === "hosted" ? undefined : window.setInterval(sync, 2200);
    if (mode === "hosted") connect();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      active = false;
      clearInterval(poll);
      clearTimeout(reconnect);
      socket?.close();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [session, mode, read]);
  const post = useCallback(
    async <T>(route: string, payload: object): Promise<T> => {
      const current = sessionRef.current;
      if (!current) throw new Error("Open a room first.");
      const path = "/api/rooms/" + current.roomId + "/" + route;
      const body = JSON.stringify(payload);
      const writes = !["preview", "export"].includes(route);
      // Keep only an opaque key and scoped digest. An ambiguous response may follow a durable commit.
      const slot = writes
        ? RETRY_PREFIX +
          (await digest({
            room: current.roomId,
            session: current.token,
            route,
            payload,
          }))
        : null;
      const idempotencyKey =
        (slot && sessionStorage.getItem(slot)) || crypto.randomUUID();
      if (slot) sessionStorage.setItem(slot, idempotencyKey);
      let result: T;
      try {
        result = await api<T>(path, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + current.token,
            "Idempotency-Key": idempotencyKey,
          },
          body,
        });
      } catch (e) {
        if (slot && e instanceof RoomError && e.status >= 400 && e.status < 500)
          sessionStorage.removeItem(slot);
        throw e;
      }
      if (writes) await read(current);
      if (slot) sessionStorage.removeItem(slot);
      return result;
    },
    [read],
  );
  return {
    room,
    issue,
    post,
    boot,
    canResumePrevious: !!issue && !room && !!readSession() && !!readBootstrap(),
    resumePrevious: () => {
      sessionStorage.removeItem(BOOTSTRAP);
      return boot();
    },
    refresh: () => (sessionRef.current ? read(sessionRef.current) : boot()),
  };
}
