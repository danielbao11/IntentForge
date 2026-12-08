/** Replay saved reply bodies through two separate Git runtimes. All inputs come from local files. */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [sourceDir, baselineDir, evidenceDir, name, destination] =
  process.argv.slice(2);
const load = (dir, file) => import(pathToFileURL(resolve(dir, file)).href);
const { readJson, rows, digest, nativeReply } = await load(
  evidenceDir,
  "eval/interpreter-resolution-300/study.mjs",
);
const { bindingInput, checkBindingInput } = await load(
  evidenceDir,
  "worker/model-input.ts",
);
const { defineProtocol } = await load(
  evidenceDir,
  "eval/matched-pricing/protocol.mjs",
);
const base = await load(baselineDir, "server/ai.ts");
const research = await load(sourceDir, "server/ai.ts");
assert.equal(base.PROMPT_REVISION, "workshop-interpreter/22.2");
assert.equal(research.PROMPT_REVISION, base.PROMPT_REVISION);
assert.equal(research.SELECTED_EDIT_REVISION, "workshop-interpreter/22.3");

const archive = join(evidenceDir, "eval", name);
const identity = readJson(archive, "identity.json");
const cases = readJson(archive, "inputs.json");
const protocol = defineProtocol(
  cases,
  "independent-workshop-release",
  "18.1",
  identity.revisions.candidate.split("/").at(-1),
);
const key = (id, index, hash) => [id, index, hash].join("/");
const replies = new Map(
  rows(archive, "physical-responses.ndjson").map((r) => [
    key(r.caseId, r.idx, r.bodyHash),
    r,
  ]),
);
const originals = new Map(
  rows(archive, "outcomes.ndjson").map((r) => [r.id + "/" + r.arm, r]),
);
assert.equal(originals.size, 2 * cases.length);
const results = [];

async function observe(engine, revision, item, titles) {
  const ctx = protocol.freshContext(item.id);
  ctx.sources = ctx.sources.map(({ id, version, text }) => ({
    id,
    version,
    text,
  }));
  const matched = [];
  let reserved = false;
  const provider = {
    model: identity.model,
    supportsReadbacks: true,
    checkInput: checkBindingInput,
    async reserve() {
      assert(!reserved && matched.length < 2);
      reserved = true;
    },
    async run(system, user) {
      assert(reserved);
      reserved = false;
      const body = {
        ...bindingInput(system, user),
        model: identity.model,
        seed: identity.settings.seed,
        stream: false,
      };
      const saved = replies.get(
        key(item.id, matched.length + 1, digest(JSON.stringify(body))),
      );
      assert.ok(
        saved,
        "No matching recorded native call for " + item.id + " in " + name,
      );
      assert.deepEqual(saved.body, body, item.id);
      matched.push(saved.id);
      return nativeReply(saved.raw, identity.model);
    },
  };
  const result = await engine.interpret(
    provider,
    protocol.room,
    "independent-synthetic-editor",
    ctx,
    revision,
    titles,
  );
  assert(
    !reserved && !["quota_exhausted", "provider_error"].includes(result.code),
    item.id,
  );
  return {
    id: item.id,
    revision: revision ?? engine.PROMPT_REVISION,
    code: result.code ?? null,
    output: result.output ?? null,
    nativeReceipts: matched,
  };
}

function matchesOriginal(current, original) {
  assert.deepEqual(current.output, original.result.output ?? null, current.id);
  assert.deepEqual(current.code, original.result.code ?? null, current.id);
  assert.deepEqual(
    current.nativeReceipts,
    original.dispatches.map((d) => d.physical),
    current.id,
  );
}

for (const item of cases) {
  const titles = new Map([
    ["brief", "Workshop brief"],
    ...item.sources.map((s) => [s.id, s.title ?? s.id]),
    ["request-" + item.id, "Original request"],
  ]);
  const production = await observe(
    base,
    "workshop-interpreter/18.1",
    item,
    titles,
  );
  const prior = await observe(base, undefined, item, titles);
  const defaultAfterPatch = await observe(research, undefined, item, titles);
  assert.deepEqual(
    defaultAfterPatch,
    prior,
    "Default research interpretation changed on " + item.id,
  );
  if (name === "interpreter-transfer-840") {
    matchesOriginal(production, originals.get(item.id + "/previous"));
    matchesOriginal(prior, originals.get(item.id + "/candidate"));
  }
  const optIn = await observe(
    research,
    research.SELECTED_EDIT_REVISION,
    item,
    titles,
  );
  results.push(production, prior, optIn);
}
writeFileSync(
  destination,
  results.map((r) => JSON.stringify(r) + "\n").join(""),
  { flag: "wx" },
);
