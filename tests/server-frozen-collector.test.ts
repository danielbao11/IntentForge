import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  collectFrozenTrials,
  verifyRemotePlan,
} from "../scripts/live-language.mjs";
import {
  frozenAllowanceDay,
  frozenBudgetPolicy,
  frozenCompletionElection,
} from "../worker/frozen-budget.ts";
import {
  allCases,
  arms,
  frozenModel,
  manifestFingerprint,
  pinnedCases,
  settings,
} from "../eval/language-context.mjs";
import { FROZEN_PROMPT_REVISION } from "../server/ai.ts";

const within = Date.parse(frozenAllowanceDay + "T12:00:00Z");
const expired = within + 86400000;
function planService(policy: unknown) {
  const paths: string[] = [];
  return {
    paths,
    async fetch(url: string) {
      const route = new URL(url).pathname;
      paths.push(route);
      assert.equal(route, "/full/plan", "no trial may be dispatched");
      return Response.json({
        model: frozenModel,
        pinnedCases,
        allCases,
        arms,
        settings,
        promptRevision: FROZEN_PROMPT_REVISION,
        manifestFingerprint,
        durableReceipts: true,
        budgetPolicy: policy,
      });
    },
  };
}

test("the collector refuses unrequested, missing or mismatched deployed budgets before dispatch", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "intentforge-operator-budget-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const ordinary = frozenBudgetPolicy(undefined, within);
  const dated = frozenBudgetPolicy(frozenAllowanceDay, within);
  const examples = [
    [undefined, dated],
    [frozenAllowanceDay, ordinary],
    [frozenAllowanceDay, undefined],
    [
      frozenAllowanceDay,
      { ...dated, sessionAttempts: dated.sessionAttempts + 1 },
    ],
  ] as const;
  for (const [day, policy] of examples) {
    const service = planService(policy);
    await assert.rejects(
      collectFrozenTrials(service, join(dir, "trials.ndjson"), {
        full: true,
        allowanceDay: day,
        clock: () => within,
      }),
      /budget policy differs/,
    );
    assert.deepEqual(service.paths, ["/full/plan"]);
  }
});

test("the collector closes a dated run at UTC expiry without claiming another slot", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "intentforge-operator-expiry-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const service = planService(frozenBudgetPolicy(frozenAllowanceDay, within));
  const file = join(dir, "trials.ndjson");
  await assert.rejects(
    collectFrozenTrials(service, file, {
      full: true,
      allowanceDay: frozenAllowanceDay,
      clock: () => expired,
    }),
    /outside its authorized UTC day/,
  );
  assert.deepEqual(service.paths, []);
  let reads = 0;
  const result = await collectFrozenTrials(service, file, {
    full: true,
    allowanceDay: frozenAllowanceDay,
    clock: () => (reads++ ? expired : within),
  });
  assert.deepEqual(result, {
    completedRows: 0,
    stopped: "allowance_window_closed",
  });
  assert.deepEqual(service.paths, ["/full/plan"]);
});

test("the completion election requires its own deployed policy and the exact prior cohort", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "intentforge-completion-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "trials.ndjson");
  const firstEdition = frozenBudgetPolicy(frozenAllowanceDay, within);
  const completion = frozenBudgetPolicy(
    frozenAllowanceDay,
    within,
    frozenCompletionElection,
  );
  for (const [opts, policy, expected] of [
    [
      { completionDay: frozenAllowanceDay },
      firstEdition,
      /budget policy differs/,
    ],
    [{ allowanceDay: frozenAllowanceDay }, completion, /budget policy differs/],
    [
      { completionDay: frozenAllowanceDay, allowanceDay: frozenAllowanceDay },
      completion,
      /single dated/,
    ],
    [
      { completionDay: frozenAllowanceDay },
      completion,
      /38 published receipts/,
    ],
  ] as const) {
    const service = planService(policy);
    await assert.rejects(
      collectFrozenTrials(service, file, {
        full: true,
        clock: () => within,
        ...opts,
      }),
      expected,
    );
    assert.ok(service.paths.every((p) => p === "/full/plan"));
  }
});

test("verification checks the full private plan without touching a trial or a receipt", async () => {
  const policy = frozenBudgetPolicy();
  const service = planService(policy);
  const result = await verifyRemotePlan(service, true, policy);
  assert.deepEqual(result.budgetPolicy, policy);
  assert.equal(result.manifestFingerprint, manifestFingerprint);
  assert.deepEqual(service.paths, ["/full/plan"]);
});
