import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import cases from "./inputs.json" with { type: "json" };
import { defineProtocol } from "../matched-pricing/protocol.mjs";
import { interpret } from "../../server/ai.ts";
import { checkBindingInput, bindingInput } from "../../worker/model-input.ts";
import { frozenModel } from "../language-context.mjs";

export const {
  room,
  revisions,
  freshContext,
  freshIds,
  primarySchedule: preferredSchedule,
} = defineProtocol(cases, "price-transfer-17-evaluation", "16.2", 17);
export const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

// Inspect the actual production decision boundary without granting a reservation.
export async function firstStep(ctx, revision, implementation = interpret) {
  let observed = null,
    reservations = 0;
  const result = await implementation(
    {
      model: frozenModel,
      supportsReadbacks: true,
      checkInput(system, body) {
        checkBindingInput(system, body);
        observed = digest(bindingInput(system, body));
      },
      async reserve() {
        reservations++;
        throw Error("Offline input observation.");
      },
      async run() {
        throw Error("Preflight attempted inference.");
      },
    },
    room,
    "study-operator",
    ctx,
    revision,
  );
  if (reservations) {
    assert.equal(reservations, 1);
    assert(observed);
    assert.equal(result.attempts.length, 0);
    return { inputHash: observed, deterministic: null };
  }
  assert.equal(result.attempts.length, 0);
  assert(result.output, "Unexpected rejection before model or outcome");
  return {
    inputHash: null,
    deterministic: { output: result.output, code: result.code ?? null },
  };
}
export function chooseOrigin(preferred, steps) {
  const { previous, candidate } = steps;
  if (previous.inputHash && candidate.inputHash)
    assert.equal(
      previous.inputHash,
      candidate.inputHash,
      "Cannot share different provider inputs",
    );
  const other = preferred === "candidate" ? "previous" : "candidate";
  return steps[preferred].inputHash
    ? preferred
    : steps[other].inputHash
      ? other
      : preferred;
}
export async function plan(
  previousImpl = interpret,
  candidateImpl = interpret,
) {
  const inputAudit = [],
    schedule = [];
  for (const { id, arm: preferred } of preferredSchedule) {
    const ctx = freshContext(id);
    const steps = {
      previous: await firstStep(ctx, revisions.previous, previousImpl),
      candidate: await firstStep(ctx, revisions.candidate, candidateImpl),
    };
    const arm = chooseOrigin(preferred, steps);
    schedule.push({ id, arm });
    inputAudit.push({
      id,
      preferred,
      withinByteLimit: true,
      previous: steps.previous.inputHash,
      candidate: steps.candidate.inputHash,
      deterministic: {
        previous: steps.previous.deterministic,
        candidate: steps.candidate.deterministic,
      },
    });
  }
  return { inputAudit, schedule };
}
