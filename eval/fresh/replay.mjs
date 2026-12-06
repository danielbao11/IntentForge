// Reconstruct the exact two-message model input and then replay the captured
// provider response through its interpreter revision. This process is offline.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { interpret } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { freshContext } from "./protocol.mjs";
import { scoreStudy } from "./score.mjs";

function observedAttempt(attempt) {
  const { time, latencyMs, ...observed } = attempt;
  return JSON.parse(JSON.stringify(observed));
}

export async function replayStudy(receipts) {
  const score = scoreStudy(receipts);
  let calls = 0;
  for (const trial of receipts) {
    let sent = 0;
    const inputDigests = [];
    const provider = {
      model: trial.model,
      supportsReadbacks: true,
      checkInput: checkBindingInput,
      async reserve() {
        if (trial.code === "quota_exhausted" && sent === trial.physical.length)
          throw Error(trial.reason);
      },
      async run(system, body) {
        const slot = trial.physical[sent++];
        assert(slot, "Interpreter requested an unrecorded model call.");
        const digest = createHash("sha256")
          .update(JSON.stringify(bindingInput(system, body)))
          .digest("hex");
        inputDigests.push(digest);
        if (slot.errorClass === "timeout")
          throw new DOMException("Recorded provider timeout.", "TimeoutError");
        if (slot.errorClass) {
          const e = Error("Recorded provider failure.");
          if (/^http_\d{3}$/.test(slot.errorClass))
            e.status = Number(slot.errorClass.slice(5));
          throw e;
        }
        return { text: slot.rawText, usage: slot.usage };
      },
    };
    const replayed = await interpret(
      provider,
      "fresh-evaluation",
      "study-operator",
      freshContext(trial.id),
      trial.promptRevision,
    );
    assert.equal(sent, trial.physical.length);
    assert.deepEqual(
      inputDigests,
      trial.physical.map((p) => p.inputSha256),
    );
    assert.deepEqual(
      replayed.output,
      trial.output,
      trial.id + " " + trial.arm + " decoded output",
    );
    assert.equal(replayed.code, trial.code);
    assert.equal(replayed.reason, trial.reason);
    assert.deepEqual(
      replayed.attempts.map(observedAttempt),
      trial.attempts.map(observedAttempt),
    );
    calls += sent;
  }
  return {
    receipts: score.rows.length,
    physicalPromptsAndResponsesReplayed: calls,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv.length !== 3)
    throw Error("Usage: node eval/fresh/replay.mjs RECEIPTS.ndjson");
  const receipts = readFileSync(process.argv[2], "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  console.log(JSON.stringify(await replayStudy(receipts), null, 2));
}
