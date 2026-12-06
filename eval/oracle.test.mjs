import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { oracle } from "./oracle.mjs";
import { check } from "../packages/semantic-engine/index.ts";

const cases = JSON.parse(
  readFileSync(new URL("./cases/consistency.json", import.meta.url)),
).cases;
function pair(first, second) {
  const input = structuredClone(cases.find((c) => c.id === "flagship").input);
  input.proposals[0].ops = [first];
  input.proposals[1].ops = [second];
  return input;
}
test("the oracle separates a dropdown ID from the scalar capacity setting", () => {
  const input = pair(
    {
      op: "addField",
      field: {
        id: "capacity",
        kind: "select",
        label: "Experience with capacity planning",
        options: ["First time", "Returning"],
        required: false,
      },
    },
    { op: "set", target: "capacity", value: 41 },
  );
  assert.equal(check(input).witness.balanceCents, 17500);
  assert.deepEqual(oracle(input), { outcome: "accept", balanceCents: 17500 });
});
test("the oracle checks a proposed allocation in isolation even if the combination would repair it", () => {
  const input = pair(
    { op: "set", target: "freePlaces", value: 41 },
    { op: "set", target: "capacity", value: 90 },
  );
  assert.throws(() => check(input), { name: "InvalidCandidate" });
  assert.deepEqual(oracle(input), {
    outcome: "structural",
    balanceCents: null,
  });
});
