import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = (name) => readFileSync(new URL(name, import.meta.url));
const manifest = file("manifest.json");
assert.equal(
  createHash("sha256").update(manifest).digest("hex"),
  "bded5aee544507de60d77a6a14783e65f1ceef891b72383472cdb11b54614047",
);
const { cases } = JSON.parse(manifest),
  archive = JSON.parse(file("receipts.json"));
const cli = fileURLToPath(
  new URL("../../scripts/review-request.mjs", import.meta.url),
);
const totals = {};
for (const revision of ["23", "23.1"]) {
  const summary = {
    attempted: 0,
    pending: 0,
    correctOf8: 0,
    actionsOn12Controls: 0,
    unavailable: 0,
    modelAttempts: 0,
  };
  for (const [i, entry] of cases.entries()) {
    const receipt = archive.cases[i];
    assert.deepEqual(
      [receipt.id, receipt.request, receipt.expected],
      [entry.id, entry.request, entry.expected],
    );
    const result = spawnSync(
      process.execPath,
      [cli, "--revision", revision, entry.request],
      { encoding: "utf8" },
    );
    const actual = JSON.parse(result.stdout),
      historical = receipt.revisions[revision];
    assert.equal(result.status, historical.exitCode);
    assert.equal(actual.status, historical.cli.status);
    assert.equal(actual.httpStatus, historical.cli.httpStatus);
    assert.equal(actual.error, historical.cli.error);
    assert.deepEqual(actual.ops, historical.cli.ops);
    assert.equal(actual.accepted.unchanged, true);
    assert.equal(actual.accepted.head, 1);
    summary.attempted++;
    summary.modelAttempts += actual.modelAttempts.length;
    if (actual.status === "unavailable") summary.unavailable++;
    if (actual.status === "pending") {
      summary.pending++;
      if (typeof entry.expected === "string") summary.actionsOn12Controls++;
      else if (
        actual.ops.length === 1 &&
        actual.ops[0].target === "freePlaces" &&
        actual.ops[0].value === entry.expected.freePlaces
      )
        summary.correctOf8++;
    }
  }
  totals[revision] = summary;
}
console.log(JSON.stringify(totals, null, 2));
