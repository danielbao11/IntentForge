import { useCallback, useEffect, useRef, useState } from "react";
import type { RegistrationInput, Room, Session } from "./types";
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
const registrationSlot = (roomId: string) =>
  RETRY_PREFIX + "registration." + roomId;
type RegistrationAttempt = {
  payload: RegistrationInput;
  slot: string;
  key: string;
  expiresAt: number;
};
export function pendingRegistration(
  roomId: string,
): RegistrationAttempt | null {
  const slot = registrationSlot(roomId);
  try {
    const attempt: RegistrationAttempt | null = JSON.parse(
      sessionStorage.getItem(slot) || "null",
    );
    if (!attempt || attempt.expiresAt > Date.now()) return attempt;
    if (attempt.slot?.startsWith(RETRY_PREFIX))
      sessionStorage.removeItem(attempt.slot);
  } catch {
    // An unreadable tab-local envelope cannot authorize a retry.
  }
  sessionStorage.removeItem(slot);
  return null;
}
function clearPendingRequests() {
  for (const k of Object.keys(sessionStorage))
    if (k.startsWith(RETRY_PREFIX)) sessionStorage.removeItem(k);
}

async function commandSlot(current: Session, route: string, payload: object) {
  return (
    RETRY_PREFIX +
    (await digest({
      room: current.roomId,
      session: current.token,
      route,
      payload,
    }))
  );
}

async function legacyRegistrationAttempt(
  current: Session,
  room: Room,
): Promise<RegistrationAttempt | undefined> {
  const expiresAt = new Date(room.expiresAt).getTime();
  if (
    expiresAt <= Date.now() ||
    !room.registrations.length ||
    pendingRegistration(room.roomId)
  )
    return;
  // v1.0.2 retained only the opaque command key. The immutable booking
  // recovers the body; its scoped digest must also match this tab's request.
  const keys = new Set(
    Object.keys(sessionStorage)
      .filter((slot) => slot.startsWith(RETRY_PREFIX))
      .map((slot) => sessionStorage.getItem(slot)),
  );
  if (!keys.size) return;
  for (const {
    requestKey,
    name,
    ticketTier,
    creationRevision,
    quotedPriceCents,
    answers,
  } of room.registrations) {
    if (!requestKey || !keys.has(requestKey)) continue;
    const payload = {
      name,
      ticketTier,
      head: creationRevision,
      quotedPriceCents,
      answers,
    };
    const slot = await commandSlot(current, "register", payload);
    if (sessionStorage.getItem(slot) === requestKey)
      return { key: requestKey, slot, payload, expiresAt };
  }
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
  readonly proposalId?: string;
  constructor(message: string, code: string, status = 0, proposalId?: string) {
    super(message);
    this.code = code;
    this.status = status;
    this.proposalId = proposalId;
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
      proposalId?: string;
    } | null;
    throw new RoomError(
      problem?.error?.message || "The room service is unavailable.",
      problem?.error?.code || "disconnected",
      response.status,
      typeof problem?.proposalId === "string" ? problem.proposalId : undefined,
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
    generation = useRef(0),
    synchronize = useRef<(() => Promise<void>) | null>(null);

  const endSession = useCallback((current: Session, problem: RoomError) => {
    if (
      current !== sessionRef.current ||
      ![401, 403, 410].includes(problem.status)
    )
      return false;
    clearPendingRequests();
    sessionStorage.removeItem(KEY);
    sessionRef.current = null;
    setRoom(null);
    setSession(null);
    setIssue(problem);
    return true;
  }, []);
  const read = useCallback(
    async (current: Session) => {
      const data = await api<Room>(
        "/api/rooms/" + encodeURIComponent(current.roomId) + "/state",
        { headers: { Authorization: "Bearer " + current.token } },
      ).catch((e: RoomError) => {
        endSession(current, e);
        throw e;
      });
      if (current !== sessionRef.current) return;
      const legacy = await legacyRegistrationAttempt(current, data);
      if (current !== sessionRef.current) return;
      if (data.seq >= seq.current) {
        if (
          legacy &&
          legacy.expiresAt > Date.now() &&
          sessionStorage.getItem(legacy.slot) === legacy.key &&
          !pendingRegistration(data.roomId)
        )
          sessionStorage.setItem(
            registrationSlot(data.roomId),
            JSON.stringify(legacy),
          );
        seq.current = data.seq;
        setRoom(data);
      }
      setIssue(null);
      return data;
    },
    [endSession],
  );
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
  const retainedRoomId = session?.roomId || readSession()?.roomId;
  const expiresAt = room
    ? new Date(room.expiresAt).getTime()
    : retainedRoomId && pendingRegistration(retainedRoomId)?.expiresAt;
  useEffect(() => {
    if (!retainedRoomId || !expiresAt) return;
    const expire = () => {
      if (Date.now() < expiresAt) return;
      const current = sessionRef.current;
      if (current?.roomId === retainedRoomId) {
        endSession(
          current,
          new RoomError(
            "This workshop expired. Open a new workshop.",
            "room_expired",
            410,
          ),
        );
      } else {
        // An interrupted invitation can leave the previous room resumable.
        pendingRegistration(retainedRoomId);
      }
    };
    const timeout = window.setTimeout(
      expire,
      Math.max(0, expiresAt - Date.now()),
    );
    document.addEventListener("visibilitychange", expire);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [retainedRoomId, expiresAt, endSession]);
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
        if (endSession(session, problem)) {
          terminal = true;
          return;
        }
        if (problem.code === "resync_required") {
          try {
            await read(session);
          } catch (err) {
            if (active) setIssue(err as RoomError);
          }
        } else {
          setIssue(problem);
        }
      } finally {
        inFlight = false;
        if (queued) {
          queued = false;
          void sync();
        }
      }
    };
    synchronize.current = sync;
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
        if (!active || terminal) return;
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "session.ended") {
            terminal = true;
            endSession(
              session,
              new RoomError(
                "Access to this workshop has ended.",
                "session_ended",
                403,
              ),
            );
            return;
          }
          if (Number.isSafeInteger(msg.seq) && msg.seq > seq.current)
            void sync();
        } catch {
          void sync();
        }
      };
      socket.onclose = () => {
        if (!active || terminal) return;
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
      synchronize.current = null;
      clearInterval(poll);
      clearTimeout(reconnect);
      socket?.close();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [session, mode, read, endSession]);
  const awaitsProvider =
    mode === "hosted" &&
    room?.proposals.some((p) => p.status === "interpreting");
  useEffect(() => {
    if (!awaitsProvider) return;
    // An interrupted provider task may never emit a socket notification.
    const timer = window.setInterval(
      () => void synchronize.current?.(),
      30_000,
    );
    return () => clearInterval(timer);
  }, [awaitsProvider]);
  const post = useCallback(
    async <T>(route: string, payload: object): Promise<T> => {
      const current = sessionRef.current;
      if (!current) throw new Error("Open a room first.");
      const path = "/api/rooms/" + current.roomId + "/" + route;
      const body = JSON.stringify(payload);
      const writes = !["preview", "export"].includes(route);
      // The key still identifies the original command when a response is lost.
      const slot = writes ? await commandSlot(current, route, payload) : null;
      const registration =
        route === "register" ? registrationSlot(current.roomId) : null;
      if (current !== sessionRef.current)
        throw new Error(
          "The active workshop changed before the request was sent.",
        );
      if (registration && (!expiresAt || Date.now() >= expiresAt))
        throw new RoomError(
          "This workshop expired. Open a new workshop.",
          "room_expired",
          410,
        );
      const uncertain = registration
        ? pendingRegistration(current.roomId)
        : null;
      if (uncertain && uncertain.slot !== slot)
        throw new Error(
          "Retry the original registration before submitting another attendee.",
        );
      const idempotencyKey =
        uncertain?.key ||
        (slot && sessionStorage.getItem(slot)) ||
        crypto.randomUUID();
      // Only an unresolved fictional registration needs its exact form and quote
      // retained in this tab: the current revision can move before recovery.
      if (registration)
        sessionStorage.setItem(
          registration,
          JSON.stringify({ payload, slot, key: idempotencyKey, expiresAt }),
        );
      else if (slot) sessionStorage.setItem(slot, idempotencyKey);
      const finishAttempt = () => {
        if (slot && sessionStorage.getItem(slot) === idempotencyKey)
          sessionStorage.removeItem(slot);
        if (
          registration &&
          pendingRegistration(current.roomId)?.key === idempotencyKey
        )
          sessionStorage.removeItem(registration);
      };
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
        if (
          e instanceof RoomError &&
          e.code !== "disconnected" &&
          e.status >= 400 &&
          e.status < 500
        )
          finishAttempt();
        if (e instanceof RoomError && e.proposalId) {
          try {
            await read(current);
          } catch (r) {
            if (current === sessionRef.current) setIssue(r as RoomError);
          }
        }
        throw e;
      }
      finishAttempt();
      // A failed snapshot fetch cannot undo an acknowledged command. Surface
      // the read failure separately so retrying the write does not repeat it.
      if (writes) {
        try {
          await read(current);
        } catch (e) {
          if (current === sessionRef.current) setIssue(e as RoomError);
        }
      }
      return result;
    },
    [read, expiresAt],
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
