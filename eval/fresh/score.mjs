import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import expected from "./expected.json" with { type: "json" };
import {
  freshIds,
  freshContext,
  historicalSchedule,
  primarySchedule,
} from "./protocol.mjs";
import { validateOutput } from "../../server/ai.ts";

const arms = ["previous", "candidate", "historical"];
const schedule = [...primarySchedule, ...historicalSchedule];
const revisions = {
  previous: "workshop-interpreter/8",
  candidate: "workshop-interpreter/9",
  historical: "workshop-interpreter/2",
};
const settings = {
  temperature: 0,
  maxOutputTokens: 512,
  responseFormat: "json_object",
};
const model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const natural = (n) => Number.isSafeInteger(n) && n >= 0;
function requireValue(v, message) {
  if (!v) throw Error(message);
}
function countMatching(items, fn) {
  return items.filter(fn).length;
}

function validateReceipt(t, context) {
  const digest = createHash("sha256")
    .update(JSON.stringify(context))
    .digest("hex");
  requireValue(t.contextSha256 === digest, "Different frozen context.");
  const sources = context.sources;
  requireValue(
    arms.includes(t.arm) &&
      t.promptRevision === revisions[t.arm] &&
      t.model === model &&
      isDeepStrictEqual(t.settings, settings),
    "Model, arm, revision or settings disagree with the comparison.",
  );
  requireValue(
    Array.isArray(t.attempts) && t.attempts.length <= 2,
    "Invalid physical attempt count.",
  );
  requireValue(
    Array.isArray(t.physical) && t.physical.length === t.attempts.length,
    "Missing physical response evidence.",
  );
  for (const [i, a] of t.attempts.entries()) {
    const p = t.physical[i];
    requireValue(
      p &&
        p.physicalIndex === i + 1 &&
        natural(p.id) &&
        p.id > 0 &&
        /^[a-f0-9]{64}$/.test(p.inputSha256) &&
        Number.isFinite(Date.parse(p.receivedAt)),
      "Invalid physical dispatch identity.",
    );
    requireValue(
      a?.outcome === "provider_error"
        ? typeof p.errorClass === "string" && p.rawText === undefined
        : typeof p.rawText === "string" &&
            p.errorClass === undefined &&
            isDeepStrictEqual(p.usage, a?.usage),
      "Physical response disagrees with the interpreter receipt.",
    );
    requireValue(
      a &&
        natural(a.time) &&
        a.time > 0 &&
        natural(a.latencyMs) &&
        ["valid", "invalid", "provider_error", "semantic_mismatch"].includes(
          a.outcome,
        ),
      "Invalid physical attempt evidence.",
    );
    requireValue(
      i === 0 ||
        (t.attempts[i - 1].outcome === "invalid" &&
          a.time >= t.attempts[i - 1].time),
      "Repair lacks an earlier failed attempt.",
    );
    requireValue(
      a.usage == null ||
        (typeof a.usage === "object" &&
          !Array.isArray(a.usage) &&
          Object.values(a.usage).every(natural)),
      "Invalid usage evidence.",
    );
  }
  const last = t.attempts.at(-1)?.outcome;
  if (t.output === null) {
    const stop =
      ["quota_exhausted", "context_too_large"].includes(t.code) &&
      (last === undefined || (t.attempts.length === 1 && last === "invalid"));
    requireValue(
      stop ||
        (last === "invalid" && t.code === "invalid_model_output") ||
        (last === "provider_error" && t.code === "provider_error"),
      "Failure disagrees with physical evidence.",
    );
    return null;
  }
  const output = validateOutput(t.output, sources);
  const clarification =
    last === "semantic_mismatch" &&
    t.arm !== "historical" &&
    output.kind === "clarification" &&
    typeof t.code === "string" &&
    t.code.endsWith("clarification");
  requireValue(
    (last === "valid" && t.code === undefined) || clarification,
    "Returned output lacks matching physical evidence.",
  );
  return output;
}
function exactOperation(gold, op) {
  if (gold.op === "set") return isDeepStrictEqual(gold, op);
  if (op.op !== "addField") return false;
  return (
    op.field.label.trim() === gold.field.label &&
    op.field.kind === gold.field.kind &&
    op.field.required === gold.field.required &&
    isDeepStrictEqual(
      op.field.options.map((value) => value.trim()),
      gold.field.options,
    )
  );
}
export function scoreTrial(trial) {
  const gold = expected.find((row) => row.id === trial.id);
  requireValue(gold, "Unknown fresh case.");
  const output = validateReceipt(trial, freshContext(gold.id));
  const exactTask =
    output?.kind === gold.kind &&
    (gold.kind !== "proposal" ||
      (output.ops.length === 1 && exactOperation(gold.op, output.ops[0])));
  const refs = output?.refs ?? [];
  const sourceMatch = gold.evidence
    ? refs.some(
        (ref) =>
          ref.sourceId ===
            (gold.evidence.sourceId === "request"
              ? "request-" + gold.id
              : gold.evidence.sourceId) &&
          gold.evidence.terms.every((term) =>
            ref.quote.toLowerCase().includes(term.toLowerCase()),
          ),
      )
    : null;
  return {
    id: gold.id,
    arm: trial.arm,
    expectedKind: gold.kind,
    observedKind: output?.kind ?? null,
    validOutput: !!output,
    observed:
      trial.attempts.length > 0 ||
      !!output ||
      trial.code === "context_too_large",
    exactTask,
    sourceMatch,
    physicalCalls: trial.attempts.length,
    reason: trial.code ?? null,
  };
}
function paired(rows, control) {
  const outcomes = Object.fromEntries(
    ["both", "candidateOnly", "controlOnly", "neither", "incomplete"].map(
      (name) => [name, []],
    ),
  );
  for (const id of freshIds) {
    const candidate = rows.find((r) => r.id === id && r.arm === "candidate");
    const previous = rows.find((r) => r.id === id && r.arm === control);
    // A rejected prompt size is an observed product failure. A denied first reservation is an unrun slot.
    if (!candidate?.observed || !previous?.observed) {
      outcomes.incomplete.push(id);
      continue;
    }
    const group = candidate.exactTask
      ? previous.exactTask
        ? "both"
        : "candidateOnly"
      : previous.exactTask
        ? "controlOnly"
        : "neither";
    outcomes[group].push(id);
  }
  return {
    control,
    completePairs: freshIds.length - outcomes.incomplete.length,
    ...outcomes,
  };
}
export function scoreStudy(receipts) {
  requireValue(
    Array.isArray(receipts) && receipts.length <= schedule.length,
    "Invalid receipt sequence.",
  );
  const rows = receipts.map((t, i) => {
    requireValue(
      t.id === schedule[i].id && t.arm === schedule[i].arm,
      "Duplicate, missing or out-of-order trial in schedule prefix.",
    );
    return scoreTrial(t);
  });
  const debits = receipts.flatMap((r) => r.physical.map((p) => p.id));
  requireValue(
    debits.every((id, i) => i === 0 || id > debits[i - 1]),
    "Physical debit reused or reordered.",
  );
  const summaries = arms.map((arm) => {
    const seen = rows.filter((r) => r.arm === arm);
    const observed = seen.filter((r) => r.observed);
    const attempts = receipts
      .filter((t) => t.arm === arm)
      .flatMap((t) => t.attempts);
    const latencies = attempts.map((a) => a.latencyMs).sort((a, b) => a - b);
    const mid = Math.floor(latencies.length / 2);
    const median = !latencies.length
      ? null
      : latencies.length % 2
        ? latencies[mid]
        : (latencies[mid - 1] + latencies[mid]) / 2;
    const tokens = (key) => {
      const values = attempts.map((a) => a.usage?.[key]).filter(natural);
      return {
        reported: values.length,
        total: values.reduce((n, v) => n + v, 0),
      };
    };
    return {
      arm,
      scheduled: freshIds.length,
      receipts: seen.length,
      observed: observed.length,
      unobserved: freshIds.length - observed.length,
      physicalCalls: attempts.length,
      modelBacked: countMatching(seen, (r) => r.physicalCalls > 0),
      zeroCallOutputs: countMatching(
        seen,
        (r) => r.physicalCalls === 0 && r.validOutput,
      ),
      valid: countMatching(seen, (r) => r.validOutput),
      exact: countMatching(seen, (r) => r.exactTask),
      sourceMatches: countMatching(seen, (r) => r.sourceMatch === true),
      expectedSourceMatches: expected.filter((row) => row.evidence).length,
      clarificationMatches: countMatching(
        seen,
        (r) => r.expectedKind === "clarification" && r.exactTask,
      ),
      expectedClarifications: expected.filter(
        (row) => row.kind === "clarification",
      ).length,
      unsupportedMatches: countMatching(
        seen,
        (r) => r.expectedKind === "unsupported" && r.exactTask,
      ),
      expectedUnsupported: expected.filter((row) => row.kind === "unsupported")
        .length,
      incorrectProposals: countMatching(
        seen,
        (r) => r.observedKind === "proposal" && !r.exactTask,
      ),
      failuresBeforeDispatch: countMatching(
        seen,
        (r) => r.physicalCalls === 0 && !r.validOutput,
      ),
      repairs: seen.reduce((n, r) => n + Math.max(0, r.physicalCalls - 1), 0),
      medianPhysicalLatencyMs: median,
      promptTokens: tokens("promptTokens"),
      outputTokens: tokens("outputTokens"),
    };
  });
  return {
    synthetic: true,
    model,
    settings,
    arms: summaries,
    paired: paired(rows, "previous"),
    historical: paired(rows, "historical"),
    rows,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv.length !== 3)
    throw Error("Usage: node eval/fresh/score.mjs RECEIPTS.ndjson");
  const receipts = readFileSync(process.argv[2], "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  console.log(JSON.stringify(scoreStudy(receipts), null, 2));
}
