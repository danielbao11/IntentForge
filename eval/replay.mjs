import fs from "node:fs";
import assert from "node:assert/strict";
import {
  check,
  checkerVersion,
  canonical,
} from "../packages/semantic-engine/index.ts";
if (process.argv.length > 3) {
  console.error(
    "Pass a single witness file. Usage: npm run replay -- [file.json]",
  );
  process.exit(1);
}
const file =
  process.argv[2] ??
  new URL("./counterexamples/flagship.json", import.meta.url);
const fixture = JSON.parse(fs.readFileSync(file, "utf8"));
const legacy = fixture.format === "intentforge-counterexample/v1";
assert.ok(
  legacy ||
    fixture.format === "intentforge-counterexample/v2" ||
    fixture.format === "intentforge-counterexample/v3",
  "Unsupported fixture format.",
);
const { base, individual, candidate, witness, evidence } = check(fixture.input);
assert.equal(
  fixture.format === "intentforge-counterexample/v3",
  witness.checkerVersion === checkerVersion,
  "The fixture header and witness contract disagree.",
);
const expected = { ...fixture.expected };
if (!legacy) {
  assert.deepEqual(
    evidence.sourceVersions,
    expected.sourceVersions,
    "Replay disagrees with the expected source versions.",
  );
  delete expected.sourceVersions;
}
assert.equal(
  canonical({ base, individual, candidate, witness }),
  canonical(expected),
  "Replay disagrees with the fixture.",
);
const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
console.table(
  [
    ["Accepted", base],
    ...individual.map((i) => [i.proposalId, i]),
    ["Combined", witness],
  ].map(([view, w]) => ({
    view,
    paidSeats: w.paidAllocation,
    revenue: dollars.format(w.revenueCents / 100),
    expense: dollars.format(w.expenseCents / 100),
    balance: dollars.format(w.balanceCents / 100),
    checks: w.ok ? "Pass" : "Needs decision",
  })),
);
console.log(witness.assumptions);
if (legacy) {
  console.log("Legacy fixture. It records the source versions used as input.");
} else {
  console.log(
    "Verified source versions:",
    Object.entries(evidence.sourceVersions)
      .map(([id, version]) => id + "@" + version)
      .join(", "),
  );
}
console.log(`Verified ${fixture.format} with ${witness.checkerVersion}.`);
