import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { attemptChoices, summarize, extractRuntime } from "./authority.mjs";

const here = fileURLToPath(new URL(".", import.meta.url)),
  repo = resolve(here, "../..");
const study = join(repo, "eval/interpreter-confirmation-600");
const manifest = readFileSync(join(study, "manifest.json"));
const hash = (data) => createHash("sha256").update(data).digest("hex");
assert.equal(
  hash(manifest),
  "615ab298f1968390d933593dca964576c9cfc19311910ea89f59b447b4f9f0e6",
);
const hashes = JSON.parse(manifest).hashes;
const read = (name) => {
  const bytes = readFileSync(join(study, name));
  assert.equal(hash(bytes), hashes[name]);
  return JSON.parse(bytes);
};
const gold = new Map(read("expected.json").map((r) => [r.id, r]));
const cases = read("inputs.json").filter(
  (c) => gold.get(c.id)?.op?.target === "priceCents",
);
assert.equal(cases.length, 135);
const versions = {
  shipped: "0f875bbb6fe11d8189fc02d7d8dad0e31529e8f8",
  reviewed: "147ea69defffa7fcd4edef3c3c9d9bf0a32164ac",
};
const results = {
  versions,
  manifestSha256: hash(manifest),
  modelCalls: 0,
  arms: {},
};
const tmp = mkdtempSync(join(tmpdir(), "intentforge-135-confirmations-"));
try {
  for (const [label, sha] of Object.entries(versions)) {
    const root = join(tmp, label);
    extractRuntime(repo, sha, root);
    const rows = await attemptChoices(
      root,
      label === "reviewed",
      cases,
      gold,
      (_id, offers) => ({
        offeredCount: offers.length,
        distinctOfferedAmounts: [...new Set(offers.map((o) => o.cents))].sort(
          (a, b) => a - b,
        ),
      }),
    );
    results.arms[label] = {
      all: summarize(rows),
      direct: summarize(rows.filter((r) => r.source === "request")),
      document: summarize(rows.filter((r) => r.source !== "request")),
      multipleAmounts: rows.filter((r) => r.distinctOfferedAmounts.length > 1)
        .length,
      rows,
    };
  }
  const previous = new Map(
    results.arms.shipped.rows.map((r) => [r.id, r.status]),
  );
  const exact = "pending exact price";
  results.gained = results.arms.reviewed.rows
    .filter((r) => r.status === exact && previous.get(r.id) !== exact)
    .map((r) => r.id);
  results.lost = results.arms.reviewed.rows
    .filter((r) => r.status !== exact && previous.get(r.id) === exact)
    .map((r) => r.id);
  const bytes = JSON.stringify(results, null, 2) + "\n";
  if (process.argv.includes("--verify"))
    assert.equal(bytes, readFileSync(join(here, "fresh-135.json"), "utf8"));
  else process.stdout.write(bytes);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
