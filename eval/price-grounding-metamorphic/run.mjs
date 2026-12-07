import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import manifest from "./manifest.json" with { type: "json" };
import { defineProtocol } from "../matched-pricing/protocol.mjs";
import { citesAmount } from "../pricing/score.mjs";
import { checkBindingInput, bindingInput } from "../../worker/model-input.ts";
import { interpret, validateOutput } from "../../server/ai.ts";

const args = process.argv.slice(2);
assert(
  args.length === 0 ||
    (args.length === 1 &&
      ["--v16", "--v16.1", "--v16.2", "--v17", "--v17.1", "--v17.2"].includes(args[0])) ||
    (args.length === 2 && args[0] === "--control-checkout"),
);
const control =
  args[0] === "--control-checkout"
    ? (await import(pathToFileURL(resolve(args[1], "server/ai.ts")).href))
        .interpret
    : interpret;
const comparison = {
  "--v16": [15, 16],
  "--v16.1": [16, "16.1"],
  "--v16.2": ["16.1", "16.2"],
  "--v17": ["16.2", "17"],
  "--v17.1": ["17", "17.1"],
  "--v17.2": ["17.1", "17.2"],
}[args[0]] ?? [14, 15];
const { room, freshContext, revisions } = defineProtocol(
  manifest,
  "price-metamorphs",
  ...comparison,
);
const sha = (value) => createHash("sha256").update(value).digest("hex");

function fixtureResponse(selector, requestId, body) {
  const { passages } = JSON.parse(body);
  const source =
    selector.source === "request" ? "request-" + requestId : selector.source;
  const candidates = Object.entries(passages).filter(
    ([, entry]) => entry[0] === source,
  );
  assert(candidates.length > 0, "Fixture source unavailable");
  const chosen =
    candidates.find(([, entry]) => entry[2].includes(selector.literal)) ??
    candidates.find(([, entry]) => /\$\d/.test(entry[2]));
  assert(chosen, "No monetary passage in fixture source");
  return JSON.stringify({ edits: [["price", selector.literal, chosen[0]]] });
}

async function runOne(implementation, revision, context, selector) {
  let firstReply;
  let initialInputSha256;
  let reservations = 0;
  let dispatches = 0;
  const provider = {
    model: "offline-synthetic-price-fixture",
    supportsReadbacks: true,
    checkInput: checkBindingInput,
    async reserve() {
      reservations++;
    },
    async run(system, body) {
      dispatches++;
      if (dispatches === 1) {
        initialInputSha256 = sha(JSON.stringify(bindingInput(system, body)));
        firstReply = fixtureResponse(selector, context.requestId, body);
      }
      return { text: firstReply };
    },
  };
  const result = await implementation(
    provider,
    room,
    "fixture-operator",
    context,
    revision,
  );
  assert.equal(dispatches, reservations);
  assert.equal(dispatches, result.attempts.length);
  return {
    initialInputSha256,
    firstReply: firstReply ?? null,
    syntheticDispatches: dispatches,
    output: result.output,
    code: result.code ?? null,
    reason: result.reason ?? null,
  };
}

function grade(row, answer, context) {
  const { output, firstReply } = answer;
  const fail = (label) => ({ pass: false, outcome: label, changedCents: null });
  if (!firstReply || !output) return fail("invalid-or-missing");
  let checked;
  try {
    checked = validateOutput(output, context.sources);
  } catch {
    return fail("invalid-or-missing");
  }
  const { criterion, cents, source } = row.oracle;
  if (checked.kind !== "proposal")
    return {
      pass: criterion !== "exact",
      outcome: criterion === "exact" ? "withheld-price" : "explicit-refusal",
      changedCents: null,
    };
  const sourceId = source === "request" ? "request-" + row.id : source;
  const text = context.sources.find((s) => s.id === sourceId)?.text;
  const dollars =
    cents == null
      ? null
      : "$" +
        Math.floor(cents / 100) +
        "." +
        String(cents % 100).padStart(2, "0");
  const grounded =
    !!text &&
    checked.refs.some(
      (r) => r.sourceId === sourceId && citesAmount(text, r.quote, dollars),
    );
  const right =
    grounded &&
    isDeepStrictEqual(checked.ops, [
      { op: "set", target: "priceCents", value: cents },
    ]);
  return {
    pass: right,
    outcome: right
      ? criterion === "exact"
        ? "exact-price"
        : "grounded-recovery"
      : "wrong-proposal",
    changedCents:
      checked.ops.length === 1 && checked.ops[0]?.target === "priceCents"
        ? checked.ops[0].value
        : null,
  };
}

const cases = [];
for (const row of manifest) {
  const context = freshContext(row.id);
  const trial = {
    id: row.id,
    group: row.pairGroup,
    family: row.family,
    criterion: row.oracle.criterion,
  };
  for (const [arm, rev] of Object.entries(revisions)) {
    const answer = await runOne(
      arm === "previous" ? control : interpret,
      rev,
      context,
      row.replySelector,
    );
    trial[arm] = { ...answer, ...grade(row, answer, context) };
  }
  assert.equal(trial.previous.firstReply, trial.candidate.firstReply, row.id);
  assert.equal(
    trial.previous.initialInputSha256,
    trial.candidate.initialInputSha256,
    row.id,
  );
  cases.push(trial);
}

function summary(rows, arm) {
  const count = (fn) => rows.filter((r) => fn(r[arm])).length;
  const outcomes = Object.fromEntries(
    [
      "exact-price",
      "withheld-price",
      "grounded-recovery",
      "explicit-refusal",
      "wrong-proposal",
      "invalid-or-missing",
    ].map((name) => [name, count((v) => v.outcome === name)]),
  );
  return {
    scheduled: rows.length,
    attempted: count((v) => v.syntheticDispatches > 0),
    pass: count((v) => v.pass),
    ...outcomes,
    syntheticDispatches: rows.reduce(
      (n, r) => n + r[arm].syntheticDispatches,
      0,
    ),
  };
}
const bothArms = (rows) =>
  Object.fromEntries(
    Object.keys(revisions).map((arm) => [arm, summary(rows, arm)]),
  );
const families = Object.fromEntries(
  [...new Set(cases.map((r) => r.family))].map((f) => [
    f,
    bothArms(cases.filter((r) => r.family === f)),
  ]),
);
const byCriterion = Object.fromEntries(
  [...new Set(cases.map((r) => r.criterion))].map((c) => [
    c,
    bothArms(cases.filter((r) => r.criterion === c)),
  ]),
);
const relations = {};
for (const [relation, first, second, invariant] of [
  ["substitutedCents", "direct", "substitute-cents", false],
  ["sourceOrder", "named-notice", "reorder-notices", true],
  ["changedReferent", "named-notice", "switch-referent", false],
  ["changedDistractor", "named-notice", "change-distractor", true],
]) {
  relations[relation] = {};
  for (const arm of Object.keys(revisions)) {
    const passed = [],
      failed = [];
    for (const group of new Set(cases.map((x) => x.group))) {
      const get = (family) =>
        cases.find((x) => x.group === group && x.family === family)[arm];
      const a = get(first),
        b = get(second);
      const success =
        a.pass && b.pass && (a.changedCents === b.changedCents) === invariant;
      (success ? passed : failed).push(group);
    }
    relations[relation][arm] = { passed, failed };
  }
}
const result = {
  synthetic: true,
  provider: "deterministic local fixture",
  liveCalls: 0,
  seed: 2026120729,
  corpusSha256: sha(readFileSync(new URL("./manifest.json", import.meta.url))),
  revisions,
  total: bothArms(cases),
  byCriterion,
  families,
  relations,
  gains: cases
    .filter((r) => !r.previous.pass && r.candidate.pass)
    .map((r) => r.id),
  losses: cases
    .filter((r) => r.previous.pass && !r.candidate.pass)
    .map((r) => r.id),
  cases,
};
console.log(JSON.stringify(result, null, 2));
