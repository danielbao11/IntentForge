import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { scoreNative } from "../price-transfer-17/score.mjs";
import { matchedScorer } from "../matched-pricing/score.mjs";
import * as protocol from "./protocol.mjs";
import expected from "./expected.json" with { type: "json" };
const labels = new Map(expected.map((r) => [r.id, r]));
export const { decode } = matchedScorer(protocol, expected);
export async function score(receipts, run) {
  assert.equal(run.baselineRef, "4983104607e392649ee4c585e47e789132b0a498");
  assert.equal(run.allowance.maximumCallsPerCase, 2);
  const config = {
    protocol,
    labels,
    decode,
    localStudy: "workshop-price-transport-17-2-local/1",
    limit: 72,
  };
  return scoreNative(receipts, run, config);
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  assert.equal(process.argv.length, 4);
  const raw = readFileSync(process.argv[2], "utf8").trim();
  console.log(
    JSON.stringify(
      await score(
        raw ? raw.split("\n").map(JSON.parse) : [],
        JSON.parse(readFileSync(process.argv[3], "utf8")),
      ),
      null,
      2,
    ),
  );
}
