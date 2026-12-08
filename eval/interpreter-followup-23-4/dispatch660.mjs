import { writeFileSync as saveDispatches } from "node:fs";
// Regression only. These cases and the original model replies were public before this study.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const [priorDir, candidateDir, evidenceDir, oldRevision, newRevision] =
  process.argv.slice(2);
const root = resolve(evidenceDir);
const sha = (
  await import(pathToFileURL(resolve(root, "eval/transfer/score.mjs")))
).sha;
const arms = await Promise.all(
  [
    [priorDir, oldRevision],
    [candidateDir, newRevision],
  ].map(async ([dir, revision]) => {
    const { interpret } = await import(
      pathToFileURL(resolve(dir, "server/ai.ts"))
    );
    const binding = await import(
      pathToFileURL(resolve(dir, "worker/model-input.ts"))
    );
    async function replayRecorded(receipt, ctx, room) {
      let index = 0,
        pending = false,
        unmatched = false;
      const provider = {
        model: receipt.model,
        supportsReadbacks: true,
        checkInput: binding.checkBindingInput,
        async reserve() {
          assert(!pending);
          pending = true;
        },
        async run(system, user) {
          assert(pending);
          pending = false;
          const row = receipt.physical[index++];
          if (
            !row ||
            row.physicalIndex !== index ||
            sha(binding.bindingInput(system, user)) !== row.inputSha256
          ) {
            unmatched = true;
            throw Error("No matched historical body");
          }
          assert.equal(typeof row.rawText, "string");
          return { text: row.rawText, usage: row.usage };
        },
      };
      const result = await interpret(
        provider,
        room,
        "study-operator",
        ctx,
        revision,
      );
      assert(!pending);
      return {
        output: unmatched ? null : result.output,
        unmatched,
        recordedRepliesRead: index,
      };
    }
    return { revision, replayRecorded };
  }),
);
const load = (path) => import(pathToFileURL(resolve(root, path)));
const { score } = await load("eval/recorded-proposal.mjs");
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
const dispatches = [];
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
    actionable: 0,
    validExact: [0, 0],
    observedRepliesRead: [0, 0],
    zeroAttemptOutcomes: [0, 0],
    gains: [],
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
    for (const { revision, replayRecorded } of arms) {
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
        calls: replay.recordedRepliesRead,
      });
    }
    dispatches.push({study:name, id, counts:result.map(v=>v?.calls ?? null)});
    if (result.some((v) => v == null)) {
      tally.unmatched.push(id);
      continue;
    }
    tally.assessed++;
    const actionable = labels.get(id).kind === "proposal";
    tally.actionable += Number(actionable);
    for (const [i, r] of result.entries()) {
      tally.validExact[i] += Number(r.exact && actionable);
      tally.observedRepliesRead[i] += r.calls;
      tally.zeroAttemptOutcomes[i] += Number(r.calls === 0);
      tally.exact[i] += Number(r.exact);
      tally.wrong[i] += Number(r.out?.kind === "proposal" && !r.exact);
    }
    const [prev, next] = result;
    if (!prev.exact && next.exact) tally.gains.push(id);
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
saveDispatches(process.argv[7],JSON.stringify(dispatches));
console.log(JSON.stringify(report, null, 2));
