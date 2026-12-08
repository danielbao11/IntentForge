// Reproduce the contributor-assisted replay of the valid misses in a sealed comparison.
// Every simulated choice is supplied by the disclosed operation/source oracle.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const option = (flag, fallback) =>
  process.argv.includes(flag)
    ? process.argv[process.argv.indexOf(flag) + 1]
    : fallback;
const repo = resolve(option("--repo", join(here, "../..")));
const cohort = option("--cohort", "240");
const comparisons = {
  240: {
    requests: 240,
    slots: 720,
    revision: "workshop-interpreter/23.1",
    commit: "0adb2e01afac480f778a78c1ded131b4a25e949d",
  },
  300: {
    requests: 300,
    slots: 900,
    revision: "workshop-interpreter/23.2",
    commit: "eb7927a5d201ac9542033968fb818bac871fc672",
  },
};
assert(
  Object.hasOwn(comparisons, cohort),
  "Choose a published comparison (240 or 300).",
);
const comparison = comparisons[cohort];
const study = join(repo, "eval/source-intent-" + cohort);
const paragraphs = process.argv.includes("--source-paragraphs");
if (paragraphs) assert.equal(cohort, "300");
const output = resolve(
  option(
    "--output",
    join(
      repo,
      "eval/structured-recovery-" + cohort,
      paragraphs ? "after-paragraphs.json" : "results.json",
    ),
  ),
);
const hash = (x) => createHash("sha256").update(x).digest("hex");
const hashes = {};
function read(file) {
  const bytes = readFileSync(join(study, file));
  hashes[file] = hash(bytes);
  return JSON.parse(bytes);
}
const run = read("run.json"),
  score = read("score.json"),
  independent = read("independent-results.json"),
  lock = read("identity.json"),
  manifest = read("manifest.json");
assert.equal(run.planned, comparison.slots);
assert.equal(run.completed, run.planned);
assert.equal(run.unresolved, 0);
assert.equal(run.stopped, null);
assert.equal(independent.completedObservations, comparison.slots);
assert.equal(independent.freshGatePassed, score.freshEligible);
assert.equal(lock.revisions.candidate, comparison.revision);
assert.equal(lock.sourceCommits.candidate, comparison.commit);
const commit = paragraphs
  ? "d4597b784446bcb15604d47d2c34375e3261775a"
  : comparison.commit;
if (paragraphs) {
  const changed = execFileSync(
    "git",
    [
      "-C",
      repo,
      "diff",
      "--name-only",
      comparison.commit,
      commit,
      "--",
      "server",
      "worker",
      "packages",
    ],
    { encoding: "utf8" },
  ).trim();
  assert.equal(changed, "server/commands.ts");
}
assert.equal(lock.manifestSha256, hashes["manifest.json"]);
const inputs = read("inputs.json"),
  expectations = new Map(read("expected.json").map((row) => [row.id, row]));
for (const file of ["inputs.json", "expected.json"]) {
  assert.equal(hashes[file], manifest.hashes[file]);
  assert.equal(hashes[file], lock.frozenHashes[file]);
}
const grades = new Map(score.caseGrades.map((row) => [row.id, row]));
assert.equal(grades.size, comparison.requests);
assert.equal(expectations.size, grades.size);
assert.equal(inputs.length, grades.size);
const actionable = inputs.filter(
  (item) => expectations.get(item.id)?.kind === "proposal",
);
const misses = actionable
  .filter((item) => grades.get(item.id).candidate !== "exact")
  .toSorted((a, b) => a.id.localeCompare(b.id));
assert.equal(actionable.length, score.totals.candidate.valid);
assert.equal(
  misses.length,
  actionable.length - score.totals.candidate.validExact,
);
const tmp = mkdtempSync(join(tmpdir(), "intentforge-room-recovery-"));
function moduleAt(path, digest) {
  const source = execFileSync("git", ["-C", repo, "show", commit + ":" + path]);
  assert.equal(hash(source), digest, path);
  const temporary = join(tmp, digest + ".mjs");
  writeFileSync(temporary, source);
  return import(pathToFileURL(temporary).href);
}
try {
  const { extractRuntime } = await moduleAt(
    "eval/price-choice-recovery/authority.mjs",
    "8573c70080dec873d411dcbb16607a0839c9badc3db7037c4d0b56329e4c7609",
  );
  const { loadAuthority, measureCase } = await moduleAt(
    "eval/structured-recovery-840/room.mjs",
    "dbdcd680e579f3ea1ca0c33fceead8c614674e0683d14a6de0ea901b004e8234",
  );
  const runtime = join(tmp, "runtime");
  extractRuntime(repo, commit, runtime);
  const app = await loadAuthority(runtime, true);
  const results = [];
  for (const [i, item] of misses.entries()) {
    const goal = expectations.get(item.id);
    try {
      const row = await measureCase(
        app,
        join(tmp, "room-" + i + ".sqlite"),
        item,
        goal,
        "structured",
      );
      results.push({ ...row, automaticGrade: grades.get(item.id).candidate });
    } catch (error) {
      results.push({
        id: item.id,
        family: goal.family,
        automaticGrade: grades.get(item.id).candidate,
        typedPending: false,
        wholeSentenceAndVersion: false,
        acceptedStateAndEarlierRecordsPreserved: false,
        reason: String(error.message).replace(tmp, "<temporary directory>"),
        status: null,
      });
    }
  }
  function counts(rows) {
    const count = (prop) => rows.filter((r) => r[prop] === true).length;
    return {
      attempted: rows.length,
      typedPending: count("typedPending"),
      wholeSourceSentenceAndVersion: count("wholeSentenceAndVersion"),
      unchangedAfterReopen: count("acceptedStateAndEarlierRecordsPreserved"),
    };
  }
  const families = {};
  for (const family of new Set(results.map((r) => r.family)))
    families[family] = counts(results.filter((r) => r.family === family));
  const record = {
    mode: "Contributor-assisted simulation. The independent case oracle supplies the operation and selects the allowed source; the editor submits the full source sentence containing an oracle evidence term. No automatic interpretation or human study.",
    runtimeCommit: commit,
    revision: lock.revisions.candidate,
    modelCalls: 0,
    hostedCalls: 0,
    cases: inputs.length,
    valid: actionable.length,
    automaticValidExact: score.totals.candidate.validExact,
    validMisses: misses.length,
    evidenceSha256: hashes,
    summary: counts(results),
    byFamily: families,
    rows: results,
  };
  const bytes = JSON.stringify(record, null, 2) + "\n";
  if (process.argv.includes("--verify"))
    assert.equal(readFileSync(output, "utf8"), bytes);
  else writeFileSync(output, bytes, { flag: "wx" });
  console.log(
    JSON.stringify(
      {
        valid: record.valid,
        automaticValidExact: record.automaticValidExact,
        summary: record.summary,
        byFamily: families,
        failures: results
          .filter(
            (r) =>
              !r.typedPending ||
              !r.wholeSentenceAndVersion ||
              !r.acceptedStateAndEarlierRecordsPreserved,
          )
          .map((r) => ({ id: r.id, reason: r.reason })),
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
