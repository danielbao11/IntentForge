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
import {
  freshContext,
  freshIds,
  independentSchedule,
  primarySchedule,
  revisions,
} from "./protocol.mjs";

const sha = (data) => createHash("sha256").update(data).digest("hex");
const priorRun = "eval/generalization/results/run.json";
const priorReceipts = "eval/generalization/results/receipts.ndjson";
async function pinnedFile(name, digest) {
  const bytes = await readFile(new URL("../../" + name, import.meta.url));
  assert.equal(sha(bytes), digest, "Archived file changed: " + name);
  return bytes.toString("utf8");
}

// The previous journal's final checkpoint includes all of its earlier
// checkpoints and the five older archives. Add only its subsequent debits.
export async function priorUsage(check) {
  const previous = JSON.parse(
    await pinnedFile(
      priorRun,
      "cfe75f7f9e691865d68ba34324c5a1118197bd14b3117f872a044da0fed6e3de",
    ),
  );
  const hashes = {
    ...previous.priorUsage.receiptHashes,
    [priorReceipts]:
      "e3aca62fa141f266028a990d8635f22df7ea5a872aecc4e53b8def785eb0c893",
  };
  const lastCheck = previous.budget.checkpoints.at(-1);
  const day = check.checkedAt.slice(0, 10);
  assert(
    day >= lastCheck.day,
    "The previous study is dated later than the current account check.",
  );
  const sameDay = lastCheck.day === day;
  const effectiveMeter = sameDay
    ? lastCheck.meterUpperBound + lastCheck.unpostedAllowance
    : 0;
  const seenDebits = [];
  let calls = 0,
    dailyCost = 0,
    afterCheck = 0;
  for (const [path, digest] of Object.entries(hashes)) {
    const contents = await pinnedFile(path, digest);
    for (const line of contents.trim().split("\n")) {
      const receipt = JSON.parse(line);
      for (const [i, attempt] of receipt.attempts.entries()) {
        const lastStudy = path === priorReceipts;
        if (lastStudy) seenDebits.push(receipt.physical[i].id);
        if (new Date(attempt.time).toISOString().slice(0, 10) !== day) continue;
        calls++;
        assert(
          attempt.time <= Date.parse(check.checkedAt),
          "Account check predates an archived attempt.",
        );
        const neurons = unitCost(attempt.usage);
        dailyCost += neurons;
        if (
          sameDay &&
          lastStudy &&
          receipt.physical[i].id > lastCheck.previousDebits
        )
          afterCheck += neurons;
      }
    }
  }
  assert.equal(previous.budget.unresolvedSlots, 0);
  assert.deepEqual(
    seenDebits,
    Array.from({ length: previous.budget.physicalDebits }, (_, i) => i + 1),
  );
  assert.equal(
    calls,
    check.priorAppAttempts,
    "Include every previous same-day physical attempt.",
  );
  return {
    physicalCalls: calls,
    dailyEstimatedNeurons: dailyCost,
    anchorUpper: effectiveMeter,
    anchorTime: lastCheck.checkedAt,
    tailEstimatedNeurons: afterCheck,
    accountUsageProjection: Math.max(dailyCost, effectiveMeter + afterCheck),
    receiptHashes: hashes,
  };
}

export async function comparePrompts(ids = freshIds, run = interpret) {
  const rows = [];
  for (const id of ids) {
    const row = { id, withinByteLimit: true };
    for (const [arm, revision] of Object.entries(revisions)) {
      let digest = null,
        valid = false,
        calls = 0;
      await run(
        {
          model: frozenModel,
          supportsReadbacks: true,
          checkInput(system, body) {
            digest = sha(JSON.stringify(bindingInput(system, body)));
            checkBindingInput(system, body);
            valid = true;
          },
          async reserve() {
            throw Error("Preflight only.");
          },
          async run() {
            calls++;
            throw Error("Preflight attempted a physical dispatch.");
          },
        },
        "pricing-evaluation",
        "study-operator",
        freshContext(id),
        revision,
      );
      assert.equal(calls, 0);
      row[arm] = digest;
      row.withinByteLimit &&= valid;
    }
    rows.push(row);
  }
  return rows;
}

export function samplingPlan(inputAudit) {
  assert.deepEqual(
    inputAudit.map((row) => row.id),
    freshIds,
    "Audit every scheduled request before model access.",
  );
  const matched = inputAudit.every(
    (row) =>
      row.withinByteLimit && row.previous && row.previous === row.candidate,
  );
  return {
    comparisonMode: matched ? "matched" : "independent",
    inputAudit,
    primarySchedule: matched ? primarySchedule : independentSchedule,
    maximumPhysicalCalls: matched ? 68 : 128,
  };
}

async function main() {
  await runCollection({
    name: "workshop-pricing/1",
    directory: "eval/pricing",
    room: "pricing-evaluation",
    inputsSha256:
      "e113a8d1769d5f6e0a3ea2dc15dc0273da5b14a3a8f1ef2655432baf742201a9",
    revisions,
    context: freshContext,
    ...samplingPlan(await comparePrompts()),
    historicalSchedule: [],
    batchSlots: 10,
    budgetMode: "account-high-water/1",
    carryPrior: priorUsage,
    additionalSources: [
      "eval/pricing/collect.mjs",
      "eval/fresh/protocol.mjs",
      "eval/fresh/inputs.json",
      "eval/transfer/score.mjs",
    ],
    checkRevisions(module) {
      assert.equal(module.REGISTRATION_PROMPT_REVISION, revisions.previous);
      assert.equal(module.PROMPT_REVISION, revisions.candidate);
    },
  });
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
