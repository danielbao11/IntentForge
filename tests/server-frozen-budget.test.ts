import assert from "node:assert/strict";
import test from "node:test";
import { frozenModel, settings } from "../eval/language-context.mjs";
import { hostedConfig } from "../scripts/hosted-config.mjs";
import { readFileSync } from "node:fs";
import { createLocalStore } from "../server/local-store.ts";
import { reserveAttempt } from "../server/store.ts";
import { frozenEvaluation } from "../worker/frozen-evaluation.ts";
import {
  frozenAllowanceDay,
  frozenBudgetPolicy,
  frozenCompletionElection,
  frozenOperator,
  frozenRoom,
  reserveFrozenAttempt,
} from "../worker/frozen-budget.ts";

const midnight = Date.parse(frozenAllowanceDay + "T00:00:00Z");
const nextMidnight = midnight + 86_400_000;

test("the explicit completion deployment policy expires and leaves v1 config and public bindings intact", () => {
  const base = JSON.parse(
    readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"),
  );
  const flag = "--finish-frozen-study=" + frozenAllowanceDay;
  const original = "--frozen-allowance-utc-day=" + frozenAllowanceDay;
  const args = ["verified-free-ai", flag];
  const completed = hostedConfig(base, args, midnight);
  const prior = hostedConfig(base, ["verified-free-ai", original], midnight);
  assert.deepEqual(completed, {
    ...prior,
    vars: { ...prior.vars, FROZEN_EVAL_ELECTION: frozenCompletionElection },
  });
  assert.equal(
    hostedConfig(base, ["verified-free-ai"], midnight).vars
      .FROZEN_EVAL_ALLOWANCE_UTC_DAY,
    undefined,
  );
  const policy = frozenBudgetPolicy(
    completed.vars.FROZEN_EVAL_ALLOWANCE_UTC_DAY,
    midnight,
    completed.vars.FROZEN_EVAL_ELECTION,
  );
  assert.deepEqual(policy, {
    revision: "frozen-budget/2",
    election: "finish-frozen-study",
    elevatedUtcDay: frozenAllowanceDay,
    globalAttempts: 49,
    globalEstimatedNeurons: 9800,
    roomAttempts: 49,
    sessionAttempts: 49,
    estimatedNeuronsPerAttempt: 200,
  });
  assert.equal(
    policy.globalEstimatedNeurons,
    policy.globalAttempts * policy.estimatedNeuronsPerAttempt,
  );
  assert.ok(policy.globalEstimatedNeurons < 10000);
  for (const invalid of [
    ["storage", flag],
    ["verified-free-ai", flag, original],
    ["verified-free-ai", "--finish-frozen-study=2026-12-07"],
  ])
    assert.throws(() => hostedConfig(base, invalid, midnight), /Usage/);
  for (const time of [midnight - 1, nextMidnight]) {
    assert.throws(() => hostedConfig(base, args, time), /Usage/);
    assert.deepEqual(
      frozenBudgetPolicy(frozenAllowanceDay, time, frozenCompletionElection),
      frozenBudgetPolicy(undefined, time),
    );
  }
  assert.deepEqual(
    frozenBudgetPolicy(undefined, midnight, frozenCompletionElection),
    frozenBudgetPolicy(undefined, midnight),
  );
  assert.deepEqual(
    frozenBudgetPolicy(frozenAllowanceDay, midnight, "unknown"),
    frozenBudgetPolicy(undefined, midnight),
  );
});

test("the completion election retains the original 30 debits and admits only 19 additional physical attempts", (t) => {
  const store = createLocalStore();
  t.after(() => store.close());
  reserveAttempt(store, "fictional-workshop", "editor", 200, midnight);
  for (let i = 1; i < 30; i++)
    reserveFrozenAttempt(store, frozenAllowanceDay, midnight);
  const publicReserve = () =>
    reserveAttempt(store, "fictional-workshop", "editor", 200, midnight);
  const originalReserve = () =>
    reserveFrozenAttempt(store, frozenAllowanceDay, midnight);
  const completionReserve = () =>
    reserveFrozenAttempt(
      store,
      frozenAllowanceDay,
      midnight,
      frozenCompletionElection,
    );
  assert.throws(publicReserve, /allowance/);
  assert.throws(originalReserve, /allowance/);
  for (let i = 30; i < 49; i++) completionReserve();
  for (const reserve of [publicReserve, originalReserve, completionReserve])
    assert.throws(reserve, /allowance/);
  assert.deepEqual(
    Object.fromEntries(
      store.rows("SELECT k,count FROM meters").map((r) => [r.k, r.count]),
    ),
    {
      [frozenAllowanceDay + "/attempts"]: 49,
      [frozenAllowanceDay + "/neurons"]: 9800,
      [frozenAllowanceDay + "/room/fictional-workshop"]: 1,
      [frozenAllowanceDay + "/session/fictional-workshop/editor"]: 1,
      [frozenAllowanceDay + "/room/" + frozenRoom]: 48,
      [frozenAllowanceDay + "/session/" + frozenRoom + "/" + frozenOperator]:
        48,
    },
  );
});

test("the completion policy refuses a repair whose neuron reservation would exceed 9800, even below 49 attempts", (t) => {
  const store = createLocalStore();
  t.after(() => store.close());
  reserveAttempt(store, "fictional-workshop", "editor", 5900, midnight);
  const reserve = () =>
    reserveFrozenAttempt(
      store,
      frozenAllowanceDay,
      midnight,
      frozenCompletionElection,
    );
  for (let i = 0; i < 19; i++) reserve();
  assert.throws(reserve, /allowance/);
  assert.equal(
    store.rows(
      "SELECT count FROM meters WHERE k=?",
      frozenAllowanceDay + "/neurons",
    )[0].count,
    9700,
  );
  assert.equal(
    store.rows(
      "SELECT count FROM meters WHERE k=?",
      frozenAllowanceDay + "/attempts",
    )[0].count,
    20,
  );
});

test("operator election begins and expires at UTC midnight; ordinary reservations keep their caps", async (t) => {
  const store = createLocalStore();
  t.after(() => store.close());
  const standard = frozenBudgetPolicy(undefined, midnight);
  assert.deepEqual(standard, {
    revision: "frozen-budget/1",
    elevatedUtcDay: null,
    globalAttempts: 30,
    globalEstimatedNeurons: 6000,
    roomAttempts: 8,
    sessionAttempts: 4,
    estimatedNeuronsPerAttempt: 200,
  });
  for (const time of [midnight - 1, nextMidnight]) {
    assert.deepEqual(frozenBudgetPolicy(frozenAllowanceDay, time), standard);
    for (let i = 0; i < 4; i++)
      reserveFrozenAttempt(store, frozenAllowanceDay, time);
    assert.throws(
      () => reserveFrozenAttempt(store, frozenAllowanceDay, time),
      /allowance/,
    );
  }
  assert.deepEqual(frozenBudgetPolicy("2026-12-07", midnight), standard);
  for (const time of [midnight, nextMidnight - 1]) {
    const policy = frozenBudgetPolicy(frozenAllowanceDay, time);
    assert.deepEqual(policy, {
      ...standard,
      elevatedUtcDay: frozenAllowanceDay,
      roomAttempts: 30,
      sessionAttempts: 30,
    });
    const response = await frozenEvaluation(
      new Request("https://private.internal/full/plan"),
      undefined,
      undefined,
      policy,
    );
    assert.deepEqual((await response.json()).budgetPolicy, policy);
  }
  // Old private reservations and ordinary workshop code use the original four counters.
  for (let i = 0; i < 4; i++)
    reserveAttempt(store, frozenRoom, frozenOperator, 200, midnight);
  assert.throws(
    () => reserveAttempt(store, frozenRoom, frozenOperator, 200, midnight),
    /allowance/,
  );
  for (let i = 4; i < 30; i++)
    reserveFrozenAttempt(store, frozenAllowanceDay, midnight);
  assert.throws(
    () => reserveFrozenAttempt(store, frozenAllowanceDay, midnight),
    /allowance/,
  );
  const rows = store.rows(
    "SELECT k,count FROM meters WHERE k LIKE ? ORDER BY k",
    frozenAllowanceDay + "/%",
  );
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.k, r.count])), {
    [frozenAllowanceDay + "/attempts"]: 30,
    [frozenAllowanceDay + "/neurons"]: 6000,
    [frozenAllowanceDay + "/room/" + frozenRoom]: 30,
    [frozenAllowanceDay + "/session/" + frozenRoom + "/" + frozenOperator]: 30,
  });
});

test("a workshop debit and two concurrently admitted operator slots share the final global reservation", async (t) => {
  const store = createLocalStore();
  t.after(() => store.close());
  reserveAttempt(
    store,
    "fictional-workshop",
    "fictional-editor",
    200,
    midnight,
  );
  for (let i = 0; i < 28; i++)
    reserveFrozenAttempt(store, frozenAllowanceDay, midnight);
  let calls = 0;
  const provider = {
    model: frozenModel,
    settings,
    async reserve(room: string, actor: string) {
      assert.equal(room, frozenRoom);
      assert.equal(actor, frozenOperator);
      reserveFrozenAttempt(store, frozenAllowanceDay, midnight);
    },
    async run() {
      calls++;
      return {
        text: JSON.stringify({
          kind: "clarification",
          question: "Which amount?",
          choices: [],
        }),
      };
    },
  };
  const submit = async (id: string) => {
    const request = new Request("https://private.internal/full/trial", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, arm: "shared-brief" }),
    });
    const result = await frozenEvaluation(
      request,
      provider,
      store,
      frozenBudgetPolicy(frozenAllowanceDay, midnight),
    );
    assert.equal(result.status, 200);
    return await result.json();
  };
  const ids = ["dev-05", "dev-06"];
  const results = await Promise.all(ids.map(submit));
  assert.deepEqual(results.map((r) => r.attempts.length).sort(), [0, 1]);
  const winner = results.findIndex((r) => r.attempts.length === 1);
  assert.equal(results[1 - winner].code, "quota_exhausted");
  assert.deepEqual(await submit(ids[winner]), results[winner]);
  assert.equal(calls, 1);
  assert.throws(
    () =>
      reserveAttempt(
        store,
        "fictional-workshop",
        "another-editor",
        200,
        midnight,
      ),
    /allowance/,
  );
  assert.equal(
    store.rows(
      "SELECT count FROM meters WHERE k=?",
      frozenAllowanceDay + "/room/" + frozenRoom,
    )[0].count,
    29,
  );
  assert.equal(
    store.rows(
      "SELECT count FROM meters WHERE k=?",
      frozenAllowanceDay + "/neurons",
    )[0].count,
    6000,
  );
});

test("a frozen attempt cannot spend the last 200 estimated neurons if the shared balance is smaller", (t) => {
  const store = createLocalStore();
  t.after(() => store.close());
  reserveAttempt(
    store,
    "fictional-workshop",
    "fictional-editor",
    5900,
    midnight,
  );
  assert.throws(
    () => reserveFrozenAttempt(store, frozenAllowanceDay, midnight),
    /allowance/,
  );
  assert.equal(
    store.rows(
      "SELECT count FROM meters WHERE k=?",
      frozenAllowanceDay + "/attempts",
    )[0].count,
    1,
  );
  assert.equal(
    store.rows(
      "SELECT count FROM meters WHERE k=?",
      frozenAllowanceDay + "/neurons",
    )[0].count,
    5900,
  );
});
