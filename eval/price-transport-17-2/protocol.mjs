import assert from "node:assert/strict";
import inputs from "./inputs.json" with { type: "json" };
import { defineProtocol } from "../matched-pricing/protocol.mjs";
import { chooseOrigin, firstStep } from "../price-transfer-17/protocol.mjs";
import { interpret } from "../../server/ai.ts";

export const { room, revisions, freshIds, freshContext, primarySchedule } =
  defineProtocol(inputs, "workshop-price-transport-evaluation", "17.1", "17.2");

export async function plan(previous = interpret, candidate = interpret) {
  const inputAudit = [];
  const schedule = [];
  assert.equal(primarySchedule.length, 64);
  for (const { id, arm: preferred } of primarySchedule) {
    const ctx = freshContext(id);
    const steps = {};
    for (const [arm, run] of Object.entries({ previous, candidate })) {
      steps[arm] = await firstStep(ctx, revisions[arm], (p, _, who, c, r) =>
        run(p, room, who, c, r),
      );
    }
    const differentInputs = Boolean(
      steps.previous.inputHash &&
        steps.candidate.inputHash &&
        steps.previous.inputHash !== steps.candidate.inputHash,
    );
    const arm = differentInputs ? preferred : chooseOrigin(preferred, steps);
    schedule.push({ id, arm });
    inputAudit.push({
      id,
      preferred,
      differentInputs,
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
