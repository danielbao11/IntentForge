// Replay the 200 disclosed requests on their historical physical responses.
// A different prompt or an unobserved repair has no matched response.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { interpret, validateOutput } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { sha, readReceipts } from "../transfer/score.mjs";
import { grade as gradePricing } from "../pricing/score.mjs";
import { grade as gradeConfirmation } from "../price-confirmation/score.mjs";
import { freshContext as first } from "../fresh/protocol.mjs";
import { freshContext as transfer } from "../transfer/protocol.mjs";
import { freshContext as general } from "../generalization/protocol.mjs";
import { freshContext as pricing } from "../pricing/protocol.mjs";
import { freshContext as confirmation } from "../price-confirmation/protocol.mjs";

const url = (path) => new URL("../" + path, import.meta.url);
const read = (path) => JSON.parse(readFileSync(url(path), "utf8"));
const previousStudies = read(
  "price-confirmation/results/regression.json",
).studies;
const confirmationRows = read("price-confirmation/results/scores.json").rows;
const knownIds =
  "pc01 pc05 pc07 pc19 pc30 pc34 pc38 pc40 pc47 pc57 pc60 pc71".split(" ");
const studies = [];
for (const [name, context, sampleSize] of [
  ["fresh", first, 16],
  ["transfer", transfer, 12],
  ["generalization", general, 40],
  ["pricing", pricing, 60],
  ["price-confirmation", confirmation, 72],
]) {
  const receipts = readReceipts(url(name + "/results/receipts.ndjson")).filter(
    (r) => !["fresh", "transfer"].includes(name) || r.arm === "candidate",
  );
  assert.equal(receipts.length, sampleSize);
  assert.equal(new Set(receipts.map((r) => r.id)).size, sampleSize);
  const gold = read(name + "/expected.json");
  const archived =
    name === "price-confirmation"
      ? confirmationRows
      : previousStudies.find((s) => s.name === name).rows;
  const rows = [];
  for (const receipt of receipts) {
    const { id } = receipt;
    const ctx = context(id);
    const expected = gold.find((g) => g.id === id);
    const published = archived.find((r) => r.id === id).candidate;
    const arms = {};
    for (const version of [13, 14]) {
      let attempts = 0,
        unmatched = false;
      const replay = await interpret(
        {
          model: receipt.model,
          supportsReadbacks: true,
          checkInput: checkBindingInput,
          async reserve() {},
          async run(system, body) {
            const observed = receipt.physical[attempts++];
            if (
              !observed ||
              sha(bindingInput(system, body)) !== observed.inputSha256
            ) {
              unmatched = true;
              throw Error("No archived response to this prompt.");
            }
            assert.equal(typeof observed.rawText, "string");
            return { text: observed.rawText, usage: observed.usage };
          },
        },
        name + "-evaluation",
        "study-operator",
        ctx,
        "workshop-interpreter/" + version,
      );
      const output = unmatched ? null : replay.output;
      const arm = score(name, ctx, expected, output);
      if (version === 13) {
        assert(!unmatched, id);
        assert.deepEqual(output ?? null, published.output ?? null, id);
        assert.equal(arm.exact, published.exact, id);
        assert.equal(
          arm.source,
          Object.hasOwn(published, "source")
            ? published.source
            : published.correctSource,
          id,
        );
      }
      arms["v" + version] = {
        ...arm,
        unmatched,
        ...(knownIds.includes(id) && version === 14 ? { output } : {}),
      };
    }
    rows.push({ id, expectedKind: expected.kind, ...arms });
  }
  const count = (arm, predicate) =>
    rows.filter((r) => predicate(r[arm])).length;
  const summary = (arm) => ({
    exact: count(arm, (r) => r.exact),
    incorrectProposals: count(arm, (r) => r.kind === "proposal" && !r.exact),
    unmatched: count(arm, (r) => r.unmatched),
  });
  studies.push({
    name,
    count: rows.length,
    v13: summary("v13"),
    v14: summary("v14"),
    gains: rows.filter((r) => r.v14.exact && !r.v13.exact).map((r) => r.id),
    losses: rows.filter((r) => r.v13.exact && !r.v14.exact).map((r) => r.id),
    sourceLosses: rows
      .filter(
        (r) => r.v13.exact && r.v13.source && !(r.v14.exact && r.v14.source),
      )
      .map((r) => r.id),
    rows,
  });
}

function score(name, ctx, gold, output) {
  if (name === "pricing" || name === "price-confirmation") {
    const grade = name === "pricing" ? gradePricing : gradeConfirmation;
    const r = grade(gold.id, output);
    return { kind: r.observedKind, exact: r.exact, source: r.correctSource };
  }
  const checked = output && validateOutput(output, ctx.sources);
  let op =
    checked?.kind === "proposal" && checked.ops.length === 1
      ? checked.ops[0]
      : null;
  if (op?.op === "addField") {
    const { id, label, options, ...field } = op.field;
    op = {
      op: "addField",
      field: {
        ...field,
        label: label.trim(),
        options: options.map((v) => v.trim()),
      },
    };
  }
  const evidence = gold.evidence;
  const expectedId =
    evidence?.sourceId === "request"
      ? "request-" + gold.id
      : evidence?.sourceId;
  return {
    kind: checked?.kind ?? null,
    exact:
      checked?.kind === gold.kind &&
      (gold.kind !== "proposal" || isDeepStrictEqual(op, gold.op)),
    source: evidence
      ? (checked?.refs ?? []).some(
          (r) =>
            r.sourceId === expectedId &&
            evidence.terms.every((t) =>
              r.quote.toLowerCase().includes(t.toLowerCase()),
            ),
        )
      : null,
  };
}
const known = studies.at(-1).rows.filter((r) => knownIds.includes(r.id));
assert.deepEqual(known.map((r) => r.id).sort(), knownIds);
console.log(
  JSON.stringify(
    {
      liveCalls: 0,
      scheduled: 200,
      knownPricing: {
        ids: knownIds,
        v13: known.filter((r) => r.v13.exact && r.v13.source).length,
        v14: known.filter((r) => r.v14.exact && r.v14.source).length,
      },
      studies,
    },
    null,
    2,
  ),
);
