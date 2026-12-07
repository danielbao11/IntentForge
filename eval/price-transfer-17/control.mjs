import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { plan, digest } from "./protocol.mjs";
import { runControlled } from "./offline.mjs";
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
console.log(
  JSON.stringify(
    {
      ref,
      scheduled: historic.inputAudit.length,
      verifiedPriorDecisionsAndInputs: historic.inputAudit.length,
      digest: digest(historic),
      controlledOutputDigest: digest(historical.rows.map((x) => x.previous)),
      providerCalls: 0,
    },
    null,
    2,
  ),
);
