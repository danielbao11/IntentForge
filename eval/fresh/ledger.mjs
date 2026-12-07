// Operator-only journal. Transactions commit a physical reservation before a model
// call. A pending slot is never dispatched again, even after a process crash.
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";

export const allowance = Object.freeze({
  freeNeurons: 10000,
  perPhysicalCall: 200,
  maximumPhysicalCalls: 52,
  freeHeadroom: 300,
});
export const unitCost = (usage) => {
  if (
    !usage ||
    ![usage.promptTokens, usage.outputTokens].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    )
  )
    return allowance.perPhysicalCall;
  return Math.ceil(
    (26668 * usage.promptTokens + 204805 * usage.outputTokens) / 1000000,
  );
};
export function openJournal(path, identity) {
  const maximumPhysicalCalls =
    identity.allowance?.maximumPhysicalCalls ?? allowance.maximumPhysicalCalls;
  const studyCeiling =
    {
      "workshop-generalization/1": 88,
      "workshop-pricing/1":
        { matched: 68, independent: 128 }[identity.comparisonMode] ?? 0,
      "workshop-price-transfer-17/1":
        identity.comparisonMode === "conditional-matched" ? 128 : 0,
      "workshop-price-grounding/1":
        identity.comparisonMode === "matched" ? 128 : 0,
      "workshop-price-grounding-reserve/1":
        identity.comparisonMode === "matched" ? 52 : 0,
      "workshop-price-expansion/1":
        identity.comparisonMode === "matched" ? 116 : 0,
      "workshop-price-confirmation/1":
        { matched: 80, independent: 152 }[identity.comparisonMode] ?? 0,
    }[identity.study] ?? allowance.maximumPhysicalCalls;
  assert(
    Number.isSafeInteger(maximumPhysicalCalls) &&
      maximumPhysicalCalls > 0 &&
      maximumPhysicalCalls <= studyCeiling,
  );
  const priorCarry = identity.priorUsage?.estimatedUnpostedNeurons ?? 0;
  assert(Number.isSafeInteger(priorCarry) && priorCarry >= 0);
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA synchronous = FULL; PRAGMA busy_timeout = 2000;
    CREATE TABLE IF NOT EXISTS study(key TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS checkpoints(id INTEGER PRIMARY KEY, snapshot TEXT NOT NULL, cutoff INTEGER NOT NULL, carry INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS slots(slot TEXT PRIMARY KEY, receipt TEXT);
    CREATE TABLE IF NOT EXISTS debits(id INTEGER PRIMARY KEY, slot TEXT NOT NULL, physical_index INTEGER NOT NULL, checkpoint INTEGER NOT NULL, UNIQUE(slot,physical_index));
    CREATE TABLE IF NOT EXISTS responses(debit INTEGER PRIMARY KEY, result TEXT NOT NULL);`);
  const all = (q, ...v) => db.prepare(q).all(...v);
  const get = (q, ...v) => db.prepare(q).get(...v);
  const run = (q, ...v) => db.prepare(q).run(...v);
  const atomic = (fn) => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };
  try {
    atomic(() => {
      const encoded = JSON.stringify(identity);
      run("INSERT OR IGNORE INTO study VALUES ('identity',?)", encoded);
      assert.equal(
        get("SELECT data FROM study WHERE key='identity'").data,
        encoded,
        "Study code, schedule, account or UTC day changed.",
      );
    });
  } catch (e) {
    db.close();
    throw e;
  }
  return {
    close: () => db.close(),
    checkpoint(snapshot, now = Date.now()) {
      assert.equal(snapshot.plan, "Workers Free");
      assert.equal(snapshot.day, identity.day);
      assert.equal(new Date(now).toISOString().slice(0, 10), identity.day);
      const checked = Date.parse(snapshot.checkedAt);
      assert(
        checked <= now &&
          checked >= now - 60 * 60 * 1000 &&
          new Date(checked).toISOString().slice(0, 10) === identity.day,
        "Check the current account meter again.",
      );
      assert(
        Number.isSafeInteger(snapshot.meterUpperBound) &&
          snapshot.meterUpperBound >= 0 &&
          snapshot.meterUpperBound <= 10000,
      );
      return atomic(() => {
        const data = JSON.stringify(snapshot);
        const last = get("SELECT * FROM checkpoints ORDER BY id DESC LIMIT 1");
        if (last?.snapshot === data) return last.id;
        if (last)
          assert(
            checked > Date.parse(JSON.parse(last.snapshot).checkedAt),
            "The new account snapshot must be later than the last one.",
          );
        const cutoff = get("SELECT coalesce(max(id),0) n FROM debits").n;
        // Add every previously reserved call to the fresh account reading again.
        // A provider token receipt bounds its contribution when the dashboard
        // lags. Missing receipts retain the entire 200-neuron reservation.
        const rollForward = identity.budgetMode === "account-high-water/1";
        const since = rollForward ? (last?.cutoff ?? 0) : 0;
        const previousCost = all(
          "SELECT r.result FROM debits d LEFT JOIN responses r ON r.debit=d.id WHERE d.id>?",
          since,
        ).reduce(
          (n, r) => n + unitCost(r.result && JSON.parse(r.result).usage),
          0,
        );
        let carry = previousCost;
        if (rollForward) {
          const baseline = last
            ? JSON.parse(last.snapshot).meterUpperBound + last.carry
            : identity.priorUsage.accountUsageProjection;
          assert(Number.isSafeInteger(baseline) && baseline >= 0);
          // Both quantities cover the same UTC day. Carry only the projected
          // usage the observed meter has yet to reach; never subtract a debit.
          carry = Math.max(
            0,
            baseline + previousCost - snapshot.meterUpperBound,
          );
        }
        return Number(
          run(
            "INSERT INTO checkpoints(snapshot,cutoff,carry) VALUES (?,?,?)",
            data,
            cutoff,
            carry,
          ).lastInsertRowid,
        );
      });
    },
    claim(slot) {
      return atomic(() => {
        const row = get("SELECT receipt FROM slots WHERE slot=?", slot);
        if (row) {
          assert(
            row.receipt,
            "A dispatch is unresolved. Inspect this slot before resuming.",
          );
          return JSON.parse(row.receipt);
        }
        run("INSERT INTO slots(slot) VALUES (?)", slot);
        return null;
      });
    },
    reserve(slot, index, checkpoint, now = Date.now()) {
      return atomic(() => {
        const cp = get("SELECT * FROM checkpoints ORDER BY id DESC LIMIT 1");
        assert(
          cp && cp.id === checkpoint,
          "Account checkpoint changed. Stop this collector.",
        );
        const snap = JSON.parse(cp.snapshot);
        assert.equal(new Date(now).toISOString().slice(0, 10), identity.day);
        assert(
          now - Date.parse(snap.checkedAt) <= 60 * 60 * 1000,
          "Account check expired.",
        );
        assert(index === 1 || index === 2);
        assert(
          get("SELECT 1 FROM slots WHERE slot=? AND receipt IS NULL", slot),
          "Slot must be claimed first.",
        );
        const total = get("SELECT count(*) n FROM debits").n;
        assert(total < maximumPhysicalCalls, "Physical call cap.");
        const recent = get(
          "SELECT count(*) n FROM debits WHERE id>?",
          cp.cutoff,
        ).n;
        assert(
          snap.meterUpperBound +
            priorCarry +
            cp.carry +
            (recent + 1) * allowance.perPhysicalCall <=
            allowance.freeNeurons - allowance.freeHeadroom,
          "Account neuron allowance.",
        );
        return Number(
          run(
            "INSERT INTO debits(slot,physical_index,checkpoint) VALUES (?,?,?)",
            slot,
            index,
            checkpoint,
          ).lastInsertRowid,
        );
      });
    },
    observe(id, record) {
      assert(get("SELECT 1 FROM debits WHERE id=?", id));
      run(
        "INSERT INTO responses(debit,result) VALUES (?,?)",
        id,
        JSON.stringify(record),
      );
    },
    finish(slot, receipt) {
      if (receipt.code === "quota_exhausted" && !receipt.attempts.length) {
        assert.equal(
          get("SELECT count(*) n FROM debits WHERE slot=?", slot).n,
          0,
        );
        run("DELETE FROM slots WHERE slot=? AND receipt IS NULL", slot);
        return;
      }
      assert.equal(
        get("SELECT count(*) n FROM debits WHERE slot=?", slot).n,
        receipt.attempts.length,
      );
      assert.equal(
        run(
          "UPDATE slots SET receipt=? WHERE slot=? AND receipt IS NULL",
          JSON.stringify(receipt),
          slot,
        ).changes,
        1,
      );
    },
    physical(slot) {
      return all(
        "SELECT d.id,d.physical_index AS physicalIndex,r.result FROM debits d LEFT JOIN responses r ON r.debit=d.id WHERE d.slot=? ORDER BY d.physical_index",
        slot,
      ).map(({ id, physicalIndex, result }) => ({
        id,
        physicalIndex,
        ...(result && JSON.parse(result)),
      }));
    },
    receipts() {
      return all(
        "SELECT receipt FROM slots WHERE receipt IS NOT NULL ORDER BY rowid",
      ).map((r) => JSON.parse(r.receipt));
    },
    budget() {
      return {
        checkpoints: all("SELECT * FROM checkpoints ORDER BY id").map(
          ({ id, snapshot, cutoff, carry }) => ({
            id,
            ...JSON.parse(snapshot),
            previousDebits: cutoff,
            unpostedAllowance: carry,
          }),
        ),
        physicalDebits: get("SELECT count(*) AS n FROM debits").n,
        unresolvedSlots: get(
          "SELECT count(*) AS n FROM slots WHERE receipt IS NULL",
        ).n,
      };
    },
  };
}
