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

const args = process.argv.slice(2);
assert(
  args.length === 0 ||
    (args.length === 1 && ["--v16.2", "--v17"].includes(args[0])),
  "Usage: release-replay.mjs [--v16.2|--v17]",
);
const v17 = args[0] === "--v17";
const preModel = v17 || args[0] === "--v16.2";
const version = v17 ? "17" : preModel ? "16.2" : "16.1";
const revision = "workshop-interpreter/" + version;
const controlRevision = v17
  ? "workshop-interpreter/16.2"
  : preModel
    ? "workshop-interpreter/16.1"
    : "workshop-interpreter/16";
const preModelOutcomes = [];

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
    let baseline = row.v16 ?? row.candidate;
    const gold = expected.find((r) => r.id === id);
    const ctx = freshContext(id);
    const grade = (out) =>
      graders[name]
        ? graders[name](id, out ?? null)
        : score(name, ctx, gold, out);
    let control;
    if (preModel) {
      control = await replayRecorded(
        receipt,
        ctx,
        name + "-evaluation",
        controlRevision,
      );
      assert.equal(control.unmatched, false, id);
      const scored = grade(control.output);
      baseline = {
        output: control.output,
        exact: scored.exact,
        source: scored.source ?? scored.correctSource,
      };
    }
    const { output, unmatched, reservations, recordedRepliesRead, code } =
      await replayRecorded(receipt, ctx, name + "-evaluation", revision);
    assert.equal(unmatched, false, id);
    if (v17 && code !== "unsupported_scope")
      assert.equal(
        recordedRepliesRead,
        control.recordedRepliesRead,
        id + " unexpectedly changed the number of attempts",
      );
    const graded = grade(output);
    if (preModel && recordedRepliesRead === 0) {
      assert.equal(reservations, 0, id);
      assert.equal(code, "unsupported_scope", id);
      assert.equal(output?.kind, "unsupported", id);
      preModelOutcomes.push({
        study: name,
        id,
        observed: output.kind,
        code,
        previousReservations: control.reservations,
        previousRecordedResponsesRead: control.recordedRepliesRead,
        candidateReservations: reservations,
        candidateRecordedResponsesRead: recordedRepliesRead,
      });
    }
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
if (preModel) {
  const group = preModelOutcomes.find(
    (r) => r.study === reserveStudy && r.id === "gr028",
  );
  assert(
    group &&
      (v17
        ? group.previousReservations === 0 &&
          group.previousRecordedResponsesRead === 0
        : group.previousReservations > 0 &&
          group.previousRecordedResponsesRead > 0),
    "The shared-ticket case must bypass the provider reservation and reply.",
  );
} else {
  const group = comparison.at(-1).changedOutputs.find((r) => r.id === "gr028");
  assert.equal(group?.before?.kind, "proposal");
  assert.equal(group.after.kind, "unsupported");
}
const runFixture = (path) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL(path, import.meta.url)), "--v" + version],
      { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
    ),
  );
const adjacent = runFixture("../price-expansion/adjacent.mjs");
const transformations = runFixture("../price-grounding-metamorphic/run.mjs")
  .total.candidate;
assert.equal(adjacent.revisions[version].passed, adjacent.scheduledCases);
assert.equal(transformations.pass, transformations.scheduled);
console.log(
  JSON.stringify(
    {
      revision,
      comparisonTo: controlRevision,
      freshCases: 0,
      liveCalls: 0,
      studies: comparison,
      ...(preModel ? { preModelOutcomes } : {}),
      syntheticControls: {
        adjacent: adjacent.scheduledCases,
        transformations: transformations.pass,
        ...(preModel
          ? {
              adjacentWithoutModel: adjacent.revisions[version].rows
                .filter(
                  (r) =>
                    r.simulatedReservations === 0 && r.simulatedReplies === 0,
                )
                .map((r) => r.id),
            }
          : {}),
      },
    },
    null,
    2,
  ),
);
