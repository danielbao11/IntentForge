import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { runCollection } from "../fresh/collect.mjs";
import * as protocol from "./protocol.mjs";
import { priorUsage, requireClearProvider } from "./budget.mjs";

export async function studyConfig() {
  const { inputAudit, schedule } = await protocol.plan();
  return {
    name: "workshop-price-transfer-17/1",
    directory: "eval/price-transfer-17",
    inputsSha256:
      "5d31ad4d078df7916f200c378ebeda6552a25d84dd95b33c9ee2420f256076ae",
    room: protocol.room,
    revisions: protocol.revisions,
    context: protocol.freshContext,
    primarySchedule: schedule,
    historicalSchedule: [],
    comparisonMode: "conditional-matched",
    inputAudit,
    maximumPhysicalCalls: 128,
    batchSlots: 12,
    allowShortBatch: true,
    budgetMode: "account-high-water/1",
    carryPrior: priorUsage,
    additionalSources: [
      "eval/price-transfer-17/budget.mjs",
      "eval/price-transfer-17/grading.mjs",
      "eval/price-transfer-17/prior-anchor.json",
      "eval/price-transfer-17/collect.mjs",
      "eval/matched-pricing/protocol.mjs",
      "eval/matched-pricing/score.mjs",
      "eval/matched-pricing/collection.mjs",
      "eval/fresh/protocol.mjs",
      "eval/fresh/inputs.json",
      "eval/pricing/score.mjs",
      "eval/transfer/score.mjs",
      "eval/price-grounding-reserve/collect.mjs",
      "eval/price-grounding/collect.mjs",
      "docs/evidence/v16-1-hosted.json",
      "docs/evidence/v16-2-hosted.json",
    ],
    checkRevisions(m) {
      assert.equal(m.PROMPT_REVISION, protocol.revisions.candidate);
    },
  };
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  // Exports are offline. Dispatch is fail-closed on the publicly recorded 4006.
  if (!process.argv.includes("--export")) {
    const i = process.argv.indexOf("--preflight");
    assert(
      i >= 0 && process.argv[i + 1],
      "Supply the current private account check.",
    );
    requireClearProvider(
      JSON.parse(await readFile(process.argv[i + 1], "utf8")),
    );
  }
  await runCollection(await studyConfig());
}
