// Optional integration for a confirmed free binding. No default client, network
// route, credentials or fallback model. The provider's reserve() must be the
// production global + room + session budget authority for each physical call.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { interpret, validateOutput, PROMPT_REVISION } from "../server/ai.ts";
import {
  defaultSpec,
  initialRules,
} from "../packages/semantic-engine/index.ts";
const manifest = JSON.parse(
  fs.readFileSync(new URL("./cases/interpretation.json", import.meta.url)),
);
const rows = [...manifest.development, ...manifest.holdout];
const arms = ["shared-brief", "request-only"];
const settings = Object.freeze({
  temperature: 0,
  maxOutputTokens: 512,
  responseFormat: "json_object",
});
function matchingSettings(actual) {
  return (
    actual &&
    Object.entries(settings).every(([key, value]) => actual[key] === value)
  );
}
export function languageContext(row, arm) {
  if (!arms.includes(arm)) throw Error("Unknown interpretation arm.");
  const sources = [{ id: "request", version: 1, text: row.request }];
  if (arm === "shared-brief")
    sources.push(...structuredClone(manifest.sources));
  return {
    requestId: row.id,
    request: row.request,
    role: "editor",
    head: 1,
    data: {
      dataVersion: 0,
      paidConfirmed: 0,
      freeConfirmed: 0,
      paidQuotedCents: 0,
    },
    spec: defaultSpec(),
    rules: arm === "shared-brief" ? initialRules() : {},
    sources,
    thread: [],
  };
}
export async function runLanguageCase(provider, room, session, id, arm) {
  const row = rows.find((x) => x.id === id);
  if (
    !row ||
    !provider ||
    typeof provider.reserve !== "function" ||
    !provider.model ||
    !matchingSettings(provider.settings)
  )
    throw Error("A verified budgeted provider and manifest case are required.");
  const outcome = await interpret(
    provider,
    room,
    session,
    languageContext(row, arm),
  );
  return {
    id,
    arm,
    model: provider.model,
    settings,
    promptRevision: PROMPT_REVISION,
    ...outcome,
  };
}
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
export function scoreResult(row, trial) {
  const { expected } = row;
  const context = languageContext(row, trial.arm);
  let output;
  try {
    output = validateOutput(trial.output, context.sources);
  } catch {
    output = null;
  }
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
    results = [],
    models = new Set();
  for (const t of trials) {
    if (
      t.promptRevision !== PROMPT_REVISION ||
      !matchingSettings(t.settings) ||
      !t.model ||
      !Array.isArray(t.attempts) ||
      t.attempts.length > 2
    )
      throw Error("Trial provenance is incomplete.");
    const row = rows.find((r) => r.id === t.id),
      id = t.id + "/" + t.arm;
    if (!row || seen.has(id)) throw Error("Unknown or duplicate trial.");
    seen.add(id);
    models.add(t.model);
    results.push(scoreResult(row, t));
  }
  if (models.size > 1)
    throw Error("Keep model configurations fixed across arms.");
  return {
    synthetic: true,
    model: [...models][0] ?? null,
    promptRevision: PROMPT_REVISION,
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
