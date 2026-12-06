// Compare the two previous decoders with independent, clean checkouts. The
// only responses available to this program are the published study receipts.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { interpret } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { frozenModel } from "../language-context.mjs";
import { sha } from "../transfer/score.mjs";
import { freshContext, freshIds } from "./protocol.mjs";

const controls = [
  {
    revision: "workshop-interpreter/11",
    ref: "cd340a3a2a50cfb431e9e5ccecdaa79c1b5431ad",
  },
  {
    revision: "workshop-interpreter/12",
    ref: "6bb4af2b2bc7253dfaa2185f476d598be5e6ad57",
  },
];
const room = "price-confirmation-evaluation";
async function readVersion(directory, expected) {
  const cwd = resolve(directory);
  const git = (args) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  assert.equal(git(["rev-parse", "HEAD"]), expected);
  assert.equal(
    git(["status", "--porcelain"]),
    "",
    "Use a clean control checkout.",
  );
  return {
    ...(await import(pathToFileURL(join(cwd, "server/ai.ts")))),
    ...(await import(pathToFileURL(join(cwd, "worker/model-input.ts")))),
  };
}

async function outcome(version, revision, id, receipt) {
  let first = null,
    calls = 0,
    unmatched = false;
  const result = await version.interpret(
    {
      model: frozenModel,
      supportsReadbacks: true,
      checkInput(system, body) {
        version.checkBindingInput(system, body);
        first ??= sha(version.bindingInput(system, body));
        if (!receipt) throw Error("Offline input captured.");
      },
      async reserve() {
        if (!receipt || unmatched) throw Error("Offline replay only.");
      },
      async run(system, body) {
        const p = receipt?.physical[calls++];
        if (!p || p.inputSha256 !== sha(version.bindingInput(system, body))) {
          unmatched = true;
          throw Error("No recorded response to these messages.");
        }
        if (p.errorClass) {
          if (p.errorClass === "timeout")
            throw new DOMException("Recorded timeout.", "TimeoutError");
          const e = Error("Recorded provider error.");
          if (/^http_\d{3}$/.test(p.errorClass))
            e.status = Number(p.errorClass.slice(5));
          throw e;
        }
        return { text: p.rawText, usage: p.usage };
      },
    },
    room,
    "study-operator",
    freshContext(id),
    revision,
  );
  assert(first, id);
  if (!receipt) {
    assert.equal(calls, 0);
    return first;
  }
  if (unmatched) return { unmatched: true, first, calls };
  return {
    first,
    calls,
    output: result.output,
    code: result.code ?? null,
    reason: result.reason ?? null,
    attempts: result.attempts.map(({ time, latencyMs, ...meaning }) => meaning),
  };
}

const [clean11, clean12, receiptPath] = process.argv.slice(2);
assert(
  clean11 && clean12,
  "Supply clean v11 and v12 checkout directories, optionally followed by the saved receipts path.",
);
const receipts = receiptPath
  ? (await readFile(receiptPath, "utf8"))
      .trim()
      .split("\n")
      .filter(Boolean)
      .map(JSON.parse)
  : [];
const current = { interpret, bindingInput, checkBindingInput };
const summary = [];
for (const [i, { ref, revision }] of controls.entries()) {
  const before = await readVersion([clean11, clean12][i], ref);
  const messages = [],
    results = [];
  for (const id of freshIds) {
    const prior = await outcome(before, revision, id, null);
    assert.equal(prior, await outcome(current, revision, id, null), id);
    messages.push({ id, sha: prior });
  }
  for (const r of receipts) {
    const prior = await outcome(before, revision, r.id, r);
    assert.deepEqual(prior, await outcome(current, revision, r.id, r), r.id);
    results.push({ id: r.id, origin: r.arm, comparison: prior });
  }
  summary.push({
    revision,
    ref,
    identicalInputs: messages.length,
    inputDigest: sha(messages),
    comparedOutcomes: results.length,
    unavailable: results.filter((r) => r.comparison.unmatched).length,
    ...(results.length ? { outcomeDigest: sha(results) } : {}),
  });
}
console.log(JSON.stringify(summary, null, 2));
