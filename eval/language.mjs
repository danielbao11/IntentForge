// Optional integration for a confirmed free binding. No default client, network
// route, credentials or fallback model. The provider's reserve() must be the
// production global + room + session budget authority for each physical call.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { validateOutput, FROZEN_PROMPT_REVISION } from "../server/ai.ts";
import {
  arms,
  rows,
  manifest,
  frozenModel,
  settings,
  matchingSettings,
  languageContext,
} from "./language-context.mjs";
export { languageContext, runLanguageCase } from "./language-context.mjs";
function patchMatches(expected, output) {
  if (output?.kind !== "proposal" || output.ops.length !== 1) return false;
  const op = output.ops[0];
  if (expected.target === "field") {
    const field = op.field;
    return (
      op.op === "addField" &&
      /experience/i.test(field.label) &&
      !field.required &&
      field.kind === "select" &&
      JSON.stringify(field.options) ===
        JSON.stringify(["Beginner", "Some experience", "Advanced"])
    );
  }
  return (
    op.op === "set" &&
    op.target === expected.target &&
    op.value === expected.value
  );
}
function validateReceipt(trial, sources) {
  const attempts = trial.attempts;
  if (
    trial.model !== frozenModel ||
    trial.promptRevision !== FROZEN_PROMPT_REVISION ||
    !matchingSettings(trial.settings) ||
    !Array.isArray(attempts) ||
    attempts.length > 2
  )
    throw Error("Trial provenance does not match the frozen configuration.");

  for (const [index, attempt] of attempts.entries()) {
    if (
      !attempt ||
      !Number.isSafeInteger(attempt.time) ||
      attempt.time <= 0 ||
      !Number.isSafeInteger(attempt.latencyMs) ||
      attempt.latencyMs < 0 ||
      !["valid", "invalid", "provider_error"].includes(attempt.outcome) ||
      (index < attempts.length - 1 && attempt.outcome !== "invalid")
    )
      throw Error("Invalid physical attempt in frozen trial.");
    if (
      attempt.usage != null &&
      (typeof attempt.usage !== "object" ||
        Array.isArray(attempt.usage) ||
        !Object.values(attempt.usage).every(
          (n) => Number.isSafeInteger(n) && n >= 0,
        ))
    )
      throw Error("Invalid provider usage in frozen trial.");
  }

  const last = attempts.at(-1)?.outcome;
  if (trial.output !== null) {
    if (last !== "valid" || trial.code !== undefined)
      throw Error("Observed output requires a successful final attempt.");
    return validateOutput(trial.output, sources);
  }
  // A refused reservation or oversize input can stop before dispatch, or
  // before the one permitted repair after an initial validation failure.
  const stoppedBeforeDispatch =
    ["quota_exhausted", "context_too_large"].includes(trial.code) &&
    (attempts.length === 0 || (attempts.length === 1 && last === "invalid"));
  if (
    !stoppedBeforeDispatch &&
    !(trial.code === "invalid_model_output" && last === "invalid") &&
    !(trial.code === "provider_error" && last === "provider_error")
  )
    throw Error("Frozen trial outcome disagrees with its physical attempts.");
  return null;
}

export function scoreResult(row, trial) {
  const { expected } = row;
  const output = validateReceipt(
    trial,
    languageContext(row, trial.arm).sources,
  );
  const patches = expected.kind === "proposal";
  const correctKind = output?.kind === expected.kind;
  const correctInterpretation =
    correctKind && (!patches || patchMatches(expected, output));
  let sourceCorrect = null;
  if (patches) {
    const cites = output?.refs ?? [];
    if (expected.sourceIds.length) {
      const span = expected.sourceExcerpt.toLowerCase().replace(/[.]$/, "");
      const goldTokens =
        expected.target === "field"
          ? ["beginner", "some experience", "advanced"]
          : [
              expected.target.endsWith("Cents")
                ? "$" + expected.value / 100
                : String(expected.value),
            ];
      sourceCorrect = cites.some((ref) => {
        const quote = ref.quote.trim().toLowerCase().replace(/[.]$/, "");
        return (
          ref.sourceId === "brief" &&
          quote.length > 0 &&
          (span.includes(quote) || quote.includes(span)) &&
          goldTokens.every((token) => quote.includes(token))
        );
      });
    } else
      sourceCorrect =
        cites.length > 0 && cites.every((r) => r.sourceId === "request");
  }
  return {
    id: row.id,
    arm: trial.arm,
    split: row.id.startsWith("dev-") ? "development" : "holdout",
    expectedKind: expected.kind,
    observedKind: output?.kind ?? "no-valid-output",
    physicalAttempts: trial.attempts.length,
    validOutput: !!output,
    correctInterpretation,
    sourceCorrect,
    totalLatencyMs: trial.attempts.reduce((n, a) => n + a.latencyMs, 0),
    repairs: Math.max(0, trial.attempts.length - 1),
    usage: trial.attempts.map((a) => a.usage ?? null),
  };
}
export function reportLanguage(trials) {
  const seen = new Set(),
    results = [];
  for (const t of trials) {
    const row = rows.find((r) => r.id === t.id),
      id = t.id + "/" + t.arm;
    if (!row || seen.has(id)) throw Error("Unknown or duplicate trial.");
    seen.add(id);
    results.push(scoreResult(row, t));
  }
  return {
    synthetic: true,
    model: results.length ? frozenModel : null,
    promptRevision: FROZEN_PROMPT_REVISION,
    settings,
    arms: arms.flatMap((arm) =>
      ["development", "holdout"].map((split) => {
        const cases = results.filter((r) => r.arm === arm && r.split === split),
          answered = cases.filter((r) => r.validOutput),
          gold = cases.filter((r) => r.expectedKind === "proposal");
        const clarifications = cases.filter(
          (r) => r.expectedKind === "clarification",
        );
        return {
          arm,
          split,
          scheduled: manifest[split].length,
          attemptedCases: cases.filter((r) => r.physicalAttempts > 0).length,
          physicalAttempts: cases.reduce((n, r) => n + r.physicalAttempts, 0),
          completed: answered.length,
          correct: cases.filter((r) => r.correctInterpretation).length,
          clarificationDenominator: clarifications.length,
          correctClarifications: clarifications.filter(
            (r) => r.correctInterpretation,
          ).length,
          sourceDenominator: gold.length,
          correctSource: gold.filter((r) => r.sourceCorrect).length,
          repairs: cases.reduce((n, r) => n + r.repairs, 0),
          providerLatencyMs: cases.map((r) => r.totalLatencyMs),
          usage: cases.map((r) => r.usage),
        };
      }),
    ),
    results,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const trials = process.argv[2]
    ? fs
        .readFileSync(process.argv[2], "utf8")
        .split("\n")
        .filter(Boolean)
        .map((s) => JSON.parse(s))
    : [];
  console.log(JSON.stringify(reportLanguage(trials), null, 2));
}
