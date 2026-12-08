import { DatabaseSync } from "node:sqlite";
import { initialize, type Store, type SqlValue } from "./store.ts";
const busyTimeoutMs = 5000;

function enableWal(db: DatabaseSync) {
  // Competing first opens can both hold a read lock while requesting the WAL
  // transition. SQLite may return SQLITE_BUSY immediately on this upgrade.
  const deadline = performance.now() + busyTimeoutMs;
  const pause = new Int32Array(new SharedArrayBuffer(4));
  for (;;) {
    try {
      db.exec("PRAGMA journal_mode=WAL");
      return;
    } catch (error) {
      const remaining = deadline - performance.now();
      const { errcode } = error as { errcode?: number };
      // Node can report the extended SQLITE_BUSY_RECOVERY result during first open.
      if (errcode === undefined || (errcode & 0xff) !== 5 || remaining <= 0)
        throw error;
      Atomics.wait(pause, 0, 0, Math.min(20, remaining));
    }
  }
}
export function createLocalStore(path = ":memory:") {
  const db = new DatabaseSync(path);
  const store: Store & { close: () => void } = {
    rows(sql, ...args: SqlValue[]) {
      const statement = db.prepare(sql);
      if (statement.columns().length)
        return statement.all(...args) as Record<string, SqlValue>[];
      statement.run(...args);
      return [];
    },
    transaction<T>(fn: () => T): T {
      db.exec("BEGIN IMMEDIATE");
      try {
        const value = fn();
        db.exec("COMMIT");
        return value;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    close() {
      db.close();
    },
  };
  try {
    enableWal(db);
    db.exec(
      "PRAGMA busy_timeout=" + busyTimeoutMs + "; PRAGMA synchronous=FULL",
    );
    store.transaction(() => initialize(store));
    return store;
  } catch (error) {
    db.close();
    throw error;
  }
}
