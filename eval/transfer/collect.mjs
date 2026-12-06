// Transfer collection always accounts for both earlier experiments on this UTC day.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { runCollection } from "../fresh/collect.mjs";
import { unitCost } from "../fresh/ledger.mjs";
import {
  freshContext,
  primarySchedule,
  historicalSchedule,
  revisions,
} from "./protocol.mjs";

const priorReceipts = {
  "eval/results/hosted-language-2026-12-06.ndjson":
    "c89372f17e44d06289c3042044eff9cc805ec1134c367afd4c105a356682523f",
  "eval/results/hosted-language-2026-12-06-extension.ndjson":
    "f16a4a726dd05bbe911349b0227b66b605e7ffa58a81cd4ee7387c2287f64f6b",
  "eval/results/hosted-language-2026-12-06-completion.ndjson":
    "abf95a8ae41e6826a814eeb6ddad4aa14caa53cbcafe1563d1de19332b8b863b",
  "eval/fresh/results/receipts.ndjson":
    "a5aa66020e155096a7947f5c7512057fcf86d496de9cb3dc1cf3ce43058f00ec",
};
export async function priorUsage(check) {
  const day = check.checkedAt.slice(0, 10);
  assert.equal(
    day,
    "2026-12-06",
    "This operator registration is for the verified UTC day only.",
  );
  let physicalCalls = 0;
  let estimatedUnpostedNeurons = 0;
  for (const [name, expected] of Object.entries(priorReceipts)) {
    const contents = await readFile(new URL("../../" + name, import.meta.url));
    assert.equal(
      createHash("sha256").update(contents).digest("hex"),
      expected,
      "Prior receipt set changed.",
    );
    for (const line of contents.toString("utf8").trim().split("\n")) {
      for (const attempt of JSON.parse(line).attempts) {
        assert.equal(new Date(attempt.time).toISOString().slice(0, 10), day);
        physicalCalls++;
        estimatedUnpostedNeurons += unitCost(attempt.usage);
      }
    }
  }
  assert.equal(
    check.priorAppAttempts,
    physicalCalls,
    "Account preflight must include all prior physical attempts.",
  );
  return {
    physicalCalls,
    estimatedUnpostedNeurons,
    receiptHashes: priorReceipts,
  };
}
export const transferStudy = {
  name: "workshop-transfer/1",
  directory: "eval/transfer",
  room: "transfer-evaluation",
  inputsSha256:
    "eed4e0767470e2b0aec45b3e1a8f8dd2ad4150c2f2dc618a2a1def5403b1cc47",
  revisions,
  context: freshContext,
  primarySchedule,
  historicalSchedule,
  maximumPhysicalCalls: 40,
  batchSlots: 12,
  carryPrior: priorUsage,
  additionalSources: [
    "eval/transfer/collect.mjs",
    "eval/transfer/replay.mjs",
    "eval/fresh/inputs.json",
    "eval/fresh/protocol.mjs",
  ],
  checkRevisions(interpreter) {
    assert.equal(interpreter.PROMPT_REVISION, revisions.candidate);
    assert.equal(interpreter.PASSAGE_PROMPT_REVISION, revisions.previous);
    assert.equal(interpreter.FROZEN_PROMPT_REVISION, revisions.historical);
  },
};
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
)
  runCollection(transferStudy).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
