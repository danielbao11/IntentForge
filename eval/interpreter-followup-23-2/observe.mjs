/** Replay an exact archived case/body/index through isolated runtimes. No network provider exists. */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
const [
  evidence,
  cohort,
  prod,
  prior,
  measured,
  retained,
  candidate,
  candidateRevision,
  destination,
] = process.argv.slice(2);
const load = (dir, name) => import(pathToFileURL(resolve(dir, name)).href);
const engines = await Promise.all(
  [prod, prior, measured, retained, candidate].map((dir) => load(dir, "server/ai.ts")),
);
assert.equal(engines[0].PROMPT_REVISION, "workshop-interpreter/18.1");
assert.equal(engines[1].SELECTED_EDIT_REVISION, "workshop-interpreter/22.3");
assert(
  Object.values(engines[4]).includes(candidateRevision),
  "Candidate runtime does not export requested opt-in revision",
);
const bindings = await Promise.all(
  [prod, prior, measured, retained, candidate].map((dir) => load(dir, "worker/model-input.ts")),
);
const { defineProtocol } = await load(
  evidence,
  "eval/matched-pricing/protocol.mjs",
);
const { readJson, rows, nativeReply } = await load(
  evidence,
  "eval/interpreter-resolution-300/study.mjs",
);
const revisions = [
  "workshop-interpreter/18.1",
  "workshop-interpreter/22.3",
  "workshop-interpreter/23",
  "workshop-interpreter/23.1",
  candidateRevision,
];
const root = join(evidence, "eval", cohort),
  identity = readJson(root, "identity.json");
const cases = readJson(root, "inputs.json");
const protocol = defineProtocol(
  cases,
  "independent-workshop-release",
  "18.1",
  identity.revisions.candidate.split("/").at(-1),
);
const original = new Map(
  rows(root, "outcomes.ndjson").map((row) => [row.id + "/" + row.arm, row]),
);
assert.equal(original.size, cases.length * Object.keys(identity.revisions).length);
const sha = (body) =>
  createHash("sha256").update(JSON.stringify(body)).digest("hex");
const key = (id, idx, hash) => JSON.stringify([id, idx, hash]);
const receipts = new Map();
for (const row of rows(root, "physical-responses.ndjson")) {
  assert.equal(sha(row.body), row.bodyHash);
  const k = key(row.caseId, row.idx, row.bodyHash);
  if (receipts.has(k))
    assert.deepEqual(
      receipts.get(k).raw,
      row.raw,
      "Conflicting archived native replies for the same body and attempt",
    );
  receipts.set(k, row);
}
async function observe(arm, item, titles) {
  const revision = revisions[arm],
    ctx = protocol.freshContext(item.id);
  ctx.sources = ctx.sources.map(({ id, version, text }) => ({
    id,
    version,
    text,
  }));
  let pending = false,
    absent = null;
  const requests = [];
  const binding = bindings[arm];
  const provider = {
    model: identity.model,
    supportsReadbacks: true,
    checkInput: binding.checkBindingInput,
    async reserve() {
      assert(!pending && requests.length < 2);
      pending = true;
    },
    async run(system, user) {
      assert(pending);
      pending = false;
      const b = {
        ...binding.bindingInput(system, user),
        model: identity.model,
        seed: identity.settings.seed,
        stream: false,
      };
      const actual = sha(b),
        idx = requests.length + 1,
        rec = receipts.get(key(item.id, idx, actual));
      if (!rec || !rec.raw) {
        absent = absent ?? {
          index: idx,
          bodyHash: actual,
          reason: rec
            ? "recorded attempt has no native response"
            : "no byte-identical archived attempt for this case",
        };
        requests.push(null);
        throw new Error("No matched archived native reply");
      }
      assert.deepEqual(rec.body, b);
      requests.push(rec.id);
      return nativeReply(rec.raw, identity.model);
    },
  };
  const result = await engines[arm].interpret(
    provider,
    protocol.room,
    "independent-synthetic-editor",
    ctx,
    revision,
    titles,
  );
  assert(!pending);
  if (!absent)
    assert(!["quota_exhausted", "provider_error"].includes(result.code));
  const out = {
    id: item.id,
    arm: ["production", "prior", "measured", "retained", "candidate"][arm],
    revision,
    available: !absent,
    nativeReceipts: requests,
  };
  if (absent) return { ...out, absent };
  out.code = result.code ?? null;
  out.output = result.output ?? null;
  // Across ten full studies, several early original controls used 17.x; only
  // a source-identical release/revision can reproduce an original outcome.
  for (const [label, v] of Object.entries(identity.revisions)) {
    if (v !== revision || arm === 4) continue;
    const expected = original.get(item.id + "/" + label);
    assert.deepEqual(out.output, expected.result.output ?? null, item.id);
    assert.deepEqual(out.code, expected.result.code ?? null, item.id);
    assert.deepEqual(
      requests,
      expected.dispatches.map((d) => d.physical),
      item.id,
    );
  }
  return out;
}
const output = [];
for (const item of cases) {
  const titles = new Map([
    ["brief", "Workshop brief"],
    ...item.sources.map((s) => [s.id, s.title ?? s.id]),
    ["request-" + item.id, "Original request"],
  ]);
  for (const a of [0, 1, 2, 3, 4]) output.push(await observe(a, item, titles));
}
writeFileSync(
  destination,
  output.map((r) => JSON.stringify(r) + "\n").join(""),
  { flag: "wx" },
);
