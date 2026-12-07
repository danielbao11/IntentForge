import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { controlled } from "./offline.mjs";
import { grade, labels } from "./grading.mjs";
import { room, freshContext } from "./protocol.mjs";
import { interpret } from "../../server/ai.ts";
import { replayRecorded } from "../recorded-proposal.mjs";
const compareLatest = process.argv[3] === "--v17.2";
assert(
  process.argv.length === 3 || (process.argv.length === 4 && compareLatest),
);
const version = compareLatest
  ? "workshop-interpreter/17.2"
  : "workshop-interpreter/17.1";
const name = process.argv[2];
assert(["controlled", "local"].includes(name), "Supply controlled or local.");
const file = (p) =>
  readFileSync(new URL("./results/" + p, import.meta.url), "utf8");
const baseline = JSON.parse(
  file(name === "local" ? "local-scores.json" : "controlled.json"),
);
const prior = compareLatest
  ? new Map(
      JSON.parse(file("post-study-17.1-" + name + ".json")).cases.map((r) => [
        r.id,
        r.after,
      ]),
    )
  : null;
const receipts =
  name === "local"
    ? new Map(
        file("local-receipts.ndjson")
          .trim()
          .split("\n")
          .filter(Boolean)
          .map(JSON.parse)
          .map((r) => [r.id, r]),
      )
    : null;
const cases = [];
const success = (r) =>
  r.status === "assessed" && r.exact && r.correctSource !== false;
for (const item of baseline.rows) {
  const { id } = item,
    before = compareLatest ? prior.get(id) : item.candidate;
  let after,
    reads = null,
    access = null;
  if (name === "controlled") {
    after = await controlled(id, "candidate", interpret, version);
    reads = after.reservations;
  } else if (receipts.has(id)) {
    const receipt = receipts.get(id);
    const replay = await replayRecorded(
      receipt,
      freshContext(id),
      room,
      version,
    );
    reads = replay.recordedRepliesRead;
    access = replay.reservations;
    if (replay.unmatched)
      after = { status: "unmatched_input_or_unobserved_repair" };
    else if (replay.output == null && receipt.code === "provider_error")
      after = { status: "provider_error" };
    else
      after = {
        status: "assessed",
        origin: reads ? "same-response replay" : "pre-model",
        ...grade(id, replay.output ?? null),
        output: replay.output ?? null,
      };
  } else after = { status: "uncollected" };
  const compact = (r) => ({
    status: r.status,
    origin: r.origin ?? null,
    exact: r.exact ?? null,
    correctSource: r.correctSource ?? null,
    output: r.output ?? null,
  });
  cases.push({
    id,
    family: labels.get(id).family,
    before: compact(before),
    after: compact(after),
    responseReads: reads,
    reservations: access ?? reads,
  });
}
const summary = (arm) => ({
  assessed: cases.filter((x) => x[arm].status === "assessed").length,
  exactAndGrounded: cases.filter((x) => success(x[arm])).length,
  correctCitedPrices: cases.filter(
    (x) => success(x[arm]) && x[arm].correctSource === true,
  ).length,
  incorrectlyProposed: cases
    .filter((x) => x[arm].output?.kind === "proposal" && !success(x[arm]))
    .map((x) => x.id),
  preModel: cases.filter((x) => x[arm].origin === "pre-model").map((x) => x.id),
});
const complete = cases.filter(
  (x) => x.before.status === "assessed" && x.after.status === "assessed",
);
const report = {
  condition: name,
  sourceRevision: compareLatest
    ? "workshop-interpreter/17.1"
    : "workshop-interpreter/17",
  postStudyRevision: version,
  freshCases: 0,
  newProviderCalls: 0,
  scheduled: cases.length,
  paired: complete.length,
  before: summary("before"),
  after: summary("after"),
  gains: complete
    .filter((r) => !success(r.before) && success(r.after))
    .map((r) => r.id),
  losses: complete
    .filter((r) => success(r.before) && !success(r.after))
    .map((r) => r.id),
  changedCitations: complete
    .filter(
      (r) =>
        !isDeepStrictEqual(
          r.before.output?.refs ?? [],
          r.after.output?.refs ?? [],
        ),
    )
    .map((r) => r.id),
  changedOutputs: complete
    .filter((r) => !isDeepStrictEqual(r.before.output, r.after.output))
    .map((r) => r.id),
  cases,
};
console.log(JSON.stringify(report, null, 2));
