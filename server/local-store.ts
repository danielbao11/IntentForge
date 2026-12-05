import { DatabaseSync } from "node:sqlite";
import { initialize, type Store, type SqlValue } from "./store.ts";
export function createLocalStore(path = ":memory:") {
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;",
  );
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
  initialize(store);
  return store;
}
