import assert from "node:assert/strict";
import test from "node:test";
import { frozenModel, settings } from "../eval/language-context.mjs";
import { createLocalStore } from "../server/local-store.ts";
import { reserveAttempt } from "../server/store.ts";
import { frozenEvaluation } from "../worker/frozen-evaluation.ts";
import {
  frozenAllowanceDay,
  frozenBudgetPolicy,
  frozenOperator,
  frozenRoom,
  reserveFrozenAttempt,
} from "../worker/frozen-budget.ts";

const midnight = Date.parse(frozenAllowanceDay + "T00:00:00Z");
const nextMidnight = midnight + 86_400_000;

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
