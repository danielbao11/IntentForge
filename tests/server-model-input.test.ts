import test from "node:test";
import assert from "node:assert/strict";
import {
  bindingInput,
  checkBindingInput,
  attemptReservation,
} from "../worker/model-input.ts";
import { policy } from "../server/ai.ts";

test("both application and frozen provider use plain JSON object mode at the verified model envelope", () => {
  assert.deepEqual(bindingInput("s", "{}"), {
    messages: [
      { role: "system", content: "s" },
      { role: "user", content: "{}" },
    ],
    max_tokens: 512,
    temperature: 0,
    response_format: { type: "json_object" },
  });
  assert.equal(attemptReservation, 200);
  assert.ok(((2700 + 300) * 26668 + 512 * 204805) / 1e6 < attemptReservation);
  assert.doesNotThrow(() => checkBindingInput("S", "a".repeat(2699)));
  assert.throws(() => checkBindingInput("S", "✓".repeat(900)), /byte budget/);
});

test("production prompt illustrates the three wire variants with parseable JSON", () => {
  const examples = [...policy.matchAll(/(\{"kind":.*?\})(?=[. ]|$)/g)].map(
    (match) => JSON.parse(match[1]),
  );
  assert.deepEqual(
    examples.map((row) => row.kind),
    ["proposal", "clarification", "unsupported"],
  );
  assert.equal(typeof examples[0].ops[0].value, "number");
  assert.ok(
    examples[0].refs[0].quote.includes(String(examples[0].ops[0].value)),
  );
});
