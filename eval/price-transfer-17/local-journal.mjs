import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
export function localJournal(path, identity) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA synchronous=FULL; PRAGMA busy_timeout=2500;
 CREATE TABLE IF NOT EXISTS identities(data TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS slots(slot TEXT PRIMARY KEY,receipt TEXT);
 CREATE TABLE IF NOT EXISTS attempts(id INTEGER PRIMARY KEY,slot TEXT NOT NULL,physical_index INTEGER NOT NULL,raw TEXT, UNIQUE(slot,physical_index));`);
  const run = (q, ...args) => db.prepare(q).run(...args),
    all = (q, ...args) => db.prepare(q).all(...args),
    one = (q, ...args) => db.prepare(q).get(...args);
  function commit(f) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = f();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  try {
    commit(() => {
      const row = one("SELECT data FROM identities");
      if (row)
        assert.equal(
          row.data,
          JSON.stringify(identity),
          "Model, source or schedule changed during local run",
        );
      else run("INSERT INTO identities VALUES (?)", JSON.stringify(identity));
    });
  } catch (e) {
    db.close();
    throw e;
  }
  return {
    close: () => db.close(),
    claim(slot) {
      return commit(() => {
        const row = one("SELECT receipt FROM slots WHERE slot=?", slot);
        if (row) {
          assert(
            row.receipt,
            "Unresolved physical dispatch; inspect the absent observation, never retry it automatically.",
          );
          return JSON.parse(row.receipt);
        }
        assert(
          !one("SELECT 1 FROM slots WHERE receipt IS NULL"),
          "Another slot is pending",
        );
        run("INSERT INTO slots VALUES (?, NULL)", slot);
        return null;
      });
    },
    reserve(slot, idx) {
      return commit(() => {
        assert(
          one("SELECT slot FROM slots WHERE slot=? AND receipt IS NULL", slot),
        );
        assert(
          one("SELECT count(*) AS n FROM attempts").n < 128,
          "Local attempt limit.",
        );
        return Number(
          run(
            "INSERT INTO attempts(slot,physical_index) VALUES (?,?)",
            slot,
            idx,
          ).lastInsertRowid,
        );
      });
    },
    observe(id, raw) {
      assert.equal(
        run(
          "UPDATE attempts SET raw=? WHERE id=? AND raw IS NULL",
          JSON.stringify(raw),
          id,
        ).changes,
        1,
      );
    },
    physical(slot) {
      return all(
        "SELECT id,physical_index AS physicalIndex,raw FROM attempts WHERE slot=? ORDER BY id",
        slot,
      ).map(({ id, physicalIndex, raw }) => {
        assert(raw, "Absent observation");
        return { id, physicalIndex, ...JSON.parse(raw) };
      });
    },
    finish(slot, r) {
      assert.equal(this.physical(slot).length, r.attempts.length);
      assert.equal(
        run(
          "UPDATE slots SET receipt=? WHERE slot=? AND receipt IS NULL",
          JSON.stringify(r),
          slot,
        ).changes,
        1,
      );
    },
    receipts() {
      return all(
        "SELECT receipt FROM slots WHERE receipt IS NOT NULL ORDER BY rowid",
      ).map((r) => JSON.parse(r.receipt));
    },
    budget() {
      return {
        physicalDebits: one("SELECT count(*) AS n FROM attempts").n,
        unresolvedSlots: one(
          "SELECT count(*) AS n FROM slots WHERE receipt IS NULL",
        ).n,
      };
    },
  };
}
