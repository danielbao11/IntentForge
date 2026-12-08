// Descriptive re-measurement of an editor-only change after the 840-case study.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const opt = (key, fallback) =>
  process.argv.includes(key)
    ? process.argv[process.argv.indexOf(key) + 1]
    : fallback;
const repo = resolve(opt("--repo", join(here, "../..")));
const evidence = resolve(opt("--evidence-repo", repo));
const ref = opt("--runtime", "HEAD");
const output = opt("--output", join(here, "result.json"));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const digestFile = (path, digest) => {
  const bytes = readFileSync(path);
  assert.equal(sha(bytes), digest, path);
  return bytes;
};
const frozen = (name, digest) =>
  JSON.parse(digestFile(join(evidence, "eval", name), digest));
const input = frozen(
  "interpreter-transfer-840/inputs.json",
  "5ae76a9568e0a8c17a5e83f804a9de32bf0ff9b2d5136ef0017434706c1bb713",
);
const gold = new Map(
  frozen(
    "interpreter-transfer-840/expected.json",
    "e7f2cfaad63172b3a692b8cf1f060278a00f1e3b3246b5687f0739ca591089d3",
  ).map((r) => [r.id, r]),
);
const old = frozen(
  "structured-recovery-840/results.json",
  "791b78c766934846e06d3ff0127e45aee393c8e056885b0620cc2936c311c06d",
);
const fixture = new Map(old.rows.researched.priceChooser.map((r) => [r.id, r]));
const cases = input
  .filter((r) => gold.get(r.id)?.op?.target === "priceCents")
  .toSorted((a, b) => a.id.localeCompare(b.id));
assert.equal(cases.length, 153);
const helper = join(evidence, "eval", "structured-recovery-840", "room.mjs");
digestFile(
  helper,
  "dbdcd680e579f3ea1ca0c33fceead8c614674e0683d14a6de0ea901b004e8234",
);
const { loadAuthority, measureCase } = await import(pathToFileURL(helper));
const harness = join(
  evidence,
  "eval",
  "price-choice-recovery",
  "authority.mjs",
);
digestFile(
  harness,
  "8573c70080dec873d411dcbb16607a0839c9badc3db7037c4d0b56329e4c7609",
);
const { extractRuntime } = await import(pathToFileURL(harness));
const temp = mkdtempSync(join(tmpdir(), "workshop-flat-amount-"));
const checkedFiles = {
  "packages/semantic-engine/human-price.ts":
    "7c483374bf25cd8261b1cd7676fcea17e31c7c664632e3d604a654463654e20d",
  "packages/semantic-engine/human-spelled-price.ts":
    "615f6c0ab8dd5e84926bd3d5a888187216d62653d6dc92d5334184a53d730697",
};
try {
  const source = join(temp, "source");
  extractRuntime(repo, ref, source);
  for (const [file, digest] of Object.entries(checkedFiles))
    digestFile(join(source, file), digest);
  const authority = await loadAuthority(source, true);
  const result = {
    scope:
      "Correct price and authoritative source supplied by the frozen oracle; retrospective contributor-operated SQLite selection",
    checkedFiles,
    cases: cases.length,
    before: 0,
    after: 0,
    gains: [],
    losses: [],
    recordsPreserved: 0,
    modelCalls: 0,
    rows: [],
  };
  for (const row of cases) {
    const prior = fixture.get(row.id);
    const current = await measureCase(
      authority,
      join(temp, row.id + ".sqlite"),
      row,
      gold.get(row.id),
      "priceChooser",
    );
    const pre = prior.completeLiteralAndVersion,
      post = current.completeLiteralAndVersion;
    result.before += Number(pre);
    result.after += Number(post);
    result.recordsPreserved += Number(
      current.acceptedStateAndEarlierRecordsPreserved,
    );
    if (pre && !post) result.losses.push(row.id);
    if (!pre && post) result.gains.push(row.id);
    result.rows.push({
      id: row.id,
      source: current.originalSource,
      version: current.sourceVersion,
      expected: current.oracleTerms,
      expectedCents: current.expectedOperation.value,
      before: pre,
      after: post,
      selected: current.selectedLiteral,
      quote: current.selectedQuote,
      status: current.status,
    });
  }
  const serialized = JSON.stringify(result, null, 2) + "\n";
  if (process.argv.includes("--verify"))
    assert.equal(readFileSync(output, "utf8"), serialized);
  else writeFileSync(output, serialized, { flag: "wx" });
  const { rows: ignored, ...summary } = result;
  console.log(JSON.stringify(summary, null, 2));
} finally {
  rmSync(temp, { recursive: true, force: true });
}
