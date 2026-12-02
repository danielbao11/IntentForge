import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { check, checkerVersion } from "../packages/semantic-engine/index.ts";
import { oracle } from "./oracle.mjs";
import { generated, hash, makeHarness } from "./runner.mjs";
import { productionSchedules } from "./room-schedules.mjs";
import { protocolChecks } from "./interpretation-checks.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const load = (file) =>
  JSON.parse(fs.readFileSync(path.join(root, "cases", file), "utf8"));
const manifest = load("consistency.json"),
  schedules = load("schedules.json"),
  language = load("interpretation.json");
const files = {};
for (const line of fs
  .readFileSync(path.join(root, "cases/SHA256SUMS"), "utf8")
  .trim()
  .split("\n")) {
  const [sha, name] = line.split("  ");
  files[name] = createHash("sha256")
    .update(fs.readFileSync(path.join(root, "cases", name)))
    .digest("hex");
  assert.equal(files[name], sha, `Frozen input changed: ${name}`);
}
for (const row of manifest.cases)
  assert.deepEqual(
    oracle(row.input),
    { outcome: row.expected.outcome, balanceCents: row.expected.balanceCents },
    row.id,
  );
const flagship = manifest.cases.find((c) => c.id === "flagship").input;
const scheduleCases = schedules.seeds
  .flatMap((seed) => generated(seed, schedules.perSeed, flagship))
  .map((c) => ({ ...c, expected: oracle(c.input) }));
function measure(cases, mode) {
  const h = makeHarness(mode),
    failures = [];
  let elapsed = 0;
  const result = {
    attempted: cases.length,
    completed: 0,
    validCases: 0,
    unsafeCases: 0,
    validCompletions: 0,
    unsafeAccepts: 0,
    falseBlocks: 0,
    committedEvents: 0,
    runtimeMs: 0,
  };
  try {
    for (const c of cases) {
      const valid = c.expected.outcome === "accept";
      result[valid ? "validCases" : "unsafeCases"]++;
      const start = performance.now();
      const response = h.execute(c.input);
      elapsed += performance.now() - start;
      result.completed++;
      if (response.outcome === "accept")
        result[valid ? "validCompletions" : "unsafeAccepts"]++;
      if (valid && response.outcome !== "accept") result.falseBlocks++;
      if (response.outcome !== c.expected.outcome)
        failures.push({
          id: c.id,
          expected: c.expected.outcome,
          observed: response.outcome,
        });
      if (mode === "full" && c.expected.balanceCents !== null) {
        const checked = check(c.input);
        assert.equal(
          checked.witness.balanceCents,
          c.expected.balanceCents,
          c.id,
        );
        if (c.expected.individual)
          assert.deepEqual(
            checked.individual.map((i) => i.balanceCents),
            c.expected.individual,
            c.id,
          );
      }
    }
    result.committedEvents = h.count();
  } finally {
    h.close();
  }
  result.runtimeMs = Number(elapsed.toFixed(2));
  return { ...result, failures };
}
const hand = {},
  generatedResults = {};
for (const mode of ["structural", "full"]) {
  hand[mode] = measure(manifest.cases, mode);
  generatedResults[mode] = measure(scheduleCases, mode);
}
// Only approval identity changes between arms. A final domain recheck is
// separately reported to avoid implying every stale approval violates budget.
const price = manifest.cases.find((c) => c.id === "price-replacement").input;
const preview = check(price),
  ticket = hash(preview.candidate),
  proof = hash(preview.evidence);
const approval = [];
for (let n = 1; n <= schedules.approvalDataTransitions; n++) {
  const moved = structuredClone(price);
  moved.data = {
    dataVersion: n,
    paidConfirmed: n,
    freeConfirmed: 0,
    paidQuotedCents: n * 2500,
  };
  const now = check(moved);
  approval.push({
    oldQuotes: n,
    balanceCents: now.witness.balanceCents,
    candidateOnlyApprovalHonored: hash(now.candidate) === ticket,
    exactApprovalHonored:
      hash(now.candidate) === ticket && hash(now.evidence) === proof,
    passesFreshBusinessChecks: now.ok,
  });
}
const roomSchedules = await productionSchedules(schedules.seeds);
const interpretationChecks = await protocolChecks();
const sourceHash = createHash("sha256"),
  repository = path.join(root, ".."),
  sourceFiles = {};
const codePaths = [
  "packages/semantic-engine",
  "eval",
  "server",
  ".github/workflows",
]
  .flatMap((dir) =>
    fs
      .readdirSync(path.join(repository, dir))
      .filter((file) => /\.(mjs|ts|css|yaml|yml)$/.test(file))
      .map((file) => dir + "/" + file),
  )
  .concat(["package.json", "package-lock.json", "tsconfig.json"])
  .sort();
for (const relative of codePaths) {
  const content = fs.readFileSync(path.join(repository, relative));
  const sha = createHash("sha256").update(content).digest("hex");
  sourceFiles[relative] = sha;
  sourceHash.update(relative + "\0" + sha + "\n");
}
const failures = new Map(
  generatedResults.structural.failures.map((row) => [row.id, row.observed]),
);
const generatedIndex = scheduleCases.map((row) => {
  const [, seed, step] = row.id.split("-");
  return {
    id: row.id,
    seed: Number(seed),
    step: Number(step),
    expected: row.expected.outcome,
    baseline: failures.get(row.id) ?? row.expected.outcome,
    full:
      generatedResults.full.failures.find((f) => f.id === row.id)?.observed ??
      row.expected.outcome,
  };
});
let gitRevision = null,
  measuredSourcesClean = null;
try {
  const git = (args) =>
    execFileSync("git", args, {
      cwd: repository,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  gitRevision = git(["rev-parse", "HEAD"]);
  measuredSourcesClean = !git(["status", "--porcelain", "--", ...codePaths]);
} catch {
  /* Source digests are sufficient for an unpacked archive. */
}
const report = {
  gitRevision,
  measuredSourcesClean,
  name: manifest.name,
  synthetic: true,
  checkerVersion,
  sourceDigest: sourceHash.digest("hex"),
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  cpu: os.cpus()[0]?.model,
  manifestHashes: files,
  seeds: schedules.seeds,
  sourceFiles,
  hand,
  generated: generatedResults,
  generatedIndex,
  approval,
  roomSchedules,
  interpretationChecks,
  language: {
    development: language.development.length,
    holdout: language.holdout.length,
    arms: 2,
    attempted: 0,
    completed: 0,
    reason: "Offline evaluation requests no provider inference.",
  },
};
const outIndex = process.argv.indexOf("--output");
if (outIndex !== -1)
  fs.writeFileSync(
    process.argv[outIndex + 1],
    JSON.stringify(report, null, 2) + "\n",
  );
console.table(
  Object.fromEntries(
    Object.entries({
      handStructural: hand.structural,
      handFull: hand.full,
      generatedStructural: generatedResults.structural,
      generatedFull: generatedResults.full,
    }).map(([k, { failures, ...v }]) => [k, v]),
  ),
);
console.log(
  `Changed-record approvals: exact ${approval.filter((a) => a.exactApprovalHonored).length}/${approval.length} honored, candidate only ${approval.filter((a) => a.candidateOnlyApprovalHonored).length}/${approval.length} honored.`,
);
console.log(
  `Production API/SQLite schedules: ${roomSchedules.length}/${schedules.seeds.length} passed; reopened and replayed ${roomSchedules.length * 2} rooms.`,
);
console.log(
  `Injected interpretation protocol checks: ${interpretationChecks.length}/8 passed.`,
);
console.log(
  "Live language evaluation: 0 attempts, 0 completions. Offline mode.",
);
if (
  hand.full.failures.length ||
  generatedResults.full.failures.length ||
  approval.some((a) => a.exactApprovalHonored)
)
  process.exitCode = 1;
