// Run the released v13 checkout as an independent control. Results must match
// the v13 branch in the candidate build on the actual recorded messages.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readReceipts, sha } from "../transfer/score.mjs";
export async function verifyControl({
  decode,
  comparePrompts,
  revisions,
  expected,
}) {
  const [checkout, receiptsPath] = process.argv.slice(2);
  assert(
    checkout,
    "Supply a clean control checkout and optionally a receipts file.",
  );
  const cwd = resolve(checkout);
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

  assert.equal(git("rev-parse", "HEAD"), expected);
  assert.equal(
    git("status", "--porcelain"),
    "",
    "Use a clean control checkout.",
  );
  const old = await import(pathToFileURL(join(cwd, "server/ai.ts")));
  const adapter = await import(
    pathToFileURL(join(cwd, "worker/model-input.ts"))
  );
  assert.equal(old.PROMPT_REVISION, revisions.previous);
  const prompts = await comparePrompts();
  const hashes = [];
  const audit = await comparePrompts((provider, room, actor, ctx) => {
    const checked = {
      ...provider,
      checkInput(system, body) {
        adapter.checkBindingInput(system, body);
        hashes.push(sha(adapter.bindingInput(system, body)));
        provider.checkInput(system, body);
      },
    };
    return old.interpret(checked, room, actor, ctx, revisions.previous);
  });
  assert.deepEqual(audit, prompts);
  assert.deepEqual(
    hashes,
    prompts.flatMap((p) => [p.previous, p.previous]),
  );
  const outcomes = [];
  for (const r of receiptsPath ? readReceipts(receiptsPath) : []) {
    const actual = await decode(r, "previous");
    const other = await decode(r, "previous", old.interpret);
    assert.deepEqual(actual, other, r.id);
    outcomes.push({ id: r.id, result: other });
  }
  console.log(
    JSON.stringify(
      {
        revision: old.PROMPT_REVISION,
        ref: expected,
        identicalInputs: prompts.length,
        inputDigest: sha(prompts),
        comparedOutcomes: outcomes.length,
        outcomeDigest: sha(outcomes),
        unassessed: outcomes.filter((x) => x.result.status !== "assessed")
          .length,
      },
      null,
      2,
    ),
  );
}
