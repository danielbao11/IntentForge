import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { interpret } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { frozenModel } from "../language-context.mjs";
import { runCollection } from "../fresh/collect.mjs";
import { unitCost } from "../fresh/ledger.mjs";
import { priorUsage as beforePricing } from "../pricing/collect.mjs";
import {
  freshContext,
  freshIds,
  independentSchedule,
  primarySchedule,
  revisions,
} from "./protocol.mjs";

const sha = (data) => createHash("sha256").update(data).digest("hex");
const receiptPath = "eval/pricing/results/receipts.ndjson";
const receiptHash =
  "208c84dd55800cbe714c6e32d0d8f397b037d138417cae127493732afad8e457";
const intermediate = "workshop-interpreter/12";
export const room = "price-confirmation-evaluation";
async function pinnedFile(path, digest) {
  const bytes = await readFile(new URL("../../" + path, import.meta.url));
  assert.equal(sha(bytes), digest, path);
  return bytes.toString("utf8");
}

export async function priorUsage(check) {
  const run = JSON.parse(
    await pinnedFile(
      "eval/pricing/results/run.json",
      "ec363d7470d9366fb764c0cb473221179bddf3c7378b19d5c2733a648dd6d70f",
    ),
  );
  const last = run.budget.checkpoints.at(-1);
  const day = check.checkedAt.slice(0, 10);
  assert(day >= last.day, "Account check predates previous pricing study.");
  const sameDay = day === last.day;
  const earlier = await beforePricing({
    ...check,
    priorAppAttempts: sameDay ? run.priorAppAttempts : 0,
  });
  let calls = earlier.physicalCalls,
    daily = earlier.dailyEstimatedNeurons,
    tail = 0;
  const ids = [];
  const receipts = await pinnedFile(receiptPath, receiptHash);
  for (const receipt of receipts.trim().split("\n").map(JSON.parse)) {
    assert.equal(receipt.physical.length, receipt.attempts.length);
    for (const [i, attempt] of receipt.attempts.entries()) {
      const debit = receipt.physical[i].id;
      ids.push(debit);
      assert(
        attempt.time <= Date.parse(check.checkedAt),
        "The meter check predates a known model call.",
      );
      if (new Date(attempt.time).toISOString().slice(0, 10) !== day) continue;
      calls++;
      const cost = unitCost(attempt.usage);
      daily += cost;
      if (debit > last.previousDebits) tail += cost;
    }
  }
  assert.equal(run.budget.unresolvedSlots, 0);
  assert.deepEqual(
    ids,
    Array.from({ length: run.budget.physicalDebits }, (_, i) => i + 1),
  );
  assert.equal(
    calls,
    check.priorAppAttempts,
    "Include every recorded same-day physical attempt.",
  );
  const anchor = sameDay ? last.meterUpperBound + last.unpostedAllowance : 0;
  return {
    physicalCalls: calls,
    dailyEstimatedNeurons: daily,
    anchorUpper: anchor,
    anchorTime: last.checkedAt,
    tailEstimatedNeurons: tail,
    accountUsageProjection: Math.max(daily, anchor + tail),
    receiptHashes: { ...earlier.receiptHashes, [receiptPath]: receiptHash },
  };
}

export async function comparePrompts() {
  const audit = [];
  for (const id of freshIds) {
    const row = { id, withinByteLimit: true };
    for (const [arm, revision] of Object.entries({
      ...revisions,
      intermediate,
    })) {
      let digest = null,
        admissible = false,
        invoked = false;
      await interpret(
        {
          model: frozenModel,
          supportsReadbacks: true,
          checkInput(system, body) {
            digest = sha(JSON.stringify(bindingInput(system, body)));
            checkBindingInput(system, body);
            admissible = true;
          },
          async reserve() {
            throw Error("Offline preflight.");
          },
          async run() {
            invoked = true;
            throw Error("No live dispatch during preflight.");
          },
        },
        room,
        "study-operator",
        freshContext(id),
        revision,
      );
      assert(!invoked);
      row[arm] = arm === "intermediate" && !admissible ? null : digest;
      if (arm !== "intermediate") row.withinByteLimit &&= admissible;
    }
    audit.push(row);
  }
  return audit;
}

export function samplingPlan(inputAudit) {
  assert.deepEqual(
    inputAudit.map((x) => x.id),
    freshIds,
  );
  const matched = inputAudit.every(
    (x) => x.withinByteLimit && x.previous && x.previous === x.candidate,
  );
  return {
    comparisonMode: matched ? "matched" : "independent",
    inputAudit,
    primarySchedule: matched ? primarySchedule : independentSchedule,
    maximumPhysicalCalls: matched ? 80 : 152,
  };
}
async function main() {
  await runCollection({
    name: "workshop-price-confirmation/1",
    directory: "eval/price-confirmation",
    room,
    inputsSha256:
      "7838cbf9b3f4c35d89a8331dc681c1c9d9ff8e286cb7785b73bcafd3502466c8",
    revisions,
    context: freshContext,
    ...samplingPlan(await comparePrompts()),
    historicalSchedule: [],
    batchSlots: 12,
    budgetMode: "account-high-water/1",
    carryPrior: priorUsage,
    additionalSources: [
      "eval/price-confirmation/collect.mjs",
      "eval/pricing/collect.mjs",
      "eval/pricing/score.mjs",
      "eval/fresh/protocol.mjs",
      "eval/fresh/inputs.json",
      "eval/transfer/score.mjs",
    ],
    checkRevisions(module) {
      assert.equal(module.REGISTRATION_PROMPT_REVISION, revisions.previous);
      assert.equal(module.PRICE_PROMPT_REVISION, intermediate);
      assert.equal(module.PROMPT_REVISION, revisions.candidate);
    },
  });
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
