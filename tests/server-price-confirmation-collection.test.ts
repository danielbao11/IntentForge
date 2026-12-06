import { test } from "node:test";
import assert from "node:assert/strict";
import { openJournal } from "../eval/fresh/ledger.mjs";
import {
  priorUsage,
  samplingPlan,
} from "../eval/price-confirmation/collect.mjs";
import { freshIds } from "../eval/price-confirmation/protocol.mjs";

test("Confirmation reconciles 232 known physical calls and the last ten pricing debits without overstating free headroom", async () => {
  const current = await priorUsage({
    checkedAt: "2026-12-06T13:00:00Z",
    priorAppAttempts: 232,
  });
  assert.deepEqual(
    [
      current.dailyEstimatedNeurons,
      current.anchorUpper,
      current.tailEstimatedNeurons,
      current.accountUsageProjection,
    ],
    [4997, 4875, 173, 5048],
  );
  assert.equal(Object.keys(current.receiptHashes).length, 7);
  await assert.rejects(
    priorUsage({ checkedAt: "2026-12-06T13:00:00Z", priorAppAttempts: 172 }),
    /every recorded/,
  );
  const next = await priorUsage({
    checkedAt: "2026-12-07T00:00:01Z",
    priorAppAttempts: 0,
  });
  assert.equal(next.accountUsageProjection, 0);
});

test("Confirmation chooses the registered 72- or 144-slot design independently of optional intermediate replay", () => {
  const audit = freshIds.map((id: string) => ({
    id,
    previous: "one",
    candidate: "one",
    intermediate: null,
    withinByteLimit: true,
  }));
  assert.deepEqual(
    [
      samplingPlan(audit).primarySchedule.length,
      samplingPlan(audit).maximumPhysicalCalls,
    ],
    [72, 80],
  );
  const changed = audit.map((r: (typeof audit)[number], i: number) =>
    i === 0 ? { ...r, candidate: "two" } : r,
  );
  assert.deepEqual(
    [
      samplingPlan(changed).primarySchedule.length,
      samplingPlan(changed).maximumPhysicalCalls,
    ],
    [144, 152],
  );
  const journal = (mode: string, n: number) =>
    openJournal(":memory:", {
      study: "workshop-price-confirmation/1",
      comparisonMode: mode,
      allowance: { maximumPhysicalCalls: n },
    });
  journal("matched", 80).close();
  journal("independent", 152).close();
  assert.throws(() => journal("matched", 81));
  assert.throws(() => journal("independent", 153));
});
