import fs from "node:fs";
import assert from "node:assert/strict";
import { check } from "../packages/semantic-engine/index.ts";
import { generated, makeHarness } from "./runner.mjs";
import { oracle } from "./oracle.mjs";
const id = process.argv[2];
const hand = JSON.parse(
  fs.readFileSync(new URL("./cases/consistency.json", import.meta.url)),
).cases;
let row = hand.find((c) => c.id === id);
if (!row && /^seed-\d+-\d+$/.test(id ?? "")) {
  const [, seed, step] = id.split("-").map(Number);
  const manifest = JSON.parse(
    fs.readFileSync(new URL("./cases/schedules.json", import.meta.url)),
  );
  if (manifest.seeds.includes(seed) && step >= 1 && step <= manifest.perSeed)
    row = generated(seed, step, hand.find((c) => c.id === "flagship").input).at(
      -1,
    );
}
assert.ok(
  row,
  "Use a hand-case ID or a generated ID from results/measured.json.",
);
const baseline = makeHarness("structural"),
  full = makeHarness("full");
try {
  const expected = oracle(row.input),
    observed = full.execute(row.input);
  const witness =
    expected.outcome === "structural" ? null : check(row.input).witness;
  console.log(
    JSON.stringify(
      {
        id,
        input: row.input,
        expected,
        structural: baseline.execute(row.input),
        full: observed,
        witness,
      },
      null,
      2,
    ),
  );
} finally {
  baseline.close();
  full.close();
}
