import assert from "node:assert/strict";
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { interpret, validateOutput } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { frozenModel, settings } from "../language-context.mjs";
import { readReceipts, sha } from "../transfer/score.mjs";
import expected from "./expected.json" with { type: "json" };
import {
  freshContext,
  freshIds,
  independentSchedule,
  primarySchedule,
  revisions,
} from "./protocol.mjs";

const arms = ["previous", "candidate", "intermediate"];
const decoderRevisions = {
  ...revisions,
  intermediate: "workshop-interpreter/12",
};
const count = (rows, fn) => rows.filter(fn).length;
const clean = (x) => JSON.parse(JSON.stringify(x));
const takeMeaning = ({ time, latencyMs, ...rest }) => clean(rest);
const nat = (x) => Number.isSafeInteger(x) && x >= 0;
function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return (
    (sorted[Math.floor(sorted.length / 2)] +
      sorted[Math.floor((sorted.length - 1) / 2)]) /
    2
  );
}

import { citesAmount } from "../pricing/score.mjs";
export function grade(id, raw) {
  const gold = expected.find((r) => r.id === id);
  assert(gold);
  const sources = freshContext(id).sources;
  const out = raw === null ? null : validateOutput(raw, sources);
  const op =
    out?.kind === "proposal" && out.ops.length === 1 ? out.ops[0] : undefined;
  const evidence = gold.evidence;
  const source =
    evidence?.sourceId === "request" ? "request-" + id : evidence?.sourceId;
  return {
    valid: !!out,
    observedKind: out?.kind ?? null,
    exact:
      out?.kind === gold.kind &&
      (gold.kind !== "proposal" || isDeepStrictEqual(op, gold.op)),
    correctSource: evidence
      ? (out?.refs ?? []).some(
          (r) =>
            r.sourceId === source &&
            evidence.terms.every((amount) =>
              citesAmount(
                sources.find((s) => s.id === source).text,
                r.quote,
                amount,
              ),
            ),
        )
      : null,
  };
}
function verifyPhysical(r) {
  assert.equal(r.model, frozenModel);
  assert.deepEqual(r.settings, settings);
  assert.equal(r.promptRevision, revisions[r.arm]);
  assert.equal(r.contextSha256, sha(freshContext(r.id)));
  assert(Array.isArray(r.physical) && r.physical.length <= 2);
  assert.equal(r.attempts.length, r.physical.length);
  for (const [i, p] of r.physical.entries()) {
    const a = r.attempts[i];
    assert.equal(p.physicalIndex, i + 1);
    assert(nat(p.id) && p.id > 0 && /^[a-f0-9]{64}$/.test(p.inputSha256));
    assert(
      nat(a.time) &&
        a.time > 0 &&
        nat(a.latencyMs) &&
        Number.isFinite(Date.parse(p.receivedAt)),
    );
    if (i)
      assert(
        r.attempts[i - 1].outcome === "invalid" &&
          r.attempts[i - 1].time <= a.time,
      );
    if (p.errorClass) {
      assert.equal(a.outcome, "provider_error");
      assert.equal(p.rawText, undefined);
    } else {
      assert.equal(typeof p.rawText, "string");
      assert(["valid", "invalid", "semantic_mismatch"].includes(a.outcome));
      assert.deepEqual(p.usage, a.usage);
      assert(a.usage == null || Object.values(a.usage).every(nat));
    }
  }
}
function observedError(errorClass) {
  if (errorClass === "timeout")
    return new DOMException("Recorded timeout.", "TimeoutError");
  const e = Error("Recorded provider error.");
  if (/^http_\d{3}$/.test(errorClass)) e.status = Number(errorClass.slice(5));
  return e;
}

// A counterfactual decode consumes only an observed response to the exact same
// message. Diverging repairs cannot acquire a new response during replay.
export async function decode(r, arm, run = interpret) {
  assert(Object.hasOwn(decoderRevisions, arm));
  const actual = r.arm === arm;
  let dispatched = 0,
    unavailable = null;
  const result = await run(
    {
      model: r.model,
      supportsReadbacks: true,
      checkInput: checkBindingInput,
      async reserve() {
        if (dispatched === r.physical.length && r.code === "quota_exhausted") {
          if (!actual) unavailable = "unobserved_repair";
          throw Error(r.reason);
        }
      },
      async run(system, body) {
        const p = r.physical[dispatched++];
        if (!p || p.inputSha256 !== sha(bindingInput(system, body))) {
          unavailable =
            dispatched === 1 ? "unmatched_initial_input" : "unobserved_repair";
          throw Error("No matching recorded response.");
        }
        if (p.errorClass) throw observedError(p.errorClass);
        return { text: p.rawText, usage: p.usage };
      },
    },
    "price-confirmation-evaluation",
    "study-operator",
    freshContext(r.id),
    decoderRevisions[arm],
  );
  if (actual) {
    assert.equal(unavailable, null);
    assert.equal(dispatched, r.physical.length);
    assert.deepEqual(result.output, r.output);
    assert.equal(result.code, r.code);
    assert.equal(result.reason, r.reason);
    assert.deepEqual(
      result.attempts.map(takeMeaning),
      r.attempts.map(takeMeaning),
    );
  }
  const provenance = actual ? "live" : "same-response replay";
  if (unavailable) return { status: unavailable, provenance };
  if (result.code === "quota_exhausted" && !result.output)
    return { status: "no_final_response", provenance };
  if (result.code === "provider_error")
    return { status: "provider_error", provenance };
  return {
    status: "assessed",
    provenance,
    code: result.code ?? null,
    output: result.output,
    ...grade(r.id, result.output),
  };
}

function summarize(rows, arm) {
  const value = (r) => r[arm];
  const assessed = rows.filter((r) => value(r).status === "assessed");
  const right = (field, kind) =>
    count(
      assessed,
      (r) => (!kind || r.expectedKind === kind) && value(r)[field] === true,
    );
  const kindCount = (kind) => count(rows, (r) => r.expectedKind === kind);
  return {
    scheduled: rows.length,
    assessed: assessed.length,
    unassessed: rows.length - assessed.length,
    live: count(assessed, (r) => value(r).provenance === "live"),
    sameResponseReplay: count(
      assessed,
      (r) => value(r).provenance === "same-response replay",
    ),
    valid: right("valid"),
    exact: right("exact"),
    requestedProposals: kindCount("proposal"),
    correctProposals: right("exact", "proposal"),
    groundedExactProposals: count(
      assessed,
      (r) =>
        r.expectedKind === "proposal" &&
        value(r).exact &&
        value(r).correctSource,
    ),
    sourceMatches: right("correctSource", "proposal"),
    requestedClarifications: kindCount("clarification"),
    correctClarifications: right("exact", "clarification"),
    requestedUnsupported: kindCount("unsupported"),
    correctUnsupported: right("exact", "unsupported"),
    incorrectProposals: count(
      assessed,
      (r) => value(r).observedKind === "proposal" && !value(r).exact,
    ),
    proposalsOnNonactionable: count(
      assessed,
      (r) =>
        r.expectedKind !== "proposal" && value(r).observedKind === "proposal",
    ),
  };
}
function compare(rows, control = "previous") {
  const result = {
    both: [],
    candidateOnly: [],
    previousOnly: [],
    neither: [],
    incomplete: [],
  };
  for (const row of rows) {
    const { id, candidate } = row,
      previous = row[control];
    const key =
      previous.status !== "assessed" || candidate.status !== "assessed"
        ? "incomplete"
        : previous.exact
          ? candidate.exact
            ? "both"
            : "previousOnly"
          : candidate.exact
            ? "candidateOnly"
            : "neither";
    result[key].push(id);
  }
  return { completePairs: rows.length - result.incomplete.length, ...result };
}
function usage(attempts, key) {
  const values = attempts.map((x) => x.usage?.[key]).filter(nat);
  return { reported: values.length, total: values.reduce((a, b) => a + b, 0) };
}
export async function analyze(receipts, meta) {
  const matched = meta.comparisonMode === "matched";
  assert(matched || meta.comparisonMode === "independent");
  const schedule = matched ? primarySchedule : independentSchedule;
  assert.deepEqual(meta.schedule, schedule);
  assert.equal(receipts.length, meta.receiptCount);
  assert(receipts.length <= schedule.length);
  const debitIds = receipts.flatMap((r) => r.physical.map((p) => p.id));
  assert.equal(meta.budget.unresolvedSlots, 0);
  assert.equal(meta.budget.physicalDebits, debitIds.length);
  assert.deepEqual(
    debitIds,
    Array.from({ length: debitIds.length }, (_, i) => i + 1),
  );
  assert.deepEqual(
    meta.inputAudit.map((r) => r.id),
    freshIds,
  );
  const allMessagesMatch = meta.inputAudit.every(
    (r) =>
      r.withinByteLimit &&
      /^[a-f0-9]{64}$/.test(r.previous) &&
      r.previous === r.candidate,
  );
  assert.equal(
    matched,
    allMessagesMatch,
    "Run design disagrees with its pre-dispatch audit.",
  );
  const byId = new Map();
  for (const [i, r] of receipts.entries()) {
    assert.deepEqual({ id: r.id, arm: r.arm }, schedule[i]);
    verifyPhysical(r);
    if (r.physical.length)
      assert.equal(
        r.physical[0].inputSha256,
        meta.inputAudit.find((x) => x.id === r.id)[r.arm],
      );
    const row = byId.get(r.id) ?? {};
    const primaryArms = matched ? ["previous", "candidate"] : [r.arm];
    for (const arm of primaryArms) row[arm] = await decode(r, arm);
    if (matched || r.arm === "previous") {
      const audit = meta.inputAudit.find((a) => a.id === r.id);
      const initial = r.physical[0]?.inputSha256;
      row.intermediate =
        initial && initial === audit?.intermediate
          ? await decode(r, "intermediate")
          : {
              status: "unmatched_initial_input",
              provenance: "same-response replay",
            };
    }
    byId.set(r.id, row);
  }
  const rows = expected.map(({ id, kind, family }) => ({
    id,
    family,
    expectedKind: kind,
    previous: { status: "missing_slot" },
    intermediate: { status: "missing_slot" },
    candidate: { status: "missing_slot" },
    ...byId.get(id),
  }));
  const summarizeArms = (subset) =>
    Object.fromEntries(arms.map((arm) => [arm, summarize(subset, arm)]));
  const families = Object.fromEntries(
    [...new Set(rows.map((r) => r.family))].map((family) => {
      const subset = rows.filter((r) => r.family === family);
      return [family, { arms: summarizeArms(subset), paired: compare(subset) }];
    }),
  );
  const attempts = receipts.flatMap((r) => r.attempts);
  return {
    synthetic: true,
    model: frozenModel,
    settings,
    comparisonMode: meta.comparisonMode,
    arms: summarizeArms(rows),
    paired: compare(rows),
    pairedWithIntermediate: compare(rows, "intermediate"),
    actionablePaired: compare(
      rows.filter((r) => r.expectedKind === "proposal"),
    ),
    families,
    modelCalls: {
      scheduledSlots: schedule.length,
      observedSlots: receipts.length,
      physical: attempts.length,
      repairs: count(receipts, (r) => r.attempts.length === 2),
      errors: count(attempts, (r) => r.outcome === "provider_error"),
      medianLatencyMs: median(attempts.map((a) => a.latencyMs)),
      promptTokens: usage(attempts, "promptTokens"),
      outputTokens: usage(attempts, "outputTokens"),
    },
    rows,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert.equal(process.argv.length, 4, "Supply RECEIPTS.ndjson and RUN.json.");
  console.log(
    JSON.stringify(
      await analyze(
        readReceipts(process.argv[2]),
        JSON.parse(fs.readFileSync(process.argv[3], "utf8")),
      ),
      null,
      2,
    ),
  );
}
