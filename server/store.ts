// All authority decisions run inside the caller's synchronous SQLite transaction.
import { createHash, randomBytes, createHmac } from "node:crypto";

export type SqlValue = string | number | null;
export interface Store {
  rows(query: string, ...args: SqlValue[]): Record<string, SqlValue>[];
  transaction<T>(fn: () => T): T;
}

export class Problem extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export function demand(
  ok: unknown,
  status: number,
  code: string,
  message: string,
): asserts ok {
  if (!ok) throw new Problem(status, code, message);
}
export const now = () => Date.now();
export const secret = () => randomBytes(32).toString("base64url");
export const id = () => crypto.randomUUID();
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const derived = (token: string, label: string) =>
  createHmac("sha256", token).update(label).digest("base64url");
export const ROOM_TTL = 24 * 60 * 60 * 1000;

export function initialize(store: Store) {
  for (const sql of [
    "CREATE TABLE IF NOT EXISTS rooms (room TEXT PRIMARY KEY, expires INTEGER NOT NULL, state TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS events (room TEXT NOT NULL, seq INTEGER NOT NULL, event TEXT NOT NULL, PRIMARY KEY(room,seq))",
    "CREATE TABLE IF NOT EXISTS retries (room TEXT NOT NULL, actor TEXT NOT NULL, k TEXT NOT NULL, payload TEXT NOT NULL, response TEXT NOT NULL, PRIMARY KEY(room,actor,k))",
    "CREATE TABLE IF NOT EXISTS meters (k TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS admissions (key_hash TEXT PRIMARY KEY, room TEXT NOT NULL, expires INTEGER NOT NULL, template TEXT)",
    "CREATE INDEX IF NOT EXISTS admission_expiry ON admissions(expires)",
    "CREATE INDEX IF NOT EXISTS rooms_expiry ON rooms(expires)",
    "CREATE INDEX IF NOT EXISTS meter_expiry ON meters(expires)",
  ])
    store.rows(sql);
  // Admissions from before guided templates represent ordinary workshops.
  if (
    !store
      .rows("PRAGMA table_info(admissions)")
      .some((c) => c.name === "template")
  )
    store.rows("ALTER TABLE admissions ADD COLUMN template TEXT");
}

export function purge(store: Store, time = now()) {
  store.transaction(() => {
    store.rows(
      "DELETE FROM admissions WHERE key_hash IN (SELECT key_hash FROM admissions WHERE expires<=? LIMIT 100)",
      time,
    );
    for (const row of store.rows(
      "SELECT room FROM rooms WHERE expires<=? LIMIT 32",
      time,
    )) {
      store.rows("DELETE FROM events WHERE room=?", row.room);
      store.rows("DELETE FROM retries WHERE room=?", row.room);
      store.rows("DELETE FROM rooms WHERE room=?", row.room);
    }
    store.rows(
      "DELETE FROM meters WHERE k IN (SELECT k FROM meters WHERE expires<=? LIMIT 100)",
      time,
    );
  });
}

export function charge(
  store: Store,
  key: string,
  limit: number,
  expires: number,
  units = 1,
  errorCode = "rate_limited",
) {
  const count = Number(
    store.rows("SELECT count FROM meters WHERE k=?", key)[0]?.count || 0,
  );
  demand(
    count + units <= limit,
    429,
    errorCode,
    errorCode === "quota_exhausted"
      ? "The inference allowance is exhausted. Use a curated or structured proposal."
      : "This room or connection has reached its request limit. Try again later.",
  );
  store.rows(
    "INSERT INTO meters(k,count,expires) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET count=excluded.count,expires=excluded.expires",
    key,
    count + units,
    expires,
  );
}

export const dailyInferenceLimits = Object.freeze({
  globalAttempts: 30,
  globalEstimatedNeurons: 6000,
  roomAttempts: 8,
  sessionAttempts: 4,
});

export function reserveAttempt(
  store: Store,
  room: string,
  actor: string,
  estimatedNeurons: number,
  time = now(),
) {
  return reserveWithinLimits(
    store,
    room,
    actor,
    estimatedNeurons,
    time,
    dailyInferenceLimits,
  );
}

// Callers choose a server-owned policy. All policies use the same UTC meter
// keys so a stricter caller sees debits made under a private allowance.
export function reserveWithinLimits(
  store: Store,
  room: string,
  actor: string,
  estimatedNeurons: number,
  time: number,
  limits: {
    globalAttempts: number;
    globalEstimatedNeurons: number;
    roomAttempts: number;
    sessionAttempts: number;
  },
) {
  demand(
    Number.isInteger(estimatedNeurons) &&
      estimatedNeurons >= 1 &&
      estimatedNeurons <= dailyInferenceLimits.globalEstimatedNeurons,
    503,
    "ai_unavailable",
    "A verified model envelope is required.",
  );
  const day = new Date(time).toISOString().slice(0, 10);
  const end = Date.parse(day + "T00:00:00Z") + 86400000;
  store.transaction(() => {
    charge(
      store,
      day + "/attempts",
      limits.globalAttempts,
      end,
      1,
      "quota_exhausted",
    );
    charge(
      store,
      day + "/neurons",
      limits.globalEstimatedNeurons,
      end,
      estimatedNeurons,
      "quota_exhausted",
    );
    charge(
      store,
      day + "/room/" + room,
      limits.roomAttempts,
      end,
      1,
      "quota_exhausted",
    );
    charge(
      store,
      day + "/session/" + room + "/" + actor,
      limits.sessionAttempts,
      end,
      1,
      "quota_exhausted",
    );
  });
}
