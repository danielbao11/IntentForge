// Replay development cases only. The separately frozen reserve never enters this script.
import assert from "node:assert/strict";
import fs from "node:fs";
import { readReceipts } from "../transfer/score.mjs";
import { replayRecorded, score } from "../recorded-proposal.mjs";
import { grade as expansionGrade } from "../price-expansion/score.mjs";
import { grade as groundingGrade } from "../price-grounding/score.mjs";

const read = (path) =>
  JSON.parse(fs.readFileSync(new URL("../" + path, import.meta.url)));
const older = read("price-grounding/results/regression.json");
const primary = read("price-grounding/results/scores.json");
const controlOnly = process.argv.includes("--control-only");
const studies = [];
for (const name of [...older.studies.map((s) => s.name), "price-grounding"]) {
  const primaryStudy = name === "price-grounding";
  const { freshContext } = await import("../" + name + "/protocol.mjs");
  const expected = read(name + "/expected.json");
  const receipts = readReceipts(
    new URL("../" + name + "/results/receipts.ndjson", import.meta.url),
  ).filter(
    (r) => !["fresh", "transfer"].includes(name) || r.arm === "candidate",
  );
  const references = primaryStudy
    ? primary.rows
    : older.studies.find((s) => s.name === name).rows;
  assert.equal(receipts.length, expected.length);
  assert.equal(new Set(receipts.map((r) => r.id)).size, receipts.length);
  const rows = [];
  for (const receipt of receipts) {
    const { id } = receipt,
      ctx = freshContext(id),
      gold = expected.find((r) => r.id === id);
    const row = { id, expected: gold.kind };
    for (const revision of controlOnly ? [15] : [15, 16]) {
      const { output, unmatched } = await replayRecorded(
        receipt,
        ctx,
        name + "-evaluation",
        "workshop-interpreter/" + revision,
      );
      const assessed = primaryStudy
        ? groundingGrade(id, output ?? null)
        : name === "price-expansion"
          ? expansionGrade(id, output ?? null)
          : score(name, ctx, gold, output);
      const record = {
        kind: output?.kind ?? null,
        exact: assessed.exact,
        source: assessed.source ?? assessed.correctSource ?? null,
        unmatched,
        output: output ?? null,
      };
      if (revision === 15) {
        const prior = references.find((r) => r.id === id);
        const ref = primaryStudy ? prior.candidate : prior.v15;
        assert.equal(unmatched, false, id);
        assert.deepEqual(record.output, ref.output ?? null, id);
        assert.equal(record.exact, ref.exact, id);
        assert.equal(
          record.source,
          ref.source ?? ref.correctSource ?? null,
          id,
        );
      }
      row["v" + revision] = record;
    }
    rows.push(row);
  }
  const summary = (arm) => ({
    exact: rows.filter((r) => r[arm].exact).length,
    incorrectProposals: rows.filter(
      (r) =>
        r[arm].kind === "proposal" &&
        (!r[arm].exact || r[arm].source === false),
    ).length,
    unmatched: rows.filter((r) => r[arm].unmatched).length,
  });
  studies.push({
    name,
    count: rows.length,
    v15: summary("v15"),
    ...(!controlOnly && {
      v16: summary("v16"),
      gains: rows.filter((r) => !r.v15.exact && r.v16.exact).map((r) => r.id),
      losses: rows.filter((r) => r.v15.exact && !r.v16.exact).map((r) => r.id),
      sourceLosses: rows
        .filter(
          (r) => r.v15.exact && r.v15.source && !(r.v16.exact && r.v16.source),
        )
        .map((r) => r.id),
    }),
    rows,
  });
}
assert.equal(
  studies.reduce((n, s) => n + s.count, 0),
  428,
);
console.log(JSON.stringify({ liveCalls: 0, count: 428, studies }, null, 2));
