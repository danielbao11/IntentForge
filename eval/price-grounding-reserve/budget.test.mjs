import assert from "node:assert/strict";
import test from "node:test";
import { priorUsage } from "./collect.mjs";

test("same-day carry includes the later hosted smoke with a full reservation", async () => {
  const check = {
    checkedAt: "2026-12-07T03:00:00.000Z",
    priorAppAttempts: 121,
  };
  const carry = await priorUsage(check);
  assert.equal(carry.physicalCalls, 121);
  assert.equal(carry.publicSmokeAllowance, 200);
  assert.equal(carry.dailyEstimatedNeurons, 2325);
  assert.equal(carry.accountUsageProjection, 2325);
  await assert.rejects(priorUsage({ ...check, priorAppAttempts: 120 }));
  await assert.rejects(
    priorUsage({ ...check, checkedAt: "2026-12-07T02:29:41.000Z" }),
  );
});

test("the archived primary and its later smoke expire on UTC rollover", async () => {
  const check = { checkedAt: "2026-12-08T00:00:02.000Z", priorAppAttempts: 0 };
  const carry = await priorUsage(check);
  assert.equal(carry.physicalCalls, 0);
  assert.equal(carry.publicSmokeAllowance, 0);
  assert.equal(carry.accountUsageProjection, 0);
  await assert.rejects(priorUsage({ ...check, priorAppAttempts: 121 }));
});
