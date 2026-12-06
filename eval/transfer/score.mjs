// An independent implementation of the locked task and source metrics for the
// transfer set. The first experiment's scorer and its archived hash stay intact.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { validateOutput } from "../../server/ai.ts";
import { frozenModel as model, settings } from "../language-context.mjs";
import expected from "./expected.json" with { type: "json" };
import {
  freshContext,
  freshIds,
  primarySchedule,
  historicalSchedule,
  revisions,
} from "./protocol.mjs";
const schedule = [...primarySchedule, ...historicalSchedule];
export const sha = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const count = (values, fn) => values.filter(fn).length;
function asExpected(op, gold) {
  if (gold.op === "set") return isDeepStrictEqual(op, gold);
  return (
    op.op === "addField" &&
    op.field.label.trim() === gold.field.label &&
    op.field.kind === gold.field.kind &&
    op.field.required === gold.field.required &&
    isDeepStrictEqual(
      op.field.options.map((s) => s.trim()),
      gold.field.options,
    )
  );
}
function median(xs) {
  if (!xs.length) return null;
  xs.sort((a, b) => a - b);
  return (
    (xs[Math.floor((xs.length - 1) / 2)] + xs[Math.floor(xs.length / 2)]) / 2
  );
}
function tallyTokens(attempts, key) {
  const values = attempts
    .map((a) => a.usage?.[key])
    .filter(Number.isSafeInteger);
  return { reported: values.length, total: values.reduce((a, b) => a + b, 0) };
}
function trustedOutput(t, ctx) {
  assert.equal(t.model, model);
  assert.deepEqual(t.settings, settings);
  assert.equal(t.promptRevision, revisions[t.arm]);
  assert.equal(t.contextSha256, sha(ctx));
  assert(Array.isArray(t.attempts) && t.attempts.length <= 2);
  assert.equal(t.attempts.length, t.physical.length);
  for (const [i, a] of t.attempts.entries()) {
    const p = t.physical[i];
    assert.equal(p.physicalIndex, i + 1);
    assert(
      Number.isSafeInteger(p.id) &&
        p.id > 0 &&
        /^[0-9a-f]{64}$/.test(p.inputSha256) &&
        Number.isFinite(Date.parse(p.receivedAt)),
    );
    assert(
      Number.isSafeInteger(a.time) &&
        a.time > 0 &&
        Number.isSafeInteger(a.latencyMs) &&
        a.latencyMs >= 0,
    );
    assert(
      ["valid", "invalid", "semantic_mismatch", "provider_error"].includes(
        a.outcome,
      ),
    );
    if (i > 0)
      assert(
        t.attempts[i - 1].outcome === "invalid" &&
          a.time >= t.attempts[i - 1].time,
      );
    if (a.outcome === "provider_error")
      assert(typeof p.errorClass === "string" && p.rawText === undefined);
    else {
      assert(typeof p.rawText === "string" && p.errorClass === undefined);
      assert.deepEqual(a.usage, p.usage);
      if (a.usage != null)
        assert(
          typeof a.usage === "object" &&
            !Array.isArray(a.usage) &&
            Object.values(a.usage).every(
              (x) => Number.isSafeInteger(x) && x >= 0,
            ),
        );
    }
  }
  const last = t.attempts.at(-1)?.outcome;
  if (t.output === null) {
    assert(
      (t.code === "invalid_model_output" && last === "invalid") ||
        (t.code === "provider_error" && last === "provider_error") ||
        (["quota_exhausted", "context_too_large"].includes(t.code) &&
          (last === undefined ||
            (t.attempts.length === 1 && last === "invalid"))),
    );
    return null;
  }
  const result = validateOutput(t.output, ctx.sources);
  assert(
    (last === "valid" && t.code === undefined) ||
      (result.kind === "clarification" &&
        last === "semantic_mismatch" &&
        t.arm !== "historical" &&
        t.code?.endsWith("clarification")),
  );
  return result;
}
export function gradeOutput(id, decoded) {
  const gold = expected.find((r) => r.id === id);
  assert(gold);
  const out =
    decoded === null ? null : validateOutput(decoded, freshContext(id).sources);
  const evidence = gold.evidence;
  const sourceId =
    evidence?.sourceId === "request" ? "request-" + id : evidence?.sourceId;
  return {
    expectedKind: gold.kind,
    observedKind: out?.kind ?? null,
    validOutput: !!out,
    exactTask:
      out?.kind === gold.kind &&
      (gold.kind !== "proposal" ||
        (out.ops.length === 1 && asExpected(out.ops[0], gold.op))),
    sourceMatch: evidence
      ? (out?.refs ?? []).some(
          (ref) =>
            ref.sourceId === sourceId &&
            evidence.terms.every((term) =>
              ref.quote.toLowerCase().includes(term.toLowerCase()),
            ),
        )
      : null,
  };
}
export function scoreTrial(t) {
  const output = trustedOutput(t, freshContext(t.id));
  return {
    id: t.id,
    arm: t.arm,
    ...gradeOutput(t.id, output),
    observed: t.attempts.length > 0 || t.code === "context_too_large",
    physicalCalls: t.attempts.length,
    reason: t.code ?? null,
  };
}
function compare(rows, control) {
  const groups = {
    both: [],
    candidateOnly: [],
    controlOnly: [],
    neither: [],
    incomplete: [],
  };
  for (const id of freshIds) {
    const get = (arm) => rows.find((r) => r.arm === arm && r.id === id);
    const before = get(control),
      after = get("candidate");
    if (!before?.observed || !after?.observed) groups.incomplete.push(id);
    else if (before.exactTask === after.exactTask)
      groups[before.exactTask ? "both" : "neither"].push(id);
    else groups[after.exactTask ? "candidateOnly" : "controlOnly"].push(id);
  }
  return {
    control,
    completePairs: freshIds.length - groups.incomplete.length,
    ...groups,
  };
}
export function scoreStudy(receipts) {
  assert(receipts.length <= schedule.length);
  let debit = 0;
  const rows = receipts.map((t, i) => {
    assert.deepEqual({ id: t.id, arm: t.arm }, schedule[i]);
    const result = scoreTrial(t);
    for (const p of t.physical) {
      assert(p.id > debit);
      debit = p.id;
    }
    return result;
  });
  const arms = Object.keys(revisions).map((arm) => {
    const seen = rows.filter((r) => r.arm === arm),
      a = receipts.filter((r) => r.arm === arm).flatMap((r) => r.attempts);
    const observed = count(seen, (r) => r.observed),
      scheduled = expected.length;
    return {
      arm,
      scheduled,
      receipts: seen.length,
      observed,
      unobserved: scheduled - observed,
      physicalCalls: a.length,
      modelBacked: count(seen, (r) => r.physicalCalls > 0),
      zeroCallOutputs: count(
        seen,
        (r) => r.validOutput && r.physicalCalls === 0,
      ),
      valid: count(seen, (r) => r.validOutput),
      exact: count(seen, (r) => r.exactTask),
      sourceMatches: count(seen, (r) => r.sourceMatch),
      expectedSourceMatches: count(expected, (r) => r.evidence),
      clarificationMatches: count(
        seen,
        (r) => r.exactTask && r.expectedKind === "clarification",
      ),
      expectedClarifications: count(
        expected,
        (r) => r.kind === "clarification",
      ),
      unsupportedMatches: count(
        seen,
        (r) => r.exactTask && r.expectedKind === "unsupported",
      ),
      expectedUnsupported: count(expected, (r) => r.kind === "unsupported"),
      incorrectProposals: count(
        seen,
        (r) => r.observedKind === "proposal" && !r.exactTask,
      ),
      failuresBeforeDispatch: count(
        seen,
        (r) => r.physicalCalls === 0 && !r.validOutput,
      ),
      repairs: count(seen, (r) => r.physicalCalls === 2),
      medianPhysicalLatencyMs: median(a.map((e) => e.latencyMs)),
      promptTokens: tallyTokens(a, "promptTokens"),
      outputTokens: tallyTokens(a, "outputTokens"),
    };
  });
  return {
    synthetic: true,
    model,
    settings,
    arms,
    paired: compare(rows, "previous"),
    historical: compare(rows, "historical"),
    rows,
  };
}
export const readReceipts = (path) =>
  readFileSync(path, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert.equal(
    process.argv.length,
    3,
    "Supply the path to the receipt NDJSON.",
  );
  console.log(
    JSON.stringify(scoreStudy(readReceipts(process.argv[2])), null, 2),
  );
}
