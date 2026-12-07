// This descriptive diagnostic is separate from the preregistered task score.
// A model can quote the correct amount and still request a second, incorrect edit.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readReceipts } from "../transfer/score.mjs";

const [study] = process.argv.slice(2);
assert(
  [
    "pricing",
    "price-confirmation",
    "price-expansion",
    "price-grounding",
    "price-grounding-reserve",
  ].includes(study),
  "Supply a recorded pricing study directory.",
);
const dir = new URL("../" + study + "/", import.meta.url);
const load = (path) => JSON.parse(readFileSync(new URL(path, dir), "utf8"));
const gold = new Map(load("expected.json").map((c) => [c.id, c]));
const scores = load("results/scores.json");
assert.equal(
  scores.comparisonMode,
  "matched",
  "This paired diagnostic requires the same real response.",
);
const rows = [];
const receipts = readReceipts(new URL("results/receipts.ndjson", dir));
for (const receipt of receipts) {
  const answer = gold.get(receipt.id);
  if (answer.kind !== "proposal") continue;
  const scored = scores.rows.find((row) => row.id === receipt.id);
  let raw;
  try {
    raw = JSON.parse(receipt.physical[0]?.rawText);
  } catch {
    /* An invalid first reply cannot earn this diagnostic. */
  }
  const edits = Array.isArray(raw?.edits) ? raw.edits : [];
  const copiedPrice = edits.some(
    (op) =>
      Array.isArray(op) &&
      op[0] === "price" &&
      typeof op[1] === "string" &&
      answer.evidence.terms.includes(op[1]),
  );
  rows.push({
    id: receipt.id,
    family: answer.family,
    copiedPrice,
    onlyEdit: copiedPrice && edits.length === 1,
    previous: scored.previous.exact,
    candidate: scored.candidate.exact,
  });
}
console.log(
  JSON.stringify(
    {
      scope:
        "First raw response contains the expected complete dollar string as a price edit",
      actionable: rows.length,
      correctRawPrice: rows.filter((r) => r.copiedPrice).length,
      asOnlyEdit: rows.filter((r) => r.onlyEdit).length,
      withheldByPrevious: rows.filter((r) => r.copiedPrice && !r.previous)
        .length,
      withheldByCandidate: rows.filter((r) => r.copiedPrice && !r.candidate)
        .length,
      rows,
    },
    null,
    2,
  ),
);
