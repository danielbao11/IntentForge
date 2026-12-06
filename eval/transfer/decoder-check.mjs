// Paired decoding of one saved model response. These are offline outcomes,
// separate from physical provider receipts and independent live arm scores.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { interpret } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { freshContext, primarySchedule, revisions } from "./protocol.mjs";
import { gradeOutput, readReceipts, scoreStudy, sha } from "./score.mjs";

async function decodeFirst(receipt, arm, run = interpret) {
  const original = receipt.physical[0];
  let reservations = 0;
  let inputDigest;
  const provider = {
    model: receipt.model,
    supportsReadbacks: true,
    checkInput: checkBindingInput,
    async reserve() {
      if (++reservations > 1)
        throw Error("An unrecorded repair would be required.");
    },
    async run(system, body) {
      inputDigest = sha(bindingInput(system, body));
      return { text: original.rawText, usage: original.usage };
    },
  };
  const decoded = await run(
    provider,
    "transfer-evaluation",
    "study-operator",
    freshContext(receipt.id),
    revisions[arm],
  );
  return {
    inputDigest,
    needsRepair: reservations > 1,
    code: decoded.code ?? null,
    ...gradeOutput(receipt.id, decoded.output),
  };
}
export async function decoderCheck(receipts, run = interpret) {
  scoreStudy(receipts);
  const rows = [];
  for (const { id, arm: sourceArm } of primarySchedule) {
    const t = receipts.find((r) => r.id === id && r.arm === sourceArm),
      evidence = t?.physical[0];
    const row = { id, sourceArm };
    if (!t) row.status = "missing_slot";
    else if (!evidence) row.status = "no_dispatch";
    else if (evidence.errorClass) row.status = "provider_error";
    else {
      const [previous, candidate] = await Promise.all(
        ["previous", "candidate"].map((arm) => decodeFirst(t, arm, run)),
      );
      const inputMatches =
        previous.inputDigest === evidence.inputSha256 &&
        candidate.inputDigest === evidence.inputSha256;
      if (!inputMatches) row.status = "different_prompt";
      else if (previous.needsRepair || candidate.needsRepair)
        row.status = "unobserved_repair";
      else {
        row.status = "assessed";
        row.previous = previous;
        row.candidate = candidate;
        row.outcome = previous.exactTask
          ? candidate.exactTask
            ? "both"
            : "previousOnly"
          : candidate.exactTask
            ? "candidateOnly"
            : "neither";
      }
    }
    rows.push(row);
  }
  const summary = ["previous", "candidate"].map((sourceArm) => {
    const selected = rows.filter((r) => r.sourceArm === sourceArm);
    const n = (key) =>
      selected.filter((r) => r.status === key || r.outcome === key).length;
    return {
      sourceArm,
      scheduled: selected.length,
      assessed: n("assessed"),
      missingSlot: n("missing_slot"),
      noDispatch: n("no_dispatch"),
      providerError: n("provider_error"),
      differentPrompt: n("different_prompt"),
      unobservedRepair: n("unobserved_repair"),
      both: n("both"),
      candidateOnly: n("candidateOnly"),
      previousOnly: n("previousOnly"),
      neither: n("neither"),
    };
  });
  return {
    method:
      "offline decoding of the originally recorded first provider response",
    newPhysicalCalls: 0,
    summary,
    rows,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert.equal(process.argv.length, 3, "Supply a receipt NDJSON file.");
  console.log(
    JSON.stringify(await decoderCheck(readReceipts(process.argv[2])), null, 2),
  );
}
