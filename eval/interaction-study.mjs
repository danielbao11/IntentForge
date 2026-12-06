import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
  check,
  portable,
  checkerVersion,
} from "../packages/semantic-engine/index.ts";
import { generated, makeHarness } from "./runner.mjs";
import { inspectWithOracle, oracle } from "./oracle.mjs";
import { gridCases } from "./interaction-grid.mjs";

const raw = (name) => readFileSync(new URL(name, import.meta.url));
const read = (name) => JSON.parse(raw(name));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

function corpus() {
  for (const line of raw("./cases/SHA256SUMS").toString().trim().split("\n")) {
    const [expected, file] = line.split("  ");
    assert.equal(sha(raw("./cases/" + file)), expected, file);
  }
  const protocol = read("./cases/interaction-protocol.json");
  const design = raw("./cases/interaction-grid.json");
  assert.equal(sha(design), protocol.gridDesignSha256);
  const grid = gridCases(JSON.parse(design));
  assert.equal(
    sha(JSON.stringify(grid)),
    protocol.expandedGridWithExpectedSha256,
  );
  const hand = read("./cases/consistency.json").cases;
  const { seeds, perSeed } = read("./cases/schedules.json");
  const flagship = hand.find((c) => c.id === "flagship").input;
  return {
    hand,
    generated: seeds.flatMap((seed) => generated(seed, perSeed, flagship)),
    grid,
  };
}

const target = (op) => (op.op === "set" ? op.target : "field." + op.field.id);
function effective(input, op) {
  if (op.op === "addField")
    return !input.spec.fields.some((f) => f.id === op.field.id);
  return input.spec[op.target] !== op.value;
}

// Evaluate each edit against the SAME original allocation, rule version and quotes.
// A price replacement belongs only to the isolated proposal that edits the price.
export function expectations(input) {
  const { decision, proposals, ...original } = input;
  assert.ok(
    !input.restoration && !input.resolution,
    "The frozen cases contain direct edits only",
  );
  const base = oracle({ ...original, proposals: [] });
  const individual = proposals.map((p) => ({
    id: p.id,
    ...oracle({
      ...original,
      proposals: [p],
      decision: p.ops.some((o) => o.op === "set" && o.target === "priceCents")
        ? decision
        : undefined,
    }),
  }));
  const joint = oracle(input);
  const eligibility = () => {
    if (decision) return "explicit-decision";
    if (proposals.length !== 2 || proposals.some((p) => p.ops.length !== 1))
      return "outside-two-single-edits";
    const ops = proposals.map((p) => p.ops[0]);
    if (target(ops[0]) === target(ops[1])) return "overlapping-targets";
    if (ops.some((op) => !effective(input, op))) return "unchanged-value";
    if (base.outcome !== "accept") return "base-invalid";
    if (individual.some((p) => p.outcome !== "accept"))
      return "individual-invalid";
    if (joint.outcome === "structural") return "structural-combination";
    return "eligible";
  };
  return { eligibility: eligibility(), base, individual, joint };
}

function verifyWitness(input, result, expected) {
  const view = (w) => ({
    outcome: w.ok ? "accept" : "rule-failure",
    balanceCents: w.balanceCents,
  });
  assert.deepEqual(view(result.base), expected.base);
  for (const individual of result.individual) {
    const { id, ...prediction } = expected.individual.find(
      (p) => p.id === individual.proposalId,
    );
    assert.deepEqual(view(individual), prediction, id);
    const proposal = input.proposals.find((p) => p.id === id);
    assert.deepEqual(individual.proposalIds, [id]);
    assert.deepEqual(individual.sourceIds, [...proposal.sourceIds].sort());
    assert.deepEqual(
      individual.affectedFields,
      proposal.ops.map(target).sort(),
    );
  }
  assert.deepEqual(view(result.witness), expected.joint);
  const ids = input.proposals.map((p) => p.id).sort();
  assert.deepEqual(result.witness.proposalIds, ids);
  assert.deepEqual(
    result.individual.map((w) => w.proposalId),
    ids,
  );
  assert.deepEqual(
    result.witness.sourceIds,
    [...new Set(input.proposals.flatMap((p) => p.sourceIds))].sort(),
  );
  assert.deepEqual(
    result.witness.affectedFields,
    input.proposals.flatMap((p) => p.ops.map(target)).sort(),
  );
  const { facts, checks } = inspectWithOracle(input);
  for (const [key, value] of Object.entries(facts))
    assert.equal(result.witness[key], value, key);
  assert.equal(result.witness.checks.length, Object.keys(checks).length);
  for (const rule of Object.values(input.rules)) {
    const observed = result.witness.checks.find((c) => c.id === rule.id);
    assert.deepEqual(observed.comparison, checks[rule.id].comparison, rule.id);
    assert.equal(observed.ok, checks[rule.id].ok, rule.id);
    assert.equal(observed.version, rule.version);
    assert.equal(observed.sourceId, rule.sourceId);
    assert.equal(observed.sourceVersion, rule.sourceVersion);
  }
  assert.deepEqual(result.evidence.sourceVersions, input.sourceVersions);
}

function observe(row, arms, family) {
  const { id, input } = row;
  const exp = expectations(input);
  if (row.expected) {
    assert.equal(exp.joint.outcome, row.expected.outcome, id);
    assert.equal(exp.joint.balanceCents, row.expected.balanceCents, id);
    if (row.expected.base !== undefined)
      assert.equal(exp.base.balanceCents, row.expected.base, id);
    if (row.expected.individual)
      assert.deepEqual(
        exp.individual.map((p) => p.balanceCents),
        row.expected.individual,
        id,
      );
  }
  function run(candidate) {
    return Object.fromEntries(
      Object.entries(arms).map(([name, h]) => {
        const before = h.count();
        const result = h.execute(candidate);
        assert.equal(
          h.count() - before,
          Number(result.outcome === "accept"),
          id + " " + name + " commit/event count",
        );
        return [name, result.outcome];
      }),
    );
  }
  const observed = run(input);
  let proof;
  if (exp.joint.outcome !== "structural") {
    proof = check(input);
    verifyWitness(input, proof, exp);
  }
  let orderChecked = false;
  if (input.proposals.length > 1) {
    const reversed = { ...input, proposals: input.proposals.toReversed() };
    assert.deepEqual(run(reversed), observed, id + " reverse-order verdicts");
    if (proof)
      assert.deepEqual(
        check(reversed),
        proof,
        id + " reverse-order witness and candidate identity",
      );
    orderChecked = true;
  }
  return {
    id,
    family,
    inputSha256: sha(JSON.stringify(input)),
    ...exp,
    ...observed,
    orderChecked,
    witnessChecked: !!proof,
  };
}

function summarize(rows) {
  const eligible = rows.filter((r) => r.eligibility === "eligible");
  const exclusions = {};
  for (const r of rows.filter((r) => r.eligibility !== "eligible"))
    exclusions[r.eligibility] = (exclusions[r.eligibility] ?? 0) + 1;
  const scored = eligible.map((r) => ({
    ...r,
    unsafe: r.joint.outcome === "rule-failure",
  }));
  const arms = {};
  for (const arm of ["structural", "full"]) {
    arms[arm] = {
      unsafeAccepts: scored.filter((r) => r.unsafe && r[arm] === "accept")
        .length,
      validAccepts: scored.filter((r) => !r.unsafe && r[arm] === "accept")
        .length,
      falseBlocks: scored.filter((r) => !r.unsafe && r[arm] !== "accept")
        .length,
    };
  }
  return {
    completed: rows.length,
    eligible: eligible.length,
    jointRuleFailures: scored.filter((r) => r.unsafe).length,
    jointValid: scored.filter((r) => !r.unsafe).length,
    ...arms,
    orderChecked: rows.filter((r) => r.orderChecked).length,
    witnessChecked: rows.filter((r) => r.witnessChecked).length,
    exclusions,
  };
}

function main(args) {
  const groups = corpus();
  if (args[0] === "--export") {
    assert.equal(args.length, 3, "Use --export CASE OUTPUT.json");
    const row = Object.values(groups)
      .flat()
      .find((r) => r.id === args[1]);
    assert.ok(row, "Unknown case ID");
    const fixture = portable(row.input);
    const expected = expectations(fixture.input);
    assert.deepEqual(expected.joint, oracle(row.input));
    verifyWitness(fixture.input, check(fixture.input), expected);
    writeFileSync(args[2], JSON.stringify(fixture, null, 2) + "\n");
    return;
  }
  assert.ok(
    args.length === 0 || (args.length === 3 && args[0] === "--output"),
    "Use --output SUMMARY.json CASES.ndjson",
  );
  const arms = {
    structural: makeHarness("structural"),
    full: makeHarness("full"),
  };
  const errors = [],
    rows = [],
    families = {};
  const authorityControls = [];
  try {
    for (const [family, cases] of Object.entries(groups)) {
      for (const row of cases) {
        try {
          const observed = observe(row, arms, family);
          rows.push(observed);
          if (
            observed.full !== observed.joint.outcome ||
            observed.structural !==
              (observed.joint.outcome === "structural"
                ? "structural"
                : "accept")
          )
            errors.push({
              id: row.id,
              error: "Unexpected arm verdict",
              expected: observed.joint.outcome,
              structural: observed.structural,
              full: observed.full,
            });
        } catch (e) {
          errors.push({ family, id: row.id, error: String(e) });
        }
      }
      families[family] = {
        attempted: cases.length,
        ...summarize(rows.filter((r) => r.family === family)),
      };
    }
    for (const id of ["flagship", "access-alone"]) {
      const input = groups.hand.find((c) => c.id === id).input;
      for (const role of ["owner", "reader"])
        for (const advance of [0, 1]) {
          const storedHead = input.head + advance;
          const result = { id, role, storedHead };
          for (const [name, arm] of Object.entries(arms)) {
            const before = arm.count();
            const observed = arm.execute(input, role, storedHead).outcome;
            const expected =
              role !== "owner" || advance
                ? "structural"
                : name === "structural"
                  ? "accept"
                  : oracle(input).outcome;
            result[name] = {
              outcome: observed,
              committedEvents: arm.count() - before,
            };
            if (
              observed !== expected ||
              result[name].committedEvents !== Number(expected === "accept")
            )
              errors.push({
                id,
                role,
                storedHead,
                arm: name,
                expected,
                observed: result[name],
              });
          }
          authorityControls.push(result);
        }
    }
  } finally {
    for (const arm of Object.values(arms)) arm.close();
  }
  const ledger = rows.map((r) => JSON.stringify(r) + "\n").join("");
  const summary = {
    format: 1,
    synthetic: true,
    checkerVersion,
    node: process.version,
    protocolSha256: sha(raw("./cases/interaction-protocol.json")),
    ledgerSha256: sha(ledger),
    families,
    authorityControls,
    errors,
  };
  if (args.length) {
    writeFileSync(args[1], JSON.stringify(summary, null, 2) + "\n");
    writeFileSync(args[2], ledger);
  }
  console.log(JSON.stringify(summary, null, 2));
  if (errors.length) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2));
