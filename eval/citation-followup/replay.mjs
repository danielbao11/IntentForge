// Re-run released validation on the exact observed prompts and native model replies.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const study = dirname(fileURLToPath(import.meta.url));
const repo = resolve(study, "../..");
const release = "c82385f86478992b316685dcf67747a045c7653c";
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const rows = (file) =>
  readFileSync(file, "utf8")
    .trimEnd()
    .split("\n")
    .map((s) => JSON.parse(s));
const digest = (data) => createHash("sha256").update(data).digest("hex");
const baseAvailable = spawnSync(
  "git",
  ["-C", repo, "cat-file", "-e", release + "^{commit}"],
  { stdio: "ignore" },
);
if (baseAvailable.status !== 0) {
  console.error(
    "The historical interpreter requires the v1.1.2 commit. In a shallow clone, first run git fetch --depth=1 origin tag v1.1.2. The stored outputs can also be regraded with python3 eval/citation-followup/grade.py.",
  );
  process.exit(1);
}
const archive = execFileSync(
  "git",
  [
    "-C",
    repo,
    "archive",
    release,
    "--",
    "package.json",
    "server",
    "packages/semantic-engine",
    "worker/model-input.ts",
    "eval/fresh",
    "eval/matched-pricing/protocol.mjs",
  ],
  { maxBuffer: 32 * 1024 * 1024 },
);

const scratch = mkdtempSync(join(tmpdir(), "intentforge-citation-"));

function unpack(name) {
  const folder = join(scratch, name);
  mkdirSync(folder);
  execFileSync("tar", ["-xf", "-", "-C", folder], { input: archive });
  return folder;
}
function stable(result) {
  return {
    ...result,
    attempts: result.attempts.map(({ time, latencyMs, ...rest }) => rest),
  };
}
async function reproduce(version, previousDir) {
  const folder = join(study, "v" + version);
  const manifest = json(join(folder, "manifest.json"));
  const identity = json(join(folder, "identity.json"));
  const run = json(join(folder, "run.json"));
  assert.equal(identity.previousSha, release);
  assert.equal(
    digest(readFileSync(join(folder, "manifest.json"))),
    identity.manifestSha256,
  );
  for (const name of ["inputs.json", "expected.json", "DESIGN.md"]) {
    assert.equal(
      digest(readFileSync(join(folder, name))),
      manifest.hashes[name],
    );
  }
  const candidateDir = unpack("candidate-" + version);
  execFileSync(
    "git",
    ["apply", "--whitespace=nowarn", join(folder, "candidate.patch")],
    { cwd: candidateDir },
  );
  for (const [file, expected] of Object.entries(identity.candidateFiles)) {
    assert.equal(digest(readFileSync(join(candidateDir, file))), expected);
  }
  const load = (root, file) => import(pathToFileURL(join(root, file)));
  const engines = {
    previous: await load(previousDir, "server/ai.ts"),
    candidate: await load(candidateDir, "server/ai.ts"),
  };
  const { defineProtocol } = await load(
    previousDir,
    "eval/matched-pricing/protocol.mjs",
  );
  const { checkBindingInput, bindingInput } = await load(
    previousDir,
    "worker/model-input.ts",
  );
  const cases = json(join(folder, "inputs.json"));
  const protocol = defineProtocol(
    cases,
    "independent-workshop-release",
    "17.2",
    version,
  );
  const physical = rows(join(folder, "physical-responses.ndjson"));
  const outcomes = rows(join(folder, "outcomes.ndjson"));
  const native = new Map(physical.map((c) => [c.id, c]));
  const spent = new Set();
  const seen = new Set();
  let shared = 0;
  assert.equal(native.size, run.physical);
  assert.equal(run.stopped, null);
  assert.equal(run.unresolved, 0);
  assert.equal(outcomes.length, 2 * cases.length);
  assert(physical.length <= identity.ceiling);
  for (const row of outcomes) {
    assert(Object.hasOwn(engines, row.arm));
    const key = row.id + "/" + row.arm;
    assert(!seen.has(key));
    seen.add(key);
    let reserved = false;
    let i = 0;
    const provider = {
      model: identity.model,
      supportsReadbacks: true,
      checkInput: checkBindingInput,
      async reserve() {
        assert(
          !reserved && i < row.dispatches.length,
          "Unexpected extra dispatch on " + key,
        );
        reserved = true;
      },
      async run(system, user) {
        assert(reserved);
        reserved = false;
        const observation = row.dispatches[i++];
        const call = native.get(observation.physical);
        assert.equal(call.caseId, row.id);
        assert.equal(call.idx, i);
        assert(call.idx <= identity.perArmCaseMaximum);
        const body = {
          ...bindingInput(system, user),
          model: identity.model,
          seed: identity.settings.seed,
          stream: false,
        };
        assert.deepEqual(call.body, body);
        assert.equal(digest(JSON.stringify(body)), observation.inputHash);
        assert.equal(observation.inputHash, call.bodyHash);
        if (observation.type === "matched-replay") {
          assert.notEqual(call.arm, row.arm);
          assert(
            spent.has(call.id),
            "Shared result precedes its physical observation",
          );
          shared++;
        } else {
          assert.equal(observation.type, "physical");
          assert.equal(call.arm, row.arm);
          assert(!spent.has(call.id));
          spent.add(call.id);
        }
        assert.equal(call.raw.model, identity.model);
        assert.equal(call.raw.choices.length, 1);
        return {
          text: call.raw.choices[0].message.content,
          usage: {
            promptTokens: call.raw.usage.prompt_tokens,
            outputTokens: call.raw.usage.completion_tokens,
          },
        };
      },
    };
    const result = await engines[row.arm].interpret(
      provider,
      protocol.room,
      "independent-synthetic-editor",
      protocol.freshContext(row.id),
      protocol.revisions[row.arm],
    );
    assert.equal(i, row.dispatches.length, key);
    assert.equal(reserved, false, key);
    assert.deepEqual(stable(result), stable(row.result), key);
  }
  assert.equal(spent.size, native.size);
  assert.equal(shared, run.matchedReplays);
  console.log(
    `17.2 and ${version}: ${outcomes.length} replayed outcomes, ${spent.size} original model calls, ${shared} same-input response reuses.`,
  );
}
try {
  const previous = unpack("baseline");
  for (const version of ["17.3", "17.4"]) await reproduce(version, previous);
  execFileSync("python3", [join(study, "grade.py")], { stdio: "inherit" });
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
