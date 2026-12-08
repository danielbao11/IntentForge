// Reuse the audited source-extraction method, then exercise contributor submissions in real rooms.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadAuthority, measureCase } from "./room.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const opt = (name, fallback) =>
  process.argv.includes(name)
    ? process.argv[process.argv.indexOf(name) + 1]
    : fallback;
const repo = resolve(opt("--repo", join(here, "../..")));
const dir = resolve(
  opt("--evidence", join(repo, "eval/interpreter-transfer-840")),
);
const output = resolve(opt("--output", join(here, "results.json")));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const snapshots = {
  shipped: "0f875bbb6fe11d8189fc02d7d8dad0e31529e8f8",
  researched: "59a9437b46e31e74d77953c45724a524f577f057",
};
const checks = {};
function evidence(file, expectedHash) {
  const bytes = readFileSync(join(dir, file));
  checks[file] = sha(bytes);
  if (expectedHash) assert.equal(checks[file], expectedHash, file);
  return JSON.parse(bytes);
}
const score = evidence("score.json");
for (const arm of ["previous", "candidate"]) {
  assert.equal(score.totals[arm].completed, 840);
  assert.equal(score.totals[arm].actionable, 504);
}
assert.ok(score.conditions.allScheduledComplete);
const manifest = evidence(
  "manifest.json",
  "b25745c4838620417c4dc5ce7f87b8b3e0b755110e7950ba1ed1e8df47b806d2",
);
const items = evidence("inputs.json", manifest.hashes["inputs.json"]);
const answers = new Map(
  evidence("expected.json", manifest.hashes["expected.json"]).map((r) => [
    r.id,
    r,
  ]),
);
const grades = new Map(score.caseGrades.map((r) => [r.id, r]));
assert.equal(answers.size, 840);
assert.equal(grades.size, 840);
const ordered = items.toSorted((a, b) => a.id.localeCompare(b.id));
const valid = ordered.filter((r) => answers.get(r.id).kind === "proposal");
const missed = valid.filter((r) => grades.get(r.id).candidate !== "exact");
const prices = valid.filter(
  (r) => answers.get(r.id).op.target === "priceCents",
);
assert.equal(valid.length, 504);
assert.equal(
  missed.length,
  valid.length - score.totals.candidate.actionableExact,
);
assert.equal(
  prices.length,
  manifest.proposalFamilyCounts["direct price"] +
    manifest.proposalFamilyCounts["document price"],
);
function summarize(rows, chooser) {
  const count = (key) => rows.filter((row) => row[key]).length;
  const stat = {
    cases: rows.length,
    typedPending: count("typedPending"),
    wholeSentenceAndVersion: count("wholeSentenceAndVersion"),
    preservedAndReopened: count("acceptedStateAndEarlierRecordsPreserved"),
  };
  if (chooser)
    stat.completeLiteralAndVersion = count("completeLiteralAndVersion");
  return stat;
}
const tmp = mkdtempSync(join(tmpdir(), "workshop-editor-840-"));
try {
  const harness = execFileSync("git", [
    "-C",
    repo,
    "show",
    snapshots.researched + ":eval/price-choice-recovery/authority.mjs",
  ]);
  assert.equal(
    sha(harness),
    "8573c70080dec873d411dcbb16607a0839c9badc3db7037c4d0b56329e4c7609",
  );
  const filename = join(tmp, "extract.mjs");
  writeFileSync(filename, harness);
  const { extractRuntime } = await import(pathToFileURL(filename));
  const result = {
    scope:
      "Correct operation and source supplied by the frozen oracle to a simulated editor. Separate from automatic interpretation.",
    corpusCases: 840,
    valid: valid.length,
    candidateAutomaticExact: score.totals.candidate.actionableExact,
    candidateValidMisses: missed.length,
    allPriceCases: prices.length,
    modelCalls: 0,
    snapshots,
    evidenceSha256: checks,
    extractionHarnessSha256: sha(harness),
    summary: {},
    rows: {},
  };
  for (const [label, commit] of Object.entries(snapshots)) {
    const root = join(tmp, label);
    extractRuntime(repo, commit, root);
    const auth = await loadAuthority(root, label === "researched");
    result.rows[label] = {};
    result.summary[label] = {};
    for (const [workflow, cases] of [
      ["structured", missed],
      ["priceChooser", prices],
    ]) {
      const rows = [];
      for (const item of cases) {
        const db = join(
          tmp,
          label + "-" + workflow + "-" + item.id + ".sqlite",
        );
        rows.push(
          await measureCase(auth, db, item, answers.get(item.id), workflow),
        );
      }
      result.rows[label][workflow] = rows;
      result.summary[label][workflow] = summarize(
        rows,
        workflow === "priceChooser",
      );
      if (workflow === "priceChooser")
        result.summary[label].priceChooserOnAutomaticMisses = summarize(
          rows.filter((row) => grades.get(row.id).candidate !== "exact"),
          true,
        );
    }
  }
  const decision = evidence("release-decision.json");
  assert.equal(typeof decision.eligible, "boolean");
  const bytes = JSON.stringify(result, null, 2) + "\n";
  if (process.argv.includes("--verify"))
    assert.equal(readFileSync(output, "utf8"), bytes);
  else writeFileSync(output, bytes, { flag: "wx" });
  console.log(
    JSON.stringify(
      {
        candidateAutomaticExact: result.candidateAutomaticExact,
        candidateValidMisses: result.candidateValidMisses,
        summary: result.summary,
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
