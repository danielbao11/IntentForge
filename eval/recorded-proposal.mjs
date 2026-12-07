// Deterministic cross-release replay. Changed provider inputs have no matched observation.
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { interpret, validateOutput } from "../server/ai.ts";
import { bindingInput, checkBindingInput } from "../worker/model-input.ts";
import { sha } from "./transfer/score.mjs";
import { grade as gradePricing } from "./pricing/score.mjs";
import { grade as gradeConfirmation } from "./price-confirmation/score.mjs";
export async function replayRecorded(receipt, ctx, room, revision) {
  let attempts = 0,
    reservations = 0,
    unmatched = false;
  const replay = await interpret(
    {
      model: receipt.model,
      supportsReadbacks: true,
      checkInput: checkBindingInput,
      async reserve() {
        reservations++;
      },
      async run(system, body) {
        const observed = receipt.physical[attempts++];
        if (
          !observed ||
          sha(bindingInput(system, body)) !== observed.inputSha256
        ) {
          unmatched = true;
          throw Error("No archived response to this prompt.");
        }
        assert.equal(typeof observed.rawText, "string");
        return { text: observed.rawText, usage: observed.usage };
      },
    },
    room,
    "study-operator",
    ctx,
    revision,
  );
  return {
    output: unmatched ? null : replay.output,
    unmatched,
    reservations,
    code: replay.code ?? null,
    recordedRepliesRead: attempts,
  };
}

export function score(name, ctx, gold, output) {
  if (name === "pricing" || name === "price-confirmation") {
    const grade = name === "pricing" ? gradePricing : gradeConfirmation;
    const r = grade(gold.id, output);
    return { kind: r.observedKind, exact: r.exact, source: r.correctSource };
  }
  const checked = output && validateOutput(output, ctx.sources);
  let op =
    checked?.kind === "proposal" && checked.ops.length === 1
      ? checked.ops[0]
      : null;
  if (op?.op === "addField") {
    const { id, label, options, ...field } = op.field;
    op = {
      op: "addField",
      field: {
        ...field,
        label: label.trim(),
        options: options.map((v) => v.trim()),
      },
    };
  }
  const evidence = gold.evidence;
  const expectedId =
    evidence?.sourceId === "request"
      ? "request-" + gold.id
      : evidence?.sourceId;
  return {
    kind: checked?.kind ?? null,
    exact:
      checked?.kind === gold.kind &&
      (gold.kind !== "proposal" || isDeepStrictEqual(op, gold.op)),
    source: evidence
      ? (checked?.refs ?? []).some(
          (r) =>
            r.sourceId === expectedId &&
            evidence.terms.every((t) =>
              r.quote.toLowerCase().includes(t.toLowerCase()),
            ),
        )
      : null,
  };
}
