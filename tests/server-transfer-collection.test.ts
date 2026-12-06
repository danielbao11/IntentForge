import test from "node:test";
import assert from "node:assert/strict";
import { collectPhase } from "../eval/fresh/collect.mjs";
import { openJournal } from "../eval/fresh/ledger.mjs";
import { priorUsage, transferStudy } from "../eval/transfer/collect.mjs";

test("Transfer accounts for each earlier physical call on the same UTC day", async () => {
  const check = { checkedAt: "2026-12-06T12:00:00Z", priorAppAttempts: 96 };
  const prior = await priorUsage(check);
  assert.equal(prior.physicalCalls, 96);
  assert.equal(prior.estimatedUnpostedNeurons, 2549);
  assert.equal(Object.keys(prior.receiptHashes).length, 4);
  await assert.rejects(
    priorUsage({ ...check, priorAppAttempts: 48 }),
    /all prior/,
  );
  await assert.rejects(
    priorUsage({ ...check, checkedAt: "2026-12-07T00:00:01Z" }),
    /UTC day/,
  );
});
test("Transfer adds prior-day-to-date usage and clamps each study to its own physical ceiling", () => {
  const fixed = Date.parse("2026-12-06T11:00:00Z");
  const day = new Date(fixed).toISOString().slice(0, 10);
  const cp = (j: ReturnType<typeof openJournal>, meterUpperBound: number) =>
    j.checkpoint(
      {
        day,
        checkedAt: new Date(fixed).toISOString(),
        plan: "Workers Free",
        meterUpperBound,
      },
      fixed,
    );
  {
    const j = openJournal(":memory:", {
      day,
      allowance: { maximumPhysicalCalls: 1 },
    });
    try {
      const id = cp(j, 1000);
      j.claim("one");
      j.reserve("one", 1, id, fixed);
      j.finish("one", { attempts: [{}] });
      j.claim("two");
      assert.throws(() => j.reserve("two", 1, id, fixed), /cap/);
    } finally {
      j.close();
    }
  }
  const j = openJournal(":memory:", {
    day,
    priorUsage: { estimatedUnpostedNeurons: 2549 },
    allowance: { maximumPhysicalCalls: 40 },
  });
  try {
    const id = cp(j, 7000);
    j.claim("one");
    assert.throws(() => j.reserve("one", 1, id, fixed), /allowance/);
  } finally {
    j.close();
  }
});
test("Transfer segment stops before claiming another slot and resumption follows frozen order", async () => {
  const when = new Date();
  const day = when.toISOString().slice(0, 10);
  const j = openJournal(":memory:", {
    day,
    allowance: { maximumPhysicalCalls: 40 },
  });
  try {
    const cp = j.checkpoint({
      day,
      checkedAt: when.toISOString(),
      plan: "Workers Free",
      meterUpperBound: 100,
    });
    const args = {
      journal: j,
      checkpoint: cp,
      schedule: transferStudy.primarySchedule,
      study: transferStudy,
      maximumNewSlots: 12,
      runInterpret: async () => ({
        output: {
          kind: "clarification",
          question: "Which value?",
          choices: [],
        },
        code: "local-test-only",
        attempts: [],
      }),
      invoke: async () => {
        throw Error("A zero-attempt outcome must never reach the provider.");
      },
    };
    assert.equal((await collectPhase(args)).complete, 12);
    assert.deepEqual(j.budget().unresolvedSlots, 0);
    assert.equal((await collectPhase(args)).complete, 24);
    assert.deepEqual(
      j
        .receipts()
        .map(({ id, arm, promptRevision }) => ({ id, arm, promptRevision })),
      transferStudy.primarySchedule.map(({ id, arm }) => ({
        id,
        arm,
        promptRevision: transferStudy.revisions[arm],
      })),
    );
    assert.equal(j.budget().physicalDebits, 0);
    assert.equal(j.budget().unresolvedSlots, 0);
  } finally {
    j.close();
  }
});
