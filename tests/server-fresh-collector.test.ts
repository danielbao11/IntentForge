import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openJournal } from "../eval/fresh/ledger.mjs";
import { collectPhase } from "../eval/fresh/collect.mjs";
import { primarySchedule } from "../eval/fresh/protocol.mjs";

const fixed = Date.parse("2026-12-06T11:00:00Z");
const day = "2026-12-06";
const snapshot = (meterUpperBound = 1300, ms = fixed) => ({
  plan: "Workers Free",
  day,
  checkedAt: new Date(ms).toISOString(),
  meterUpperBound,
});
test("Fresh physical calls retain separate reservations and stop at conservative headroom", () => {
  const j = openJournal(":memory:", { day });
  try {
    const cp = j.checkpoint(snapshot(9290), fixed);
    for (const slot of ["1", "2"]) {
      j.claim(slot);
      const id = j.reserve(slot, 1, cp, fixed);
      if (slot === "1")
        j.observe(id, { usage: { promptTokens: 100, outputTokens: 50 } });
      j.finish(slot, { attempts: [{}] });
    }
    j.claim("3");
    assert.throws(() => j.reserve("3", 1, cp, fixed), /allowance/);
    assert.equal(j.budget().physicalDebits, 2);
    const next = j.checkpoint(snapshot(9350, fixed + 1000), fixed + 1000);
    // New account reading plus conservatively double-counted observed tokens
    // (13) and unresolved usage (200) leaves less than one attempted call.
    assert.equal(j.budget().checkpoints.at(-1)?.unpostedAllowance, 213);
    assert.throws(() => j.reserve("3", 1, cp, fixed + 1000), /changed/);
    assert.throws(() => j.reserve("3", 1, next, fixed + 1000), /allowance/);
    assert.throws(
      () => j.checkpoint(snapshot(9300, fixed - 1000), fixed + 1000),
      /later/,
    );
  } finally {
    j.close();
  }
});
test("A lost process cannot repeat an uncertain call, change source identity, or open a second UTC window", () => {
  const d = mkdtempSync(join(tmpdir(), "if-study-"));
  const db = join(d, "state.sqlite");
  const identity = { day, version: "frozen" };
  const a = openJournal(db, identity);
  const first = a.checkpoint(snapshot(), fixed);
  a.claim("x");
  a.reserve("x", 1, first, fixed);
  a.close();
  try {
    assert.throws(
      () => openJournal(db, { ...identity, version: "different" }),
      /changed/,
    );
    const b = openJournal(db, identity);
    try {
      assert.throws(() => b.claim("x"), /unresolved/);
      assert.throws(() => b.reserve("x", 2, first, fixed + 86400000));
      assert.equal(b.budget().physicalDebits, 1);
      assert.throws(() =>
        b.checkpoint({ ...snapshot(), plan: "Workers Paid" }, fixed),
      );
    } finally {
      b.close();
    }
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});
test("Collector preserves malformed synthetic output; no repeat dispatch on replay", async () => {
  const liveDay = new Date().toISOString().slice(0, 10);
  const j = openJournal(":memory:", { day: liveDay });
  try {
    const cp = j.checkpoint({ ...snapshot(10, Date.now()), day: liveDay });
    let n = 0;
    const args = {
      journal: j,
      checkpoint: cp,
      schedule: [primarySchedule[0]],
      invoke: async () => {
        n++;
        return {
          response: { unknown: "bad" },
          usage: { prompt_tokens: 18, completion_tokens: 7 },
        };
      },
    };
    await collectPhase(args);
    await collectPhase(args);
    assert.equal(n, 1);
    const [r] = j.receipts();
    assert.deepEqual(r.physical[0].rawText, JSON.stringify({ unknown: "bad" }));
    assert.equal(r.physical[0].inputSha256.length, 64);
    assert.equal(r.attempts[0].usage.promptTokens, 18);
    assert.equal(r.code, "invalid_model_output");
    assert.equal(r.output, null);
  } finally {
    j.close();
  }
});
test("A second physical attempt needs its own budget and uncertain failures retain their debit", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const j = openJournal(":memory:", { day: today });
  try {
    const at = j.checkpoint({ ...snapshot(9370, Date.now()), day: today });
    const slot = "retry-eligible";
    j.claim(slot);
    const id = j.reserve(slot, 1, at);
    j.observe(id, { errorClass: "timeout" });
    assert.throws(() => j.reserve(slot, 2, at), /allowance/);
    assert.equal(j.budget().physicalDebits, 1);
    assert.equal(j.physical(slot)[0].errorClass, "timeout");
    assert.throws(() => j.claim(slot), /unresolved/);
  } finally {
    j.close();
  }
});
