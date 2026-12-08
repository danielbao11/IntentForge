// Compare interpreter revisions using the native replies from 72 previously published cases.
// An unchanged model call must have exactly the archived input. A new deterministic route
// can finish without consuming any archived reply. A missing or changed prompt is an error.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [sourcePath, repoPath, baseline = "18.1"] = process.argv.slice(2);
assert(["18.1", "21.3", "22", "22.1"].includes(baseline));
assert(sourcePath && repoPath);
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
const engine = await imp(sourcePath, "server/ai.ts");
const arms = {
  released: "workshop-interpreter/" + baseline,
  candidate: engine.PROMPT_REVISION,
};
assert.deepEqual(Object.values(arms), [
  "workshop-interpreter/" + baseline,
  "workshop-interpreter/22.2",
]);
const json = (p) => JSON.parse(readFileSync(p, "utf8"));
const rows = (p) =>
  readFileSync(p, "utf8")
    .trimEnd()
    .split("\n")
    .map((s) => JSON.parse(s));
const ledger = [];
for (const name of ["v17.3", "v17.4"]) {
  const folder = resolve(here, "../citation-followup", name);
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
    for (const [arm, revision] of Object.entries(arms)) {
      let index = 0,
        pending = false,
        mismatch = "";
      const provider = {
        model: "archived-native-reply",
        supportsReadbacks: true,
        checkInput: checkBindingInput,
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
          const { model, seed, stream, ...originalInput } = call.body;
          try {
            assert.deepEqual(bindingInput(system, user), originalInput);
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
      assert.equal(mismatch, "", record.id);
      assert.equal(pending, false);
      entry.outcomes[arm] = { output: result.output, callsReplayed: index };
    }
    ledger.push(entry);
  }
}
const grade = spawnSync("python3", [resolve(here, "archive-check.py")], {
  input: JSON.stringify(ledger),
  encoding: "utf8",
});
process.stdout.write(grade.stdout);
process.stderr.write(grade.stderr);
process.exitCode = grade.status ?? 1;
