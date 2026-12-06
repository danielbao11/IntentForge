// Run both releases on the exact previously observed reply for each disclosed task.
// No live provider is imported. A missing or differently prompted reply earns no credit.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { interpret, validateOutput } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { readReceipts, sha } from "../transfer/score.mjs";
import { freshContext as firstContext } from "../fresh/protocol.mjs";
import { freshContext as transferContext } from "../transfer/protocol.mjs";
import { freshContext as priceContext } from "./protocol.mjs";
import { grade as gradePrice } from "./score.mjs";
import { freshContext as generalContext } from "../generalization/protocol.mjs";

const read = (file) =>
  JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const oldGeneral = new Map(
  read("../generalization/results/scores.json").rows.map((row) => [
    row.id,
    row.candidate,
  ]),
);
const corpora = [
  { name: "fresh", context: firstContext, count: 16 },
  { name: "transfer", context: transferContext, count: 12 },
  { name: "generalization", context: generalContext, count: 40 },
];
const args = process.argv.slice(2);
assert(
  args.length === 0 || (args.length === 1 && args[0] === "--revision=13"),
  "Expected no flags or --revision=13",
);
const revision = args.length ? "13" : "12";
if (revision === "13")
  corpora.push({ name: "pricing", context: priceContext, count: 60 });
const oldPrice =
  revision === "13"
    ? new Map(read("./results/scores.json").rows.map((r) => [r.id, r.previous]))
    : null;
const requiredPriceFixes = new Set(["g14", "g21", "g28", "g30", "g34"]);
function grade(expected, output, sources) {
  if (expected.id.startsWith("pr")) {
    const scored = gradePrice(expected.id, output);
    return {
      kind: scored.observedKind,
      exact: scored.exact,
      source: scored.correctSource,
      output,
    };
  }
  const checked = output && validateOutput(output, sources);
  let op =
    checked?.kind === "proposal" && checked.ops.length === 1
      ? checked.ops[0]
      : undefined;
  if (op?.op === "addField") {
    const { id, label, options, ...rest } = op.field;
    op = {
      op: "addField",
      field: {
        ...rest,
        label: label.trim(),
        options: options.map((s) => s.trim()),
      },
    };
  }
  const evidence = expected.evidence;
  const sourceId =
    evidence?.sourceId === "request"
      ? "request-" + expected.id
      : evidence?.sourceId;
  return {
    kind: checked?.kind ?? null,
    exact:
      checked?.kind === expected.kind &&
      (expected.kind !== "proposal" || isDeepStrictEqual(op, expected.op)),
    source: evidence
      ? (checked?.refs ?? []).some(
          (r) =>
            r.sourceId === sourceId &&
            evidence.terms.every((t) =>
              r.quote.toLowerCase().includes(t.toLowerCase()),
            ),
        )
      : null,
    output,
  };
}
async function replay(row, context, room, revision) {
  let dispatched = 0,
    missing = false;
  const decoded = await interpret(
    {
      model: row.model,
      supportsReadbacks: true,
      checkInput: checkBindingInput,
      async reserve() {},
      async run(system, body) {
        const p = row.physical[dispatched++];
        if (!p || sha(bindingInput(system, body)) !== p.inputSha256) {
          missing = true;
          throw Error("No such recorded input.");
        }
        assert.equal(typeof p.rawText, "string");
        return { text: p.rawText, usage: p.usage };
      },
    },
    room,
    "study-operator",
    context,
    revision,
  );
  assert(
    !missing && dispatched === row.physical.length,
    "Input or repair diverged on " + row.id + " " + revision,
  );
  return decoded.output;
}
const studies = [];
for (const { name, context, count } of corpora) {
  const enabled = read("../" + name + "/expected.json");
  // The most recent study alternated the caller. The other two have one
  // dedicated candidate-arm observation per request, selected before scoring.
  const replies = readReceipts(
    new URL("../" + name + "/results/receipts.ndjson", import.meta.url),
  ).filter(
    (row) =>
      name === "generalization" ||
      name === "pricing" ||
      row.arm === "candidate",
  );
  assert.equal(replies.length, count);
  assert.equal(new Set(replies.map((r) => r.id)).size, count);
  const rows = [];
  for (const trial of replies) {
    const request = context(trial.id),
      gold = enabled.find((x) => x.id === trial.id);
    const [previous, candidate] = await Promise.all(
      ["11", revision].map(async (rev) =>
        grade(
          gold,
          await replay(
            trial,
            request,
            name + "-evaluation",
            "workshop-interpreter/" + rev,
          ),
          request.sources,
        ),
      ),
    );
    if (name === "generalization" || name === "pricing") {
      const published = (name === "generalization" ? oldGeneral : oldPrice).get(
        trial.id,
      );
      assert.deepEqual(previous.output, published.output);
      assert.equal(previous.exact, published.exact);
      assert.equal(previous.source, published.correctSource);
    }
    rows.push({
      id: trial.id,
      expectedKind: gold.kind,
      knownPriceMiss: requiredPriceFixes.has(trial.id),
      previous,
      candidate,
    });
  }
  const totals = (arm) => ({
    exact: rows.filter((r) => r[arm].exact).length,
    incorrectProposals: rows.filter(
      (r) => r[arm].kind === "proposal" && !r[arm].exact,
    ).length,
  });
  studies.push({
    name,
    count,
    previous: totals("previous"),
    candidate: totals("candidate"),
    gains: rows
      .filter((r) => !r.previous.exact && r.candidate.exact)
      .map((r) => r.id),
    losses: rows
      .filter((r) => r.previous.exact && !r.candidate.exact)
      .map((r) => r.id),
    rows,
  });
}
const known = studies.flatMap((s) => s.rows.filter((r) => r.knownPriceMiss));
assert.equal(known.length, 5);
console.log(
  JSON.stringify(
    {
      liveCalls: 0,
      known: {
        previous: known.filter((r) => r.previous.exact).length,
        candidate: known.filter((r) => r.candidate.exact).length,
        total: known.length,
      },
      studies,
    },
    null,
    2,
  ),
);
