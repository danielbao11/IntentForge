import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { digest } from "../price-transfer-17/protocol.mjs";
import { plan } from "./protocol.mjs";
import { decode, score } from "./score.mjs";

const bytes = (path) => readFileSync(new URL(path, import.meta.url));
const json = (path) => JSON.parse(bytes(path));
for (const [path, expected] of Object.entries(json("./hashes.json"))) {
  assert.equal(
    createHash("sha256").update(bytes(path)).digest("hex"),
    expected,
    path,
  );
}
const run = json("./results/local-run.json");
assert.equal(run.candidateRef, "ac6213e4991325652be204022ce84fb6380e31b4");
assert.equal(run.frozenRef, "16b3ab80b7cf96c71bccb13731e39fb6195dca8b");
assert.deepEqual(
  run.runtime,
  json("../price-transfer-17/results/local-run.json").runtime,
);
const receipts = bytes("./results/local-receipts.ndjson")
  .toString("utf8")
  .trim()
  .split("\n")
  .map(JSON.parse);
const result = await score(receipts, run);
assert.deepEqual(result, json("./results/local-scores.json"));
const control = json("./results/local-control.json");
assert.equal(control.baselineRef, run.baselineRef);
assert.equal(control.planDigest, digest(await plan()));
const readbacks = [];
for (const receipt of receipts) {
  readbacks.push({
    id: receipt.id,
    release: await decode(receipt, "previous"),
  });
}
assert.equal(control.decodedDigest, digest(readbacks));
assert.equal(control.decodedMatches, receipts.length);
assert.equal(control.preflightMatches, run.inputAudit.length);
console.log(
  JSON.stringify(
    {
      families: result.families,
      scheduled: result.scheduled,
      physicalCallsInOriginalStudy: result.physicalCalls,
      providerCallsInReproduction: 0,
    },
    null,
    2,
  ),
);
