// Offline analysis. The frozen scorer defines validity, task and source matches.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { arms, manifest, rows } from "./language-context.mjs";
import { reportLanguage } from "./language.mjs";

function latency(values) {
  const sorted = values.toSorted((a, b) => a - b);
  if (!sorted.length) return { n: 0, min: null, median: null, max: null };
  const mid = Math.floor(sorted.length / 2);
  return {
    n: sorted.length,
    min: sorted[0],
    median:
      sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
    max: sorted.at(-1),
  };
}

function tokenUsage(attempts, field) {
  const reported = attempts.flatMap((a) =>
    Number.isSafeInteger(a.usage?.[field]) ? [a.usage[field]] : [],
  );
  return {
    reportedAttempts: reported.length,
    missingAttempts: attempts.length - reported.length,
    reportedTotal: reported.length ? reported.reduce((a, b) => a + b, 0) : null,
  };
}

function metrics(scored, scheduledSlots) {
  const attempted = scored.filter((r) => r.trial.attempts.length > 0);
  const attempts = attempted.flatMap((r) => r.trial.attempts);
  const clarifications = attempted.filter(
    (r) => r.expectedKind === "clarification",
  );
  const proposals = attempted.filter((r) => r.expectedKind === "proposal");
  return {
    scheduledSlots,
    attemptedSlots: attempted.length,
    unattemptedSlots: scheduledSlots - attempted.length,
    physicalAttempts: attempts.length,
    repairs: attempted.reduce((n, r) => n + r.repairs, 0),
    providerResponses: attempts.filter((a) => a.outcome !== "provider_error")
      .length,
    validFinalOutputs: attempted.filter((r) => r.validOutput).length,
    correctInterpretations: attempted.filter((r) => r.correctInterpretation)
      .length,
    validFirstAttempts: attempted.filter(
      (r) => r.trial.attempts[0].outcome === "valid",
    ).length,
    expectedClarificationsAttempted: clarifications.length,
    correctClarifications: clarifications.filter((r) => r.correctInterpretation)
      .length,
    expectedProposalsAttempted: proposals.length,
    proposalsWithCorrectSource: proposals.filter((r) => r.sourceCorrect).length,
    physicalAttemptLatencyMs: latency(attempts.map((a) => a.latencyMs)),
    promptTokens: tokenUsage(attempts, "promptTokens"),
    outputTokens: tokenUsage(attempts, "outputTokens"),
  };
}

export function summarizeLanguage(trials) {
  const scored = reportLanguage(trials);
  const observations = scored.results.map((r, i) => ({
    ...r,
    trial: trials[i],
  }));
  const pairs = {
    scheduled: rows.length,
    bothAttempted: 0,
    oneAttempted: 0,
    neitherAttempted: 0,
    bothCorrect: 0,
    sharedBriefOnlyCorrect: 0,
    requestOnlyCorrect: 0,
    neitherCorrect: 0,
  };
  for (const { id } of rows) {
    const pair = observations.filter((r) => r.id === id && r.physicalAttempts);
    if (pair.length < 2) {
      pairs[pair.length ? "oneAttempted" : "neitherAttempted"]++;
      continue;
    }
    pairs.bothAttempted++;
    const wins = pair.filter((r) => r.correctInterpretation);
    if (wins.length === 2) pairs.bothCorrect++;
    else if (!wins.length) pairs.neitherCorrect++;
    else if (wins[0].arm === "shared-brief") pairs.sharedBriefOnlyCorrect++;
    else pairs.requestOnlyCorrect++;
  }
  return {
    synthetic: true,
    model: scored.model,
    promptRevision: scored.promptRevision,
    settings: scored.settings,
    overall: metrics(observations, rows.length * arms.length),
    byArm: arms.map((arm) => ({
      arm,
      ...metrics(
        observations.filter((r) => r.arm === arm),
        rows.length,
      ),
    })),
    bySplit: ["development", "holdout"].map((split) => ({
      split,
      ...metrics(
        observations.filter((r) => r.split === split),
        manifest[split].length * arms.length,
      ),
    })),
    pairedTaskMatches: pairs,
    outcomes: observations.map(({ trial, ...score }) => ({
      id: score.id,
      arm: score.arm,
      expectedKind: score.expectedKind,
      observedKind: score.observedKind,
      correct: score.correctInterpretation,
      sourceCorrect: score.sourceCorrect,
      physicalAttempts: score.physicalAttempts,
      code: trial.code ?? null,
      reasons: trial.attempts.flatMap((a) => (a.reason ? [a.reason] : [])),
    })),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const files = process.argv.slice(2);
  if (!files.length)
    throw Error("Provide one or more nonoverlapping trial NDJSON files.");
  const observations = [],
    inputSha256 = [];
  for (const path of files) {
    const content = readFileSync(path);
    observations.push(
      ...content
        .toString("utf8")
        .split("\n")
        .filter(Boolean)
        .map((s) => JSON.parse(s)),
    );
    inputSha256.push(createHash("sha256").update(content).digest("hex"));
  }
  console.log(
    JSON.stringify(
      { inputSha256, ...summarizeLanguage(observations) },
      null,
      2,
    ),
  );
}
