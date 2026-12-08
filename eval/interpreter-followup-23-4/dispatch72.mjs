import { writeFileSync as saveDispatches } from "node:fs";
// Compare interpreter revisions using the native replies from 72 previously published cases.
// An unchanged model call must have exactly the archived input. A new deterministic route
// can finish without consuming any archived reply. A missing or changed prompt is an error.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [priorDir, candidateDir, repoPath, oldRevision, newRevision] =
  process.argv.slice(2);
const here = resolve(repoPath, "eval/interpreter-holdout-160");
const imp = (root, path) => import(pathToFileURL(resolve(root, path)));
const { defineProtocol } = await imp(
  repoPath,
  "eval/matched-pricing/protocol.mjs",
);
const { bindingInput, checkBindingInput } = await imp(
  repoPath,
  "worker/model-input.ts",
);
const arms = {
  released: [
    await imp(priorDir, "server/ai.ts"),
    oldRevision,
    await imp(priorDir, "worker/model-input.ts"),
  ],
  candidate: [
    await imp(candidateDir, "server/ai.ts"),
    newRevision,
    await imp(candidateDir, "worker/model-input.ts"),
  ],
};
const json = (p) => JSON.parse(readFileSync(p, "utf8"));
const rows = (p) =>
  readFileSync(p, "utf8")
    .trimEnd()
    .split("\n")
    .map((s) => JSON.parse(s));
const ledger = [];
for (const name of ["v17.3", "v17.4"]) {
  const folder = resolve(here, "../citation-followup", name);
  const identity = json(resolve(folder, "identity.json"));
  const cases = json(resolve(folder, "inputs.json"));
  const oracle = json(resolve(folder, "expected.json"));
  const protocol = defineProtocol(
    cases,
    "independent-workshop-release",
    "",
    "",
  );
  const calls = new Map(
    rows(resolve(folder, "physical-responses.ndjson")).map((c) => [c.id, c]),
  );
  const original = rows(resolve(folder, "outcomes.ndjson")).filter(
    (r) => r.arm === "previous",
  );
  for (const record of original) {
    const entry = {
      study: name,
      id: record.id,
      input: cases.find((r) => r.id === record.id),
      expected: oracle.find((r) => r.id === record.id),
      outcomes: {},
    };
    for (const [arm, [engine, revision, binding]] of Object.entries(arms)) {
      let index = 0,
        pending = false,
        mismatch = "";
      const provider = {
        model: identity.model ?? identity.runtime.modelAlias,
        supportsReadbacks: true,
        checkInput: binding.checkBindingInput,
        async reserve() {
          assert(!pending);
          pending = true;
        },
        async run(system, user) {
          assert(pending);
          pending = false;
          const call = calls.get(record.dispatches[index++]?.physical);
          if (!call || call.caseId !== record.id || call.idx !== index) {
            mismatch = "missing archived call";
            throw Error(mismatch);
          }
          try {
            const b = {
              ...binding.bindingInput(system, user),
              model: identity.model ?? identity.runtime.modelAlias,
              seed: identity.runtime.seed,
              stream: false,
            };
            assert.equal(
              createHash("sha256").update(JSON.stringify(b)).digest("hex"),
              call.bodyHash,
            );
            assert.deepEqual(b, call.body);
          } catch {
            mismatch = "different model input";
            throw Error(mismatch);
          }
          return {
            text: call.raw.choices[0].message.content,
            usage: {
              promptTokens: call.raw.usage.prompt_tokens,
              outputTokens: call.raw.usage.completion_tokens,
            },
          };
        },
      };
      const result = await engine.interpret(
        provider,
        protocol.room,
        "independent-synthetic-editor",
        protocol.freshContext(record.id),
        revision,
      );
      if (mismatch)
        entry.unavailable = { ...(entry.unavailable ?? {}), [arm]: mismatch };
      assert.equal(pending, false);
      entry.outcomes[arm] = { output: result.output, callsReplayed: index };
    }
    ledger.push(entry);
  }
}
saveDispatches(process.argv[7], JSON.stringify(ledger.map(r=>({study:r.study,id:r.id,counts:["released","candidate"].map(a=>r.unavailable?.[a] ? null : r.outcomes[a].callsReplayed)}))));
const grade = spawnSync("python3", [resolve(here, "archive-check.py")], {
  input: JSON.stringify(ledger.filter((x) => !x.unavailable)),
  encoding: "utf8",
});
const unavailable = ledger
  .filter((x) => x.unavailable)
  .map((x) => ({ id: x.id, study: x.study, unavailable: x.unavailable }));
console.log(
  JSON.stringify({
    ...JSON.parse(grade.stdout),
    scheduled: ledger.length,
    unavailable,
  }),
);
process.stderr.write(grade.stderr);
assert(
  [0, 1].includes(grade.status) &&
    JSON.parse(grade.stdout).cases === ledger.length - unavailable.length,
);
