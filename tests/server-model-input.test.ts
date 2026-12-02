import test from "node:test";
import assert from "node:assert/strict";
import {
  bindingInput,
  estimatedNeurons,
  structuredResponse,
} from "../worker/model-input.ts";
import { caps } from "../packages/semantic-engine/validation.ts";

test("the deployed binding uses pinned citation IDs, closed variants and target-specific types", () => {
  const ids = ["request-synthetic-a", "budget-v2"];
  const request = bindingInput("system", "{}", ids, "json_schema");
  const format = structuredResponse(ids);
  assert.deepEqual(request.response_format, format);
  const branches = JSON.parse(JSON.stringify(format.json_schema)).anyOf;
  assert.deepEqual(
    branches.map((row: any) => row.properties.kind.enum[0]),
    ["proposal", "clarification", "unsupported"],
  );
  for (const branch of branches) {
    assert.equal(branch.additionalProperties, false);
    assert.deepEqual(branch.required, Object.keys(branch.properties));
  }
  const { ops, refs } = branches[0].properties;
  assert.deepEqual(refs.items.properties.sourceId.enum, ids);
  assert.deepEqual(
    [refs.minItems, refs.maxItems, ops.minItems, ops.maxItems],
    [1, 4, 1, 4],
  );
  const [capacity, free, price, expense, title, dropdown] = ops.items.anyOf.map(
    (op: any) => {
      assert.equal(op.additionalProperties, false);
      return op.properties;
    },
  );
  assert.deepEqual(
    [capacity.value.maximum, free.value.maximum],
    [caps.capacity, caps.freePlaces],
  );
  assert.deepEqual(
    [price.value.anyOf[0].maximum, expense.value.anyOf[0].maximum],
    [caps.priceCents, caps.expenseCents],
  );
  assert.equal(price.value.anyOf[1].type, "string");
  assert.equal(title.value.maxLength, 120);
  assert.deepEqual(dropdown.field.properties.required.enum, [false]);
  assert.deepEqual(dropdown.field.properties.kind.enum, ["select"]);
  assert.equal(dropdown.field.additionalProperties, false);
  assert.equal(request.max_tokens, 512);
  assert.equal(request.temperature, 0);
});

test("frozen provider payload stays at JSON object and production meters schema-inclusive UTF-8 bytes", () => {
  const ids = ["brief"];
  const frozen = bindingInput("S", "{}", ids, "json_object");
  assert.deepEqual(frozen, {
    messages: [
      { role: "system", content: "S" },
      { role: "user", content: "{}" },
    ],
    max_tokens: 512,
    temperature: 0,
    response_format: { type: "json_object" },
  });
  assert.deepEqual(estimatedNeurons, { json_schema: 300, json_object: 200 });
  const upper = ((6500 + 512) * 26668) / 1e6 + (512 * 204805) / 1e6;
  assert.ok(upper < estimatedNeurons.json_schema);
  assert.throws(
    () => bindingInput("S", "x".repeat(2700), ids, "json_schema"),
    /prompt exceeds/,
  );
  assert.throws(
    () => bindingInput("S", '"'.repeat(2600), ids, "json_schema"),
    /schema and prompt/,
  );
});
