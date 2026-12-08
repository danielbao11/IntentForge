import assert from "node:assert/strict";
import { attemptChoices, summarize, extractRuntime } from "./authority.mjs";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const repo = resolve(here, "../..");
const corpus = join(repo, "eval/interpreter-resolution-480");
const read = (name) => JSON.parse(readFileSync(join(corpus, name), "utf8"));
const previous = "0f875bbb6fe11d8189fc02d7d8dad0e31529e8f8";
const gold = new Map(read("expected.json").map((r) => [r.id, r]));
const grades = new Map(
  read("score.json").caseGrades.map((r) => [r.id, r.candidate]),
);
const compact = new Set(
  read("price-diagnosis.json")
    .rows.filter(
      (r) =>
        r.arm === "candidate" &&
        r.category === "miss, correct compact price, no citation slot",
    )
    .map((r) => r.id),
);
assert.equal(compact.size, 47);
const cases = read("inputs.json").filter(
  (r) => gold.get(r.id)?.op?.target === "priceCents",
);
assert.equal(cases.length, 124);

async function evaluate(root, improved) {
  const rows = await attemptChoices(root, improved, cases, gold, (id) => ({
    automaticGrade: grades.get(id),
    missingNativeCitation: compact.has(id),
  }));
  return {
    all: summarize(rows),
    automaticMisses: summarize(
      rows.filter((r) => r.automaticGrade !== "exact"),
    ),
    missingNativeCitation: summarize(
      rows.filter((r) => r.missingNativeCitation),
    ),
    rows,
  };
}
const tmp = mkdtempSync(join(tmpdir(), "intentforge-price-choice-"));
try {
  extractRuntime(repo, previous, tmp);
  const baseline = await evaluate(tmp, false);
  if (process.argv.includes("--baseline")) {
    console.log(JSON.stringify({ baseline }, null, 2));
  } else {
    const results = {
      previous,
      cases: "Original 480-study oracle, explicit human choice, no model",
      baseline,
      reviewed: await evaluate(repo, true),
    };
    const buf = JSON.stringify(results, null, 2) + "\n";
    if (process.argv.includes("--verify"))
      assert.equal(readFileSync(join(here, "results.json"), "utf8"), buf);
    else process.stdout.write(buf);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
