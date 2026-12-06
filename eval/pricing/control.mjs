// Optional independent control. Supply a checkout of the previous released
// revision. Neither the old nor the new evaluator has a live provider.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { interpret } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { sha } from "../transfer/score.mjs";
import { freshIds, freshContext, revisions } from "./protocol.mjs";

const ref = "cd340a3a2a50cfb431e9e5ccecdaa79c1b5431ad";
const [checkout, receiptPath] = process.argv.slice(2);
assert(
  checkout,
  "Supply the directory of the clean v11 release checkout and optionally a receipts.ndjson file.",
);
const cwd = resolve(checkout);
const git = (args) =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
assert.equal(
  git(["rev-parse", "HEAD"]),
  ref,
  "Use the released v11 source revision.",
);
assert.equal(
  git(["status", "--porcelain"]),
  "",
  "Use a clean release checkout.",
);
const previous = await import(pathToFileURL(join(cwd, "server/ai.ts")));
const previousBinding = await import(
  pathToFileURL(join(cwd, "worker/model-input.ts"))
);

async function capture(run, id, encode, validate) {
  let digest = null;
  await run(
    {
      model: "offline",
      supportsReadbacks: true,
      checkInput(system, body) {
        validate(system, body);
        digest = sha(encode(system, body));
        throw Error("Input captured offline.");
      },
      async reserve() {
        assert.fail("Unexpected reservation.");
      },
      async run() {
        assert.fail("Unexpected dispatch.");
      },
    },
    "pricing-evaluation",
    "study-operator",
    freshContext(id),
    revisions.previous,
  );
  assert(digest, id);
  return digest;
}
const messages = [];
for (const id of freshIds) {
  const prior = await capture(
    previous.interpret,
    id,
    previousBinding.bindingInput,
    previousBinding.checkBindingInput,
  );
  const current = await capture(interpret, id, bindingInput, checkBindingInput);
  assert.equal(prior, current, id);
  messages.push({ id, digest: current });
}
const summary = {
  source: ref,
  inputs: messages.length,
  inputDigest: sha(messages),
};
if (receiptPath) {
  const { decode } = await import("./score.mjs");
  const receipts = (await readFile(receiptPath, "utf8"))
    .trim()
    .split("\n")
    .filter(Boolean)
    .map(JSON.parse);
  const rows = [];
  for (const r of receipts) {
    const old = await decode(r, "previous", previous.interpret);
    const current = await decode(r, "previous", interpret);
    assert.deepEqual(old, current, r.id);
    rows.push({ id: r.id, arm: r.arm, output: old });
  }
  summary.outcomes = rows.length;
  summary.outcomesDigest = sha(rows);
}
console.log(JSON.stringify(summary, null, 2));
