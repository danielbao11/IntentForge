// The previous transfer set is disclosed development evidence for revision 11.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { interpret } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { freshContext } from "../transfer/protocol.mjs";
import {
  gradeOutput,
  readReceipts,
  scoreStudy,
  sha,
} from "../transfer/score.mjs";

const file = fileURLToPath(
  new URL("../transfer/results/receipts.ndjson", import.meta.url),
);
const receipts = readReceipts(file);
scoreStudy(receipts);
const rows = [];
for (const receipt of receipts.filter((row) => row.arm === "candidate")) {
  assert.equal(receipt.promptRevision, "workshop-interpreter/10");
  assert.equal(receipt.physical.length, 1);
  const [physical] = receipt.physical;
  assert.equal(typeof physical.rawText, "string");
  const inputs = [];
  let reservations = 0;
  const provider = {
    model: receipt.model,
    supportsReadbacks: true,
    checkInput: checkBindingInput,
    async reserve() {
      if (++reservations > 1) throw Error("No recorded repair exists.");
    },
    async run(system, body) {
      inputs.push(sha(bindingInput(system, body)));
      return { text: physical.rawText, usage: physical.usage };
    },
  };
  const decoded = await interpret(
    provider,
    "transfer-evaluation",
    "study-operator",
    freshContext(receipt.id),
    "workshop-interpreter/11",
  );
  assert.deepEqual(inputs, [physical.inputSha256], receipt.id);
  assert.equal(reservations, 1, receipt.id);
  const previous = gradeOutput(receipt.id, receipt.output);
  const candidate = gradeOutput(receipt.id, decoded.output);
  rows.push({ id: receipt.id, previous, candidate, output: decoded.output });
}
assert.equal(rows.length, 12);
const result = {
  corpus: "previously disclosed transfer set",
  liveCalls: 0,
  before: rows.filter((r) => r.previous.exactTask).length,
  after: rows.filter((r) => r.candidate.exactTask).length,
  rows,
};
console.log(JSON.stringify(result, null, 2));
