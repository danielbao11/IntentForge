import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { plan, digest } from "./protocol.mjs";
import { runControlled } from "./offline.mjs";
import { readFileSync } from "node:fs";
import { decode } from "./grading.mjs";
import { interpret } from "../../server/ai.ts";
const ref = "9af912cb965b7004efcae45b3352741c73ba383d";
const cwd = resolve(process.argv[2]);
const git = (...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
assert.equal(git("rev-parse", "HEAD"), ref);
assert.equal(git("status", "--porcelain"), "");
const previous = (await import(pathToFileURL(join(cwd, "server/ai.ts"))))
  .interpret;
const historic = await plan(previous, interpret);
assert.deepEqual(historic, await plan());
const historical = await runControlled(previous, interpret);
assert.deepEqual(historical, await runControlled());
const receiptsPath = process.argv[3];
let observed;
if (receiptsPath) {
  const raw = readFileSync(receiptsPath, "utf8").trim();
  const rows = [];
  for (const r of raw ? raw.split("\n").map(JSON.parse) : []) {
    const current = await decode(r, "previous"),
      released = await decode(r, "previous", previous);
    assert.deepEqual(current, released, r.id);
    rows.push({ id: r.id, release: released });
  }
  observed = {
    historicalNativeDecodes: rows.length,
    historicalNativeDigest: digest(rows),
  };
}
console.log(
  JSON.stringify(
    {
      ref,
      scheduled: historic.inputAudit.length,
      verifiedPriorDecisionsAndInputs: historic.inputAudit.length,
      digest: digest(historic),
      controlledOutputDigest: digest(historical.rows.map((x) => x.previous)),
      providerCalls: 0,
      ...(observed ?? {}),
    },
    null,
    2,
  ),
);
