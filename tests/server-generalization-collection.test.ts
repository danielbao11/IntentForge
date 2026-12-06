import test from "node:test";
import assert from "node:assert/strict";
import { openJournal } from "../eval/fresh/ledger.mjs";
import { collectPhase } from "../eval/fresh/collect.mjs";
import {
  comparePrompts,
  samplingPlan,
  priorUsage,
} from "../eval/generalization/collect.mjs";
import {
  freshContext,
  freshIds,
  revisions,
} from "../eval/generalization/protocol.mjs";
import type { Provider } from "../server/ai.ts";

test("Entire study design switches before inference if a single wire input differs or exceeds the ceiling", async () => {
  const ids = freshIds.slice(0, 2);
  for (const variant of ["matched", "changed", "oversize"]) {
    const audit = await comparePrompts(
      ids,
      async (
        p: Provider,
        _room: string,
        _actor: string,
        ctx: ReturnType<typeof freshContext>,
        revision: string,
      ) => {
        let body = ctx.request;
        if (ctx.requestId === ids[1] && revision === revisions.candidate) {
          if (variant === "changed") body += " changed";
          if (variant === "oversize") body = "x".repeat(2701);
        }
        try {
          p.checkInput!("fixture", body);
          await p.reserve("r", "a");
        } catch {
          return { output: null, attempts: [] };
        }
        assert.fail("The preflight cannot reserve a model call.");
      },
    );
    const plan = samplingPlan(audit);
    const matched = variant === "matched";
    assert.equal(plan.comparisonMode, matched ? "matched" : "independent");
    assert.equal(plan.primarySchedule.length, matched ? 40 : 80);
    assert.equal(plan.maximumPhysicalCalls, matched ? 48 : 88);
  }
});

test("Known usage after the earlier account snapshot is counted across the correct UTC boundary", async () => {
  const current = await priorUsage({
    checkedAt: "2026-12-06T12:00:00Z",
    priorAppAttempts: 132,
  });
  assert.equal(current.dailyEstimatedNeurons, 3250);
  assert.equal(current.tailEstimatedNeurons, 701);
  assert.equal(current.accountUsageProjection, 3301);
  await assert.rejects(
    priorUsage({ checkedAt: "2026-12-06T12:00:00Z", priorAppAttempts: 96 }),
  );
  const next = await priorUsage({
    checkedAt: "2026-12-07T00:01:00Z",
    priorAppAttempts: 0,
  });
  assert.equal(next.accountUsageProjection, 0);
});

test("Journal high-water estimate carries delayed and uncertain usage and admits no paid overage", () => {
  const start = Date.parse("2026-12-06T12:00:00Z");
  const journal = openJournal(":memory:", {
    study: "workshop-generalization/1",
    day: "2026-12-06",
    allowance: { maximumPhysicalCalls: 88 },
    budgetMode: "account-high-water/1",
    priorUsage: { accountUsageProjection: 9400 },
  });
  const cp = (delay: number, meterUpperBound: number) =>
    journal.checkpoint(
      {
        day: "2026-12-06",
        plan: "Workers Free",
        checkedAt: new Date(start + delay).toISOString(),
        meterUpperBound,
      },
      start + delay,
    );
  try {
    const one = cp(0, 8500);
    journal.claim("a");
    const debit = journal.reserve("a", 1, one, start);
    journal.observe(debit, { usage: { promptTokens: 100, outputTokens: 10 } });
    journal.finish("a", { attempts: [{}] });
    journal.claim("b");
    assert.throws(() => journal.reserve("b", 1, one, start), /allowance/);
    // 100 input and 10 output tokens round up to 5 neurons. The
    // allowance available after the new check includes only the outstanding 105.
    const two = cp(1000, 9300);
    assert.equal(journal.budget().checkpoints.at(-1).unpostedAllowance, 105);
    journal.reserve("b", 1, two, start + 1000);
    assert.throws(() => journal.claim("b"), /unresolved/);
    const three = cp(2000, 9600);
    assert.equal(journal.budget().checkpoints.at(-1).unpostedAllowance, 5);
    assert.throws(
      () => journal.reserve("b", 2, three, start + 2000),
      /allowance/,
    );
    const four = cp(3000, 9800);
    assert.equal(journal.budget().checkpoints.at(-1).unpostedAllowance, 0);
    assert.throws(
      () => journal.reserve("b", 2, four, start + 3000),
      /allowance/,
    );
  } finally {
    journal.close();
  }
});

test("A post-preflight payload mismatch stops before reservation or dispatch", async () => {
  const day = new Date().toISOString().slice(0, 10);
  const journal = openJournal(":memory:", { day });
  let invoked = 0;
  const id = freshIds[0];
  try {
    const cp = journal.checkpoint({
      day,
      plan: "Workers Free",
      checkedAt: new Date().toISOString(),
      meterUpperBound: 0,
    });
    await assert.rejects(
      collectPhase({
        journal,
        checkpoint: cp,
        schedule: [{ id, arm: "previous" }],
        study: {
          context: freshContext,
          revisions,
          inputAudit: [{ id, previous: "wrong" }],
        },
        invoke: async () => {
          invoked++;
        },
      }),
      /changed after the preflight/,
    );
    assert.equal(journal.budget().physicalDebits, 0);
    assert.equal(invoked, 0);
  } finally {
    journal.close();
  }
});
