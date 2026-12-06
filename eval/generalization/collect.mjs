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
  primarySchedule,
  independentSchedule,
  revisions,
} from "./protocol.mjs";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const load = (name) => readFile(new URL(name, import.meta.url));
const priorRunDigest =
  "feb2e81a736aa4d2813bdc9d87939de0cdbd44e7dbe1006c3152fe31dcd3e20f";
const transferReceiptDigest =
  "e80bac0a702bc0e8bfcd8f5dad90b7dfd49c73dfaaa6f9129f7d980c41f41851";

export async function priorUsage(check) {
  const day = check.checkedAt.slice(0, 10);
  const previousRun = await load("../transfer/results/run.json");
  assert.equal(sha(previousRun), priorRunDigest);
  const previous = JSON.parse(previousRun);
  const receiptHashes = {
    ...previous.priorUsage.receiptHashes,
    "eval/transfer/results/receipts.ndjson": transferReceiptDigest,
  };
  // Anchor the high-water estimate at the dashboard check immediately before
  // the previous study. The first four receipt sets preceded that snapshot.
  const anchor = previous.budget.checkpoints[0];
  const sameDay = anchor.day === day;
  assert(
    day >= anchor.day,
    "The last published account observation is from a later day.",
  );
  const anchorTime = sameDay
    ? Date.parse(anchor.checkedAt)
    : Date.parse(day + "T00:00:00Z");
  let physicalCalls = 0,
    dailyEstimatedNeurons = 0,
    tailEstimatedNeurons = 0;
  for (const [name, digest] of Object.entries(receiptHashes)) {
    const raw = await load("../../" + name);
    assert.equal(sha(raw), digest, "Previous receipt bytes changed.");
    for (const line of raw.toString().trim().split("\n")) {
      for (const attempt of JSON.parse(line).attempts) {
        if (new Date(attempt.time).toISOString().slice(0, 10) !== day) continue;
        physicalCalls++;
        const cost = unitCost(attempt.usage);
        dailyEstimatedNeurons += cost;
        if (attempt.time >= anchorTime) tailEstimatedNeurons += cost;
      }
    }
  }
  assert.equal(
    check.priorAppAttempts,
    physicalCalls,
    "Include every recorded same-day prior attempt.",
  );
  const anchorUpper = sameDay ? anchor.meterUpperBound : 0;
  return {
    physicalCalls,
    dailyEstimatedNeurons,
    anchorUpper,
    anchorTime: new Date(anchorTime).toISOString(),
    tailEstimatedNeurons,
    accountUsageProjection: Math.max(
      dailyEstimatedNeurons,
      anchorUpper + tailEstimatedNeurons,
    ),
    receiptHashes,
  };
}

export async function comparePrompts(ids = freshIds, run = interpret) {
  const rows = [];
  for (const id of ids) {
    const row = { id, withinByteLimit: true };
    for (const arm of ["previous", "candidate"]) {
      let digest = null;
      let admissible = false;
      let invoked = false;
      await run(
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
            throw Error("No provider during preflight.");
          },
        },
        "generalization-evaluation",
        "study-operator",
        freshContext(id),
        revisions[arm],
      );
      assert(!invoked);
      row[arm] = digest;
      row.withinByteLimit &&= admissible;
    }
    rows.push(row);
  }
  return rows;
}

export function samplingPlan(inputAudit) {
  const matched = inputAudit.every(
    (r) => r.withinByteLimit && r.previous && r.previous === r.candidate,
  );
  return {
    comparisonMode: matched ? "matched" : "independent",
    inputAudit,
    primarySchedule: matched ? primarySchedule : independentSchedule,
    maximumPhysicalCalls: matched ? 48 : 88,
  };
}

async function main() {
  const plan = samplingPlan(await comparePrompts());
  await runCollection({
    name: "workshop-generalization/1",
    directory: "eval/generalization",
    room: "generalization-evaluation",
    inputsSha256:
      "f3bca05be9a3b3d051ee4ebb32f8c2062d08b7cd1932819500af9400a6b2c44a",
    revisions,
    context: freshContext,
    ...plan,
    historicalSchedule: [],
    batchSlots: 10,
    budgetMode: "account-high-water/1",
    carryPrior: priorUsage,
    additionalSources: [
      "eval/generalization/collect.mjs",
      "eval/fresh/inputs.json",
      "eval/fresh/protocol.mjs",
    ],
    checkRevisions(module) {
      assert.equal(module.PROMPT_REVISION, revisions.candidate);
      assert.equal(module.GROUNDED_PROMPT_REVISION, revisions.previous);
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
