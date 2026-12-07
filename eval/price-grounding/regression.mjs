import assert from "node:assert/strict";
import fs from "node:fs";
import { readReceipts } from "../transfer/score.mjs";
import { replayRecorded, score } from "../recorded-proposal.mjs";
import { grade as gradeExpansion } from "../price-expansion/score.mjs";

const url = (path) => new URL("../" + path, import.meta.url);
const read = (path) => JSON.parse(fs.readFileSync(url(path), "utf8"));
const archived = read("price-expansion/results/regression.json").studies;
const priorExpansion = read("price-expansion/results/scores.json").rows;
const studies = [];
for (const name of [...archived.map((s) => s.name), "price-expansion"]) {
  const { freshContext } = await import(url(name + "/protocol.mjs"));
  const expectations = read(name + "/expected.json");
  const trials = readReceipts(url(name + "/results/receipts.ndjson")).filter(
    (r) => !["fresh", "transfer"].includes(name) || r.arm === "candidate",
  );
  assert.equal(trials.length, expectations.length);
  assert.equal(new Set(trials.map((r) => r.id)).size, expectations.length);
  const rows = [];
  for (const receipt of trials) {
    const { id } = receipt,
      ctx = freshContext(id),
      gold = expectations.find((t) => t.id === id);
    const row = { id, expected: gold.kind };
    for (const version of [14, 15]) {
      const { output, unmatched } = await replayRecorded(
        receipt,
        ctx,
        name + "-evaluation",
        "workshop-interpreter/" + version,
      );
      const assessed =
        name === "price-expansion"
          ? gradeExpansion(id, output)
          : score(name, ctx, gold, output);
      const observed = output?.kind ?? null;
      const arm = {
        kind: observed,
        exact: assessed.exact,
        source: assessed.source ?? assessed.correctSource ?? null,
        unmatched,
        output,
      };
      if (version === 14) {
        const prior =
          name === "price-expansion"
            ? priorExpansion.find((r) => r.id === id).candidate
            : archived
                .find((s) => s.name === name)
                .rows.find((r) => r.id === id).v14;
        assert.equal(assessed.exact, prior.exact, id);
        assert.equal(
          arm.source,
          prior.source ?? prior.correctSource ?? null,
          id,
        );
        if (Object.hasOwn(prior, "output"))
          assert.deepEqual(output, prior.output, id);
      }
      row["v" + version] = arm;
    }
    rows.push(row);
  }
  function summary(arm) {
    return {
      exact: rows.filter((r) => r[arm].exact).length,
      wrongProposals: rows.filter(
        (r) => r[arm].kind === "proposal" && !r[arm].exact,
      ).length,
      unmatched: rows.filter((r) => r[arm].unmatched).length,
    };
  }
  studies.push({
    name,
    count: rows.length,
    v14: summary("v14"),
    v15: summary("v15"),
    gains: rows.filter((r) => !r.v14.exact && r.v15.exact).map((r) => r.id),
    losses: rows.filter((r) => r.v14.exact && !r.v15.exact).map((r) => r.id),
    sourceLosses: rows
      .filter(
        (r) => r.v14.source && r.v14.exact && !(r.v15.source && r.v15.exact),
      )
      .map((r) => r.id),
    rows,
  });
}
assert.equal(
  studies.reduce((n, s) => n + s.count, 0),
  308,
);
console.log(JSON.stringify({ liveCalls: 0, count: 308, studies }, null, 2));
