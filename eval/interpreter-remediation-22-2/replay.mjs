// Run the interpreter through the same model interface using archived native
// responses. No network client exists in this provider.
import assert from "node:assert/strict";
import { writeFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";

const [source, dataset, resultFile, ...studyArgs] = process.argv
  .slice(2)
  .map((p, i) => (i < 3 ? resolve(p) : p));
const from = (path, file) => import(pathToFileURL(join(path, file)));
const { readJson, rows, digest, nativeReply } = await from(
  dataset,
  "eval/interpreter-resolution-300/study.mjs",
);
const { bindingInput, checkBindingInput } = await from(
  dataset,
  "worker/model-input.ts",
);
const { defineProtocol } = await from(
  dataset,
  "eval/matched-pricing/protocol.mjs",
);
const engine = await from(source, "server/ai.ts");
const name=studyArgs[0] ?? "interpreter-transfer-720";
const archive=join(dataset,"eval",name);
const original=readJson(archive,"identity.json").revisions;
const checkOriginal=name==="interpreter-transfer-720"||name==="interpreter-confirmation-600";
const revisions=[...new Set([...(checkOriginal?[original.previous,original.candidate]:[]),"workshop-interpreter/18.1","workshop-interpreter/22.1","workshop-interpreter/22.2"])];
if(checkOriginal){
 const resultHashes=readJson(archive,"result-hashes.json");
 for(const [name,hash] of Object.entries({...readJson(archive,"manifest.json").hashes,...resultHashes})){
   assert.equal(createHash("sha256").update(readFileSync(join(archive,name))).digest("hex"),hash,name);
 }
}
const identity = readJson(archive, "identity.json");
const cases = readJson(archive, "inputs.json");
const study = defineProtocol(
  cases,
  "independent-workshop-release",
  "18.1",
  original.candidate.split("/").at(-1),
);
const key = (id, index, bodyHash) => [id, index, bodyHash].join("/");
const replies = new Map(
  rows(archive, "physical-responses.ndjson").map((r) => [
    key(r.caseId, r.idx, r.bodyHash),
    r,
  ]),
);
const observed = new Map(
  rows(archive, "outcomes.ndjson").map((r) => [r.id + "/" + r.arm, r]),
);
assert.equal(observed.size, 2 * cases.length);
const output = [];
for (const item of cases) {
  const titles = new Map([
    ["brief", "Workshop brief"],
    ...item.sources.map((s) => [s.id, s.title ?? s.id]),
    ["request-" + item.id, "Original request"],
  ]);
  for (const [i, revision] of revisions.entries()) {
    const ctx = study.freshContext(item.id);
    ctx.sources = ctx.sources.map(({ id, version, text }) => ({
      id,
      version,
      text,
    }));
    let reserved = false;
    const matched = [];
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
        assert.ok(saved, "Unmatched native call " + item.id + " " + revision);
        assert.deepEqual(saved.body, body);
        matched.push(saved.id);
        return nativeReply(saved.raw, identity.model);
      },
    };
    const result = await engine.interpret(
      provider,
      study.room,
      "independent-synthetic-editor",
      ctx,
      revision,
      titles,
    );
    assert(
      !reserved && !["quota_exhausted", "provider_error"].includes(result.code),
      item.id,
    );
    if (checkOriginal && i < 2) {
      const record = observed.get(item.id + "/" + ["previous", "candidate"][i]);
      assert.deepEqual(result.output, record.result.output, item.id);
      assert.deepEqual(result.code, record.result.code, item.id);
      assert.deepEqual(
        matched,
        record.dispatches.map((d) => d.physical),
        item.id,
      );
    }
    output.push({
      id: item.id,
      revision,
      code: result.code ?? null,
      output: result.output ?? null,
      nativeReceipts: matched,
    });
  }
}
writeFileSync(
  resultFile,
  output.map((r) => JSON.stringify(r) + "\n").join(""),
  { flag: "wx" },
);
