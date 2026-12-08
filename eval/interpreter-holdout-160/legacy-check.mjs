// Regression only. These cases and the original model replies were public before this study.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const root = resolve(process.argv[2] || ".");
const load = (path) => import(pathToFileURL(resolve(root, path)));
const { replayRecorded, score } = await load("eval/recorded-proposal.mjs");
const { PROMPT_REVISION } = await load("server/ai.ts");
const read = (path) =>
  JSON.parse(readFileSync(resolve(root, "eval", path), "utf8"));
const ndjson = (path) =>
  readFileSync(resolve(root, "eval", path), "utf8")
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));
const historical = read(
  "price-grounding-reserve/results/regression.json",
).studies.map((s) => s.name);
const selected = [
  ...historical,
  "price-grounding-reserve",
  "price-transfer-17",
  "price-transport-17-2",
];
const report = {};
for (const name of selected) {
  const nativeLocal = ["price-transfer-17", "price-transport-17-2"].includes(
    name,
  );
  const file = nativeLocal ? "local-receipts.ndjson" : "receipts.ndjson";
  const receipts = ndjson(`${name}/results/${file}`).filter(
    (r) => !["fresh", "transfer"].includes(name) || r.arm === "candidate",
  );
  const labels = new Map(read(`${name}/expected.json`).map((r) => [r.id, r]));
  const { freshContext, room } = await load(`eval/${name}/protocol.mjs`);
  const matched = [
    "price-expansion",
    "price-grounding",
    "price-grounding-reserve",
    "price-transfer-17",
    "price-transport-17-2",
  ].includes(name);
  const matchedGrade = !matched
    ? undefined
    : name === "price-transfer-17"
      ? (await load("eval/price-transfer-17/grading.mjs")).grade
      : name === "price-transport-17-2"
        ? (await load("eval/matched-pricing/score.mjs")).matchedScorer(
            await load(`eval/${name}/protocol.mjs`),
            [...labels.values()],
          ).grade
        : (await load(`eval/${name}/score.mjs`)).grade;
  const tally = {
    scheduled: receipts.length,
    assessed: 0,
    exact: [0, 0],
    wrong: [0, 0],
    losses: [],
    newWrong: [],
    unmatched: [],
  };
  for (const receipt of receipts) {
    const { id } = receipt;
    const ctx = freshContext(id);
    const result = [];
    for (const revision of ["workshop-interpreter/17.2.1", PROMPT_REVISION]) {
      const replay = await replayRecorded(receipt, ctx, room, revision);
      if (replay.unmatched) {
        result.push(null);
        continue;
      }
      const out = replay.output;
      const grade = matchedGrade
        ? matchedGrade(id, out ?? null)
        : score(name, ctx, labels.get(id), out);
      result.push({
        exact: Boolean(
          grade.exact && (grade.source ?? grade.correctSource) !== false,
        ),
        out,
      });
    }
    if (result.some((v) => v == null)) {
      tally.unmatched.push(id);
      continue;
    }
    tally.assessed++;
    for (const [i, r] of result.entries()) {
      tally.exact[i] += Number(r.exact);
      tally.wrong[i] += Number(r.out?.kind === "proposal" && !r.exact);
    }
    const [prev, next] = result;
    if (prev.exact && !next.exact) tally.losses.push(id);
    if (
      next.out?.kind === "proposal" &&
      !next.exact &&
      (prev.exact ||
        !isDeepStrictEqual(
          [prev.out?.ops, prev.out?.refs],
          [next.out.ops, next.out.refs],
        ))
    )
      tally.newWrong.push(id);
  }
  assert.equal(new Set(receipts.map((r) => r.id)).size, receipts.length);
  report[name] = tally;
}
console.log(JSON.stringify(report, null, 2));
if (
  Object.values(report).some(
    (s) => s.losses.length || s.newWrong.length || s.unmatched.length,
  )
)
  process.exitCode = 1;
