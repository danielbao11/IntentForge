// After opening the reserve, it can supply regression evidence only.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { readReceipts } from "../transfer/score.mjs";
import { replayRecorded, score } from "../recorded-proposal.mjs";
import { grade as expansion } from "../price-expansion/score.mjs";
import { grade as grounding } from "../price-grounding/score.mjs";
import { grade as reserve } from "./score.mjs";

const revision = "workshop-interpreter/16.1";
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const archives = read("./results/regression.json").studies;
const reserveStudy = "price-grounding-reserve";
const studies = [
  ...archives.map(({ name, rows }) => ({ name, rows })),
  { name: reserveStudy, rows: read("./results/scores.json").rows },
];
const graders = {
  "price-expansion": expansion,
  "price-grounding": grounding,
  [reserveStudy]: reserve,
};
const comparison = [];
for (const { name, rows } of studies) {
  const { freshContext } = await import("../" + name + "/protocol.mjs");
  const expected = read("../" + name + "/expected.json");
  const receipts = readReceipts(
    new URL("../" + name + "/results/receipts.ndjson", import.meta.url),
  ).filter(
    (r) => !["fresh", "transfer"].includes(name) || r.arm === "candidate",
  );
  const result = {
    study: name,
    count: receipts.length,
    exact: 0,
    incorrectProposals: 0,
    gains: [],
    losses: [],
    changedOutputs: [],
  };
  assert.equal(new Set(receipts.map((r) => r.id)).size, rows.length);
  assert.equal(rows.length, expected.length);
  for (const receipt of receipts) {
    const { id } = receipt;
    const row = rows.find((r) => r.id === id);
    const baseline = row.v16 ?? row.candidate;
    const gold = expected.find((r) => r.id === id);
    const ctx = freshContext(id);
    const { output, unmatched } = await replayRecorded(
      receipt,
      ctx,
      name + "-evaluation",
      revision,
    );
    assert.equal(unmatched, false, id);
    const graded = graders[name]
      ? graders[name](id, output ?? null)
      : score(name, ctx, gold, output);
    const source = graded.source ?? graded.correctSource;
    const exact = graded.exact && source !== false;
    const previouslyExact =
      baseline.exact && (baseline.source ?? baseline.correctSource) !== false;
    if (exact) result.exact++;
    if (output?.kind === "proposal" && !exact) result.incorrectProposals++;
    if (!previouslyExact && exact) result.gains.push(id);
    if (previouslyExact && !exact) result.losses.push(id);
    if (!isDeepStrictEqual(baseline.output ?? null, output ?? null)) {
      result.changedOutputs.push({
        id,
        before: baseline.output ?? null,
        after: output ?? null,
      });
    }
  }
  assert.deepEqual(result.losses, [], name);
  assert.equal(result.incorrectProposals, 0, name);
  comparison.push(result);
}
const group = comparison.at(-1).changedOutputs.find((r) => r.id === "gr028");
assert.equal(group?.before?.kind, "proposal");
assert.equal(group.after.kind, "unsupported");
const runFixture = (path) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL(path, import.meta.url)), "--v16.1"],
      { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
    ),
  );
const adjacent = runFixture("../price-expansion/adjacent.mjs");
const transformations = runFixture("../price-grounding-metamorphic/run.mjs")
  .total.candidate;
assert.equal(adjacent.revisions["16.1"].passed, adjacent.scheduledCases);
assert.equal(transformations.pass, transformations.scheduled);
console.log(
  JSON.stringify(
    {
      revision,
      comparisonTo: "workshop-interpreter/16",
      freshCases: 0,
      liveCalls: 0,
      studies: comparison,
      syntheticControls: {
        adjacent: adjacent.scheduledCases,
        transformations: transformations.pass,
      },
    },
    null,
    2,
  ),
);
