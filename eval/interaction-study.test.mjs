import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { expectations } from "./interaction-study.mjs";
import { makeHarness } from "./runner.mjs";

const rows = JSON.parse(
  readFileSync(new URL("./cases/consistency.json", import.meta.url)),
).cases;
const flagship = rows.find((c) => c.id === "flagship").input;

test("classify a failure as an interaction only when both effective edits can pass alone", () => {
  assert.equal(expectations(flagship).eligibility, "eligible");
  const changed = structuredClone(flagship);
  changed.proposals[0].ops[0].value = changed.spec.freePlaces;
  assert.equal(expectations(changed).eligibility, "unchanged-value");
  changed.proposals[0].ops[0].value = flagship.proposals[0].ops[0].value;
  changed.proposals[1].ops[0].value = 90000;
  const result = expectations(changed);
  assert.deepEqual(
    result.individual.map((p) => p.outcome),
    ["accept", "rule-failure"],
  );
  assert.equal(result.joint.outcome, "rule-failure");
  assert.equal(result.eligibility, "individual-invalid");
});

test("both arms exercise a stored head that can advance independently of candidate and author", () => {
  const input = rows.find((c) => c.id === "access-alone").input;
  for (const mode of ["structural", "full"]) {
    const arm = makeHarness(mode);
    try {
      assert.equal(
        arm.execute(input, "owner", input.head + 1).outcome,
        "structural",
      );
      assert.equal(
        arm.execute(input, "reader", input.head).outcome,
        "structural",
      );
      assert.equal(arm.count(), 0);
      assert.equal(arm.execute(input, "owner", input.head).outcome, "accept");
      assert.equal(arm.count(), 1);
    } finally {
      arm.close();
    }
  }
});
