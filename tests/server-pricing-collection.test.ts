import { test } from "node:test";
import assert from "node:assert/strict";
import { openJournal } from "../eval/fresh/ledger.mjs";
import { priorUsage, samplingPlan } from "../eval/pricing/collect.mjs";
import { freshIds } from "../eval/pricing/protocol.mjs";

test("Pricing collector carries all 172 same-day debits, retaining the last effective meter and only its unposted tail", async () => {
  const current = await priorUsage({
    checkedAt: "2026-12-06T12:00:00Z",
    priorAppAttempts: 172,
  });
  assert.deepEqual(
    [
      current.physicalCalls,
      current.dailyEstimatedNeurons,
      current.anchorUpper,
      current.tailEstimatedNeurons,
      current.accountUsageProjection,
    ],
    [172, 3950, 3819, 182, 4001],
  );
  assert.equal(Object.keys(current.receiptHashes).length, 6);
  await assert.rejects(
    priorUsage({ checkedAt: "2026-12-06T12:00:00Z", priorAppAttempts: 132 }),
    /every previous/,
  );
  await assert.rejects(
    priorUsage({ checkedAt: "2026-12-06T11:00:00Z", priorAppAttempts: 172 }),
    /predates/,
  );
  const fresh = await priorUsage({
    checkedAt: "2026-12-07T00:01:00Z",
    priorAppAttempts: 0,
  });
  assert.equal(fresh.accountUsageProjection, 0);
});

test("Pricing study binds complete prompt audit to the 60- or 120-slot design before collection", () => {
  const captures = freshIds.map((id: string) => ({
    id,
    previous: "digest",
    candidate: "digest",
    withinByteLimit: true,
  }));
  const matched = samplingPlan(captures);
  assert.equal(matched.primarySchedule.length, 60);
  assert.equal(matched.maximumPhysicalCalls, 68);
  assert.throws(
    () => samplingPlan(captures.slice(1)),
    /every scheduled request/,
  );
  for (const change of [
    { candidate: "different" },
    { withinByteLimit: false },
  ]) {
    const changed = captures.slice();
    changed[1] = { ...captures[1], ...change };
    const plan = samplingPlan(changed);
    assert.equal(plan.comparisonMode, "independent");
    assert.equal(plan.primarySchedule.length, 120);
    assert.equal(plan.maximumPhysicalCalls, 128);
  }
});

test("Private pricing ceilings cannot be borrowed by another study or the matched-response schedule", () => {
  const journal = (
    study: string,
    comparisonMode: string,
    maximumPhysicalCalls: number,
  ) =>
    openJournal(":memory:", {
      study,
      comparisonMode,
      allowance: { maximumPhysicalCalls },
    });
  journal("workshop-pricing/1", "matched", 68).close();
  journal("workshop-pricing/1", "independent", 128).close();
  assert.throws(() => journal("workshop-pricing/1", "matched", 69));
  assert.throws(() => journal("workshop-pricing/1", "independent", 129));
  assert.throws(() => journal("workshop-pricing/1", "typo", 1));
  assert.throws(() => journal("unknown", "independent", 53));
});
