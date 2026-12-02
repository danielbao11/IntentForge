import fs from "node:fs";
import assert from "node:assert/strict";
import { check, canonical } from "../packages/semantic-engine/index.ts";
const file =
  process.argv[2] ??
  new URL("./counterexamples/flagship.json", import.meta.url);
const fixture = JSON.parse(fs.readFileSync(file, "utf8"));
assert.equal(
  fixture.format,
  "intentforge-counterexample/v1",
  "Unsupported fixture format.",
);
const { base, individual, candidate, witness } = check(fixture.input);
assert.equal(
  canonical({ base, individual, candidate, witness }),
  canonical(fixture.expected),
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
console.log(`Verified ${fixture.format} with ${witness.checkerVersion}.`);
