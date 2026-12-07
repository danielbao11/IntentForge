import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { collectPhase } from "../fresh/collect.mjs";
import { settings } from "../language-context.mjs";
import { loopback, runtimeInfo } from "../price-transfer-17/local.mjs";
import { localJournal } from "../price-transfer-17/local-journal.mjs";
import { PROMPT_REVISION } from "../../server/ai.ts";
import * as protocol from "./protocol.mjs";

const project = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const studyDir = "eval/price-transport-17-2";
const baselineRef = "4983104607e392649ee4c585e47e789132b0a498";
const maximumPhysicalCalls = 72;
const { values } = parseArgs({
  options: Object.fromEntries(
    ["ledger", "runtime", "port", "freeze", "candidate", "baseline"].map(
      (key) => [key, { type: "string" }],
    ),
  ),
});
const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8" });
function checkSource(cwd, ref, paths) {
  assert(/^[0-9a-f]{40}$/.test(ref));
  git(cwd, "diff", "--exit-code", ref, "--", ...paths);
  assert.equal(
    git(cwd, "ls-files", "--others", "--exclude-standard", "--", ...paths),
    "",
  );
}
const runtimeFiles = [
  "server",
  "packages/semantic-engine",
  "worker/model-input.ts",
];
const frozen = ["inputs.json", "expected.json", "DESIGN.md"].map(
  (p) => studyDir + "/" + p,
);
checkSource(project, values.freeze, frozen);
checkSource(project, values.candidate, runtimeFiles);
const old = await realpath(values.baseline);
assert.equal(git(old, "rev-parse", "HEAD").trim(), baselineRef);
checkSource(old, baselineRef, runtimeFiles);
assert.equal(PROMPT_REVISION, protocol.revisions.candidate);
const oldEngine = await import(pathToFileURL(join(old, "server/ai.ts")));
assert.equal(oldEngine.PROMPT_REVISION, protocol.revisions.previous);
const plan = await protocol.plan(oldEngine.interpret);
assert.deepEqual(
  await protocol.plan(),
  plan,
  "Released and simulated control preflight disagree",
);

const runtime = runtimeInfo(JSON.parse(await readFile(values.runtime, "utf8")));
const dir = resolve(values.ledger);
await mkdir(dir, { recursive: true, mode: 0o700 });
assert(relative(project, await realpath(dir)).startsWith(".." + sep));
const sourceHashes = {};
for (const p of [
  ...frozen,
  studyDir + "/protocol.mjs",
  studyDir + "/collect.mjs",
  "eval/fresh/collect.mjs",
  "eval/price-transfer-17/local.mjs",
  "eval/price-transfer-17/local-journal.mjs",
  "eval/price-transfer-17/protocol.mjs",
  "eval/matched-pricing/protocol.mjs",
  "eval/language-context.mjs",
]) {
  sourceHashes[p] = createHash("sha256")
    .update(await readFile(join(project, p)))
    .digest("hex");
}
const identity = {
  study: "workshop-price-transport-17-2-local/1",
  comparisonMode: "conditional-matched",
  frozenRef: values.freeze,
  baselineRef,
  candidateRef: values.candidate,
  settings,
  runtime,
  sourceHashes,
  ...plan,
  allowance: { maximumPhysicalCalls, maximumCallsPerCase: 2 },
};
const port = Number(values.port);
const models = await loopback(port, "/v1/models");
assert.deepEqual(
  models.data.map((m) => m.id),
  [runtime.modelAlias],
);
const ledger = localJournal(join(dir, "local.sqlite"), identity);
try {
  assert.equal(
    ledger.budget().unresolvedSlots,
    0,
    "Inspect any incomplete dispatch before further work",
  );
  const journal = {
    ...ledger,
    reserve(slot, index) {
      assert(
        index >= 1 &&
          index <= 2 &&
          ledger.budget().physicalDebits < maximumPhysicalCalls,
        "Local study reservation limit reached",
      );
      return ledger.reserve(slot, index);
    },
  };
  const result = await collectPhase({
    journal,
    schedule: plan.schedule,
    checkpoint: null,
    study: {
      ...protocol,
      context: protocol.freshContext,
      inputAudit: plan.inputAudit,
      providerModel: runtime.modelAlias,
    },
    async runInterpret(provider, room, actor, context, revision) {
      if (revision === protocol.revisions.previous)
        return oldEngine.interpret(provider, room, actor, context, revision);
      assert.equal(revision, protocol.revisions.candidate);
      const { interpret } = await import("../../server/ai.ts");
      return interpret(provider, room, actor, context, revision);
    },
    async invoke(model, binding) {
      assert.equal(model, runtime.modelAlias);
      const response = await loopback(port, "/v1/chat/completions", {
        ...binding,
        model,
        seed: runtime.seed,
        stream: false,
      });
      assert.equal(response.model, model);
      assert.equal(response.choices?.length, 1);
      assert.equal(typeof response.choices[0].message.content, "string");
      return {
        response: response.choices[0].message.content,
        usage: response.usage,
      };
    },
  });
  const receipts = ledger.receipts();
  const run = {
    ...identity,
    budget: ledger.budget(),
    receiptCount: receipts.length,
    stopped: result.stopped,
  };
  const options = { mode: 0o600, flush: true };
  await writeFile(
    join(dir, "run.json"),
    JSON.stringify(run, null, 2) + "\n",
    options,
  );
  await writeFile(
    join(dir, "receipts.ndjson"),
    receipts.map((r) => JSON.stringify(r) + "\n").join(""),
    options,
  );
  console.log({
    completed: receipts.length,
    ...run.budget,
    stopped: run.stopped,
  });
  if (result.stopped) process.exitCode = 1;
} finally {
  ledger.close();
}
