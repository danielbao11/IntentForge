/** Inspect the original native reply through one isolated revision. No network provider. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const [repository, runtime, revision] = process.argv.slice(2);
const load = (root, name) => import(pathToFileURL(resolve(root, name)));
const { freshContext, room } = await load(repository, "eval/transfer/protocol.mjs");
const { sha } = await load(repository, "eval/transfer/score.mjs");
const rows = readFileSync(resolve(repository, "eval/transfer/results/receipts.ndjson"),"utf8").trim().split("\n").map(JSON.parse);
const matching = rows.filter(r => r.id==="t05" && r.arm==="candidate");
assert.equal(matching.length,1);
const [receipt]=matching;
const ctx=freshContext(receipt.id);
const engine=await load(runtime,"server/ai.ts");
const binding=await load(runtime,"worker/model-input.ts");
let index=0, pending=false;
const provider={
  model:receipt.model, supportsReadbacks:true, checkInput:binding.checkBindingInput,
  async reserve(){assert.equal(pending,false);pending=true;},
  async run(system,user){
    assert(pending);pending=false;
    const row=receipt.physical[index++];
    assert.equal(row.physicalIndex,index);
    assert.equal(sha(binding.bindingInput(system,user)),row.inputSha256);
    return {text:row.rawText,usage:row.usage};
  },
};
const result=await engine.interpret(provider,room,"study-operator",ctx,revision);
assert.equal(pending,false);
console.log(JSON.stringify({id:receipt.id,revision,request:ctx.request,code:result.code,output:result.output,replayedNative:index}));
