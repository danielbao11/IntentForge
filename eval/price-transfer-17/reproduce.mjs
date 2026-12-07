import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { runControlled } from "./offline.mjs";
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
  return {
    controlled: controlled.families.all,
    cloudflareObserved: cf.physicalAttempts,
    newModelCalls: 0,
  };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  console.log(JSON.stringify(await reproduce(), null, 2));
