import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { interpret } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { freshContext } from "./protocol.mjs";
import { scoreStudy, readReceipts, sha } from "./score.mjs";

function reconstructError(errorClass) {
  if (errorClass === "timeout")
    return new DOMException("Recorded timeout.", "TimeoutError");
  const e = Error("Recorded provider error.");
  if (/^http_\d{3}$/.test(errorClass)) e.status = Number(errorClass.slice(5));
  return e;
}
// Inject only recorded replies. Any change in the prompts or returned domain
// objects causes a failure, even if the final number of correct cases agrees.
export async function replayStudy(receipts) {
  scoreStudy(receipts);
  let calls = 0;
  for (const t of receipts) {
    const dispatched = [];
    const result = await interpret(
      {
        model: t.model,
        supportsReadbacks: true,
        checkInput: checkBindingInput,
        async reserve() {
          if (
            t.code === "quota_exhausted" &&
            dispatched.length === t.physical.length
          )
            throw Error(t.reason);
        },
        async run(system, body) {
          const item = t.physical[dispatched.length];
          assert(item);
          dispatched.push(sha(bindingInput(system, body)));
          if (item.errorClass) throw reconstructError(item.errorClass);
          return { text: item.rawText, usage: item.usage };
        },
      },
      "transfer-evaluation",
      "study-operator",
      freshContext(t.id),
      t.promptRevision,
    );
    assert.deepEqual(
      dispatched,
      t.physical.map((p) => p.inputSha256),
    );
    assert.deepEqual(result.output, t.output);
    assert.equal(result.code, t.code);
    assert.equal(result.reason, t.reason);
    const evidence = (attempts) =>
      JSON.parse(
        JSON.stringify(attempts.map(({ time, latencyMs, ...data }) => data)),
      );
    assert.deepEqual(evidence(result.attempts), evidence(t.attempts));
    calls += dispatched.length;
  }
  return {
    receipts: receipts.length,
    physicalPromptsAndResponsesReplayed: calls,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert.equal(
    process.argv.length,
    3,
    "Supply the path to the receipt NDJSON.",
  );
  console.log(
    JSON.stringify(await replayStudy(readReceipts(process.argv[2])), null, 2),
  );
}
