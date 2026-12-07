import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { runControlled } from "./offline.mjs";
import { scoreNative } from "./score.mjs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const bytes = (p) => readFileSync(new URL("./" + p, import.meta.url));
const parsed = (p) => JSON.parse(bytes(p));
const hash = (p) => createHash("sha256").update(bytes(p)).digest("hex");
export async function reproduce() {
  const manifest = parsed("frozen-hashes.json");
  for (const [p, expected] of Object.entries(manifest))
    assert.equal(hash(p), expected, p);
  const controlled = await runControlled();
  assert.deepEqual(controlled, parsed("results/controlled.json"));
  const cf = parsed("results/workers-status.json");
  assert.equal(cf.scheduledRequests, 120);
  assert.equal(cf.physicalAttempts, 0);
  assert.equal(cf.accuracy, null);

  const receipts = bytes("results/local-receipts.ndjson")
    .toString("utf8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map(JSON.parse);
  const run = parsed("results/local-run.json");
  const local = await scoreNative(receipts, run);
  assert.deepEqual(local, parsed("results/local-scores.json"));
  for (const condition of ["controlled", "local"]) {
    for (const release of ["17.1", "17.2"]) {
      const actual = JSON.parse(
        execFileSync(
          process.execPath,
          [
            fileURLToPath(new URL("./post-study.mjs", import.meta.url)),
            condition,
            ...(release === "17.2" ? ["--v17.2"] : []),
          ],
          { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
        ),
      );
      assert.deepEqual(
        actual,
        parsed("results/post-study-" + release + "-" + condition + ".json"),
      );
    }
  }
  return {
    local: local.families.all,
    controlled: controlled.families.all,
    cloudflareObserved: cf.physicalAttempts,
    newModelCalls: 0,
  };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  console.log(JSON.stringify(await reproduce(), null, 2));
