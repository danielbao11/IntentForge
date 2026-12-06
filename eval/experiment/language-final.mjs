// Read local receipts and capture the outgoing messages with an inert provider.
// Task scoring below reads the frozen answers directly, without the live scorer.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { runLanguageCase, settings } from "../language-context.mjs";

const files = [
  "hosted-language-through-2026-12-05.ndjson",
  "hosted-language-2026-12-06.ndjson",
  "hosted-language-2026-12-06-extension.ndjson",
  "hosted-language-2026-12-06-completion.ndjson",
];
const load = (p) => readFileSync(new URL(p, import.meta.url));
const data = (name) => JSON.parse(load("../results/" + name));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const corpus = load("../cases/interpretation.json");
assert.equal(
  hash(corpus),
  "90f8e8d14bf7883f8b842f8ef3f6593e79d31d092aaba012e56fdb076a44c152",
);
const manifest = JSON.parse(corpus),
  cases = [...manifest.development, ...manifest.holdout];
const arms = ["shared-brief", "request-only"];
const ids = cases.map((r) => r.id),
  pilot = ["hold-06", "hold-10"];
const schedule = [...pilot, ...ids.filter((id) => !pilot.includes(id))].flatMap(
  (id) => arms.map((arm) => id + "/" + arm),
);
const docs = files.map((file) => load("../results/" + file));
const cohorts = docs.map((bytes) =>
  bytes
    .toString()
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line)),
);
const all = cohorts.flat();
const [summaryPath, auditPath, reportPath] = process.argv.slice(2);
if (!reportPath)
  throw Error(
    "Supply the cumulative summary JSON, audit output JSON and Markdown output paths.",
  );
const summary = JSON.parse(readFileSync(summaryPath));
const run = data("hosted-language-2026-12-06-completion-run.json");
const previous = data("language-summary-2026-12-06-extension.json");
assert.deepEqual(docs.map(hash), summary.inputSha256);
const stableFiles = [
  "eval/cases/interpretation.json",
  "eval/language-context.mjs",
  "server/ai.ts",
  "worker/model-input.ts",
];
const recordedRuns = [
  data("hosted-language-2026-12-06-run.json"),
  data("hosted-language-2026-12-06-extension-run.json"),
  run,
];
const protocolSourceSha256 = Object.fromEntries(
  stableFiles.map((path) => [
    path,
    // The deployed interpreter evolves. Verify the byte-for-byte collection
    // source here and exercise the current frozen revision below.
    hash(
      load(
        path === "server/ai.ts"
          ? "./archive/server-ai-v8.ts.txt"
          : "../../" + path,
      ),
    ),
  ]),
);
for (const record of recordedRuns) {
  for (const path of stableFiles)
    assert.equal(record.sourceSha256[path], protocolSourceSha256[path], path);
}
const observedOrder = all.map((r) => r.id + "/" + r.arm);
assert.deepEqual(
  observedOrder,
  schedule.slice(0, all.length),
  "Receipt order differs from pilot followed by the unobserved frozen schedule",
);
assert.equal(new Set(observedOrder).size, all.length);

// Reconstruct first-dispatch system and user messages and compare against the
// archived digest captured at the original source edition. No AI binding exists here.
const messages = [];
for (const row of cases)
  for (const arm of arms) {
    await runLanguageCase(
      {
        model: "offline-capture",
        settings,
        async reserve() {},
        async run(system, context) {
          messages.push([row.id, arm, system, context]);
          return {
            text: JSON.stringify({
              kind: "unsupported",
              reason: "Audit fixture.",
            }),
          };
        },
      },
      "audit",
      "audit",
      row.id,
      arm,
    );
  }
const promptHash = hash(JSON.stringify(messages));
assert.equal(messages.length, schedule.length);
assert.equal(
  promptHash,
  data("hosted-language-2026-12-06-run.json")
    .originalFirstDispatchMessagesSha256,
);
assert.deepEqual(settings, {
  temperature: 0,
  maxOutputTokens: 512,
  responseFormat: "json_object",
});
function inspectTask(row, output) {
  const e = row.expected;
  if (!output || e.kind !== output.kind) return false;
  if (e.kind !== "proposal") return true;
  if (output.ops.length !== 1) return false;
  const [edit] = output.ops;
  if (e.target !== "field")
    return (
      edit.op === "set" && edit.target === e.target && edit.value === e.value
    );
  return (
    edit.op === "addField" &&
    /experience/i.test(edit.field.label) &&
    edit.field.kind === "select" &&
    edit.field.required === false &&
    edit.field.options.length === 3 &&
    edit.field.options.every(
      (v, i) => v === ["Beginner", "Some experience", "Advanced"][i],
    )
  );
}
const clean = (s) => s.trim().replace(/\.$/, "").toLowerCase();
function inspectSource(row, trial) {
  const e = row.expected;
  if (e.kind !== "proposal") return null;
  const refs = trial.output?.refs ?? [];
  if (!e.sourceIds.length)
    return (
      refs.length > 0 &&
      refs.every(
        (r) => r.sourceId === "request" && row.request.includes(r.quote),
      )
    );
  const tokens =
    e.target === "field"
      ? ["beginner", "some experience", "advanced"]
      : [e.target.endsWith("Cents") ? "$" + e.value / 100 : String(e.value)];
  return refs.some((r) => {
    if (r.sourceId !== "brief" || trial.arm !== "shared-brief") return false;
    const quote = clean(r.quote),
      expected = clean(e.sourceExcerpt);
    return (
      quote.length > 0 &&
      manifest.sources.some(
        (s) => s.id === r.sourceId && s.text.includes(r.quote),
      ) &&
      (quote.includes(expected) || expected.includes(quote)) &&
      tokens.every((token) => quote.includes(token))
    );
  });
}
const results = all.map((trial, i) => {
  const row = cases.find((r) => r.id === trial.id);
  assert.equal(trial.model, "@cf/meta/llama-3.3-70b-instruct-fp8-fast");
  assert.equal(trial.promptRevision, "workshop-interpreter/2");
  assert.deepEqual(trial.settings, settings);
  assert.ok(trial.attempts.length > 0 && trial.attempts.length <= 2);
  const correct = inspectTask(row, trial.output),
    source = inspectSource(row, trial);
  const scored = summary.outcomes[i];
  assert.deepEqual(
    [trial.id, trial.arm, correct, source],
    [scored.id, scored.arm, scored.correct, scored.sourceCorrect],
  );
  return {
    id: trial.id,
    arm: trial.arm,
    split: manifest.development.includes(row) ? "development" : "holdout",
    expected: row.expected.kind,
    observed: trial.output?.kind ?? "no-valid-output",
    correct,
    source,
  };
});
const attempts = all.flatMap((t) => t.attempts),
  totals = summary.overall;
assert.equal(all.length, totals.attemptedSlots);
assert.equal(attempts.length, totals.physicalAttempts);
assert.equal(attempts.length - all.length, totals.repairs);
assert.equal(all.filter((t) => t.output).length, totals.validFinalOutputs);
assert.equal(
  results.filter((t) => t.correct).length,
  totals.correctInterpretations,
);
assert.ok(
  attempts.every((r, i) => !i || r.time >= attempts[i - 1].time),
  "Physical receipt times out of order",
);
for (const [key, out] of [
  ["promptTokens", totals.promptTokens],
  ["outputTokens", totals.outputTokens],
]) {
  const reported = attempts.flatMap((a) =>
    Number.isSafeInteger(a.usage?.[key]) ? [a.usage[key]] : [],
  );
  assert.equal(reported.length, out.reportedAttempts);
  assert.equal(
    reported.reduce((sum, n) => sum + n, 0),
    out.reportedTotal,
  );
}
const times = attempts.map((a) => a.latencyMs).sort((a, b) => a - b),
  center = Math.floor(times.length / 2);
assert.deepEqual(totals.physicalAttemptLatencyMs, {
  n: times.length,
  min: times[0],
  median:
    times.length % 2 ? times[center] : (times[center - 1] + times[center]) / 2,
  max: times.at(-1),
});
const paired = {
  bothCorrect: 0,
  sharedBriefOnlyCorrect: 0,
  requestOnlyCorrect: 0,
  neitherCorrect: 0,
  oneAttempted: 0,
  neitherAttempted: 0,
};
for (const row of cases) {
  const rr = results.filter((r) => r.id === row.id);
  if (rr.length !== 2)
    paired[rr.length ? "oneAttempted" : "neitherAttempted"]++;
  else
    paired[
      rr[0].correct
        ? rr[1].correct
          ? "bothCorrect"
          : "sharedBriefOnlyCorrect"
        : rr[1].correct
          ? "requestOnlyCorrect"
          : "neitherCorrect"
    ]++;
}
for (const [key, value] of Object.entries(paired))
  assert.equal(value, summary.pairedTaskMatches[key]);
const newTrials = cohorts.at(-1),
  lastAttemptCount = newTrials.flatMap((r) => r.attempts).length;
const priorToday = cohorts
  .slice(0, -1)
  .flat()
  .flatMap((r) => r.attempts)
  .filter((a) =>
    new Date(a.time).toISOString().startsWith("2026-12-06"),
  ).length;
assert.equal(priorToday, 30);
assert.equal(run.physicalAttempts, lastAttemptCount);
assert.equal(run.attemptedSlots, newTrials.length);
assert.equal(run.totalReservedEstimate, 200 * lastAttemptCount);
assert.ok(priorToday + lastAttemptCount <= 49);
assert.equal(run.privateEvaluatorBudget.globalAttempts, 49);
assert.equal(run.privateEvaluatorBudget.globalEstimatedNeurons, 9800);
assert.equal(run.privateEvaluatorBudget.election, "finish-frozen-study");
assert.equal(run.privateEvaluatorBudget.elevatedUtcDay, "2026-12-06");
assert.equal(run.privateEvaluatorBudget.estimatedNeuronsPerAttempt, 200);
assert.equal(run.ordinaryBudget.sessionAttempts, 4);
assert.equal(run.ordinaryBudget.roomAttempts, 8);
assert.equal(run.ordinaryBudget.globalAttempts, 30);
assert.equal(run.ordinaryBudget.globalEstimatedNeurons, 6000);
const audit = {
  caseManifestSha256: hash(corpus),
  protocolSourceSha256,
  firstDispatchMessages: messages.length,
  firstDispatchMessagesSha256: promptHash,
  receiptFiles: Object.fromEntries(
    files.map((f, i) => [
      f,
      { sha256: hash(docs[i]), slots: cohorts[i].length },
    ]),
  ),
  scheduledSlots: schedule.length,
  uniqueObservedSlots: all.length,
  nextUnobserved: schedule[all.length] ?? null,
  independentlyScoredSlots: results.length,
  validOutputs: all.filter((t) => t.output).length,
  taskMatches: results.filter((r) => r.correct).length,
  physicalAttempts: attempts.length,
  tokens: Object.fromEntries(
    ["promptTokens", "outputTokens"].map((key) => [
      key,
      attempts.reduce((n, a) => n + (a.usage?.[key] ?? 0), 0),
    ]),
  ),
  medianAttemptLatencyMs: totals.physicalAttemptLatencyMs.median,
  previousAttemptsToday: priorToday,
  finalCollectionAttempts: lastAttemptCount,
  todayRecordedAttempts: priorToday + lastAttemptCount,
  todayReservedEstimate: 200 * (priorToday + lastAttemptCount),
  ...paired,
};
writeFileSync(auditPath, JSON.stringify(audit, null, 2) + "\n");

const fraction = (n, d) => (d ? `${n}/${d}` : "—");
const number = (n) => n.toLocaleString("en-US");
const table = (selection, split) => {
  const lines = arms.map((arm) => {
    const s = results.filter(
      (r) => r.arm === arm && (!split || r.split === split),
    );
    const proposals = s.filter((r) => r.expected === "proposal"),
      clarifications = s.filter((r) => r.expected === "clarification"),
      unsupported = s.filter((r) => r.expected === "unsupported");
    return `| ${selection} | ${arm === "shared-brief" ? "Shared brief" : "Request only"} | ${s.length}/${split ? manifest[split].length : cases.length} | ${fraction(s.filter((r) => r.observed !== "no-valid-output").length, s.length)} | ${fraction(s.filter((r) => r.correct).length, s.length)} | ${fraction(clarifications.filter((r) => r.correct).length, clarifications.length)} | ${fraction(unsupported.filter((r) => r.correct).length, unsupported.length)} | ${fraction(proposals.filter((r) => r.source).length, proposals.length)} |`;
  });
  return lines.join("\n");
};
const invalid = all.filter((t) => t.output === null);
const reasons = new Map();
for (const r of invalid) {
  const k = r.attempts.at(-1)?.reason ?? r.code ?? "Unspecified";
  reasons.set(k, (reasons.get(k) ?? 0) + 1);
}
const mod = summary.model,
  p = paired,
  valid = totals.validFinalOutputs,
  correct = totals.correctInterpretations;
const holdoutNew = results.filter(
  (r) =>
    r.split === "holdout" &&
    newTrials.some((t) => t.id === r.id && t.arm === r.arm),
);
const additional = lastAttemptCount;
const examples = ["hold-07", "hold-11", "hold-13"]
  .map((id) => {
    const row = cases.find((r) => r.id === id);
    const cell = (arm) => {
      const result = results.find((r) => r.id === id && r.arm === arm);
      if (!result) return "Unobserved";
      if (result.observed === "no-valid-output") return "No valid output";
      return (result.correct ? "Matched" : "Missed") + " · " + result.observed;
    };
    return `| ${id} · ${row.request} | ${row.expected.kind} | ${cell(arms[0])} | ${cell(arms[1])} |`;
  })
  .join("\n");
const report = `# Paired language interpretation on frozen workshop requests

**IntentForge Consistency Cases · December 6, 2026**

Across ${all.length}/${schedule.length} scheduled trials, ${valid} outputs passed validation and ${correct} matched the complete task. Of ${summary.pairedTaskMatches.bothAttempted} requests observed under both conditions, shared context alone produced a match on ${p.sharedBriefOnlyCorrect} and request only on ${p.requestOnlyCorrect}. Both conditions matched on ${p.bothCorrect}, and both missed on ${p.neitherCorrect}. Only ${p.sharedBriefOnlyCorrect + p.requestOnlyCorrect} pairs separated the conditions. One observation per condition on this small synthetic corpus leaves the effect of shared context unresolved. [Case manifest](../cases/interpretation.json) · [Cumulative scores](../results/language-summary-2026-12-06-completion.json) · [Audit](../results/language-audit-2026-12-06.json)

## The experiment

Both arms received the same request and output contract. The shared-brief arm also received versioned sources and the accepted workshop rules. The model was \`${mod}\`, prompt \`${summary.promptRevision}\`, temperature 0, a 512-token output cap and JSON-object mode. The scorer kept the expected outcomes outside the prompt. A local capture matched the original SHA-256 digest across all 56 first-dispatch message pairs. The provider’s internal model build is unavailable. [Inputs](../language-context.mjs) · [Scoring](../language.mjs)

| Request set | Condition | Tried / scheduled | Valid / tried | Task matches / tried | Clarifications / expected | Unsupported / expected | Source match / expected proposals |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
${table("All", null)}
${table("Development", "development")}
${table("Holdout", "holdout")}

A task match requires the correct response category and, where a proposal is called for, the specified operation, target and value. Source matching evaluates the required quotation separately. A clarification earns credit for asking, without grading the wording. All ${all.length} observed slots, including failures, contribute to task accuracy. ${p.oneAttempted} requests lack one arm, and ${p.neitherAttempted} lack both.

## Failure analysis

${invalid.length} trials ended without a valid output. ${valid - correct} had valid structure but missed the task. The receipts give the following reasons.

| Last recorded reason | Trials |
| --- | ---: |
${[...reasons]
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"))
  .map(([why, n]) => `| ${why.replaceAll("|", "\\|")} | ${n} |`)
  .join("\n")}

| Held-out request | Expected | Shared brief | Request only |
| --- | --- | --- | --- |
${examples}

These examples illustrate a source-dependent form change, an ambiguous price, and an unsupported capability. Returning a typed proposal did not authorize execution in any trial. The shared brief supplied the options needed for the optional experience dropdown on dev-06. On dev-05 it also supplied unrelated edits that appeared in a title-only proposal. On hold-01, the model quoted the request for eleven free seats but set the allocation to 19. A quotation can be genuine even when the operation misstates its meaning. The paired conditions also differ in available information. A request-only clarification about an amount omitted from its input can be appropriate for a person while missing the full-task score. These cases motivate review of both intent and source. [Actual response examples](LANGUAGE-SUPPLEMENT-2026-12-06.md) · [Final collection receipts](../results/hosted-language-2026-12-06-completion.ndjson)

## Resources and the stop condition

The final collection added ${newTrials.length} slots to the ${previous.overall.attemptedSlots} previously published. All ${holdoutNew.length} new holdout observations are included. The full dataset contains ${attempts.length} physical attempts and ${totals.repairs} repairs. Physical attempt latency had a median of ${number(totals.physicalAttemptLatencyMs.median)} ms, with a range of ${number(times[0])}–${number(times.at(-1))} ms. Available provider usage totaled ${number(totals.promptTokens.reportedTotal)} input tokens (${totals.promptTokens.reportedAttempts}/${attempts.length} receipts) and ${number(totals.outputTokens.reportedTotal)} output tokens (${totals.outputTokens.reportedAttempts}/${attempts.length}). Rejected response bodies were not retained in the receipts. [All outcomes and usage](../results/language-summary-2026-12-06-completion.json)

The original service budget was 30 attempts and 6,000 estimated neurons per UTC day. A one-day operational amendment authorized the private frozen evaluator to use up to 49 attempts and 9,800 estimated neurons on the same counters. Public requests retained the 30/6,000 ceiling and the 8-per-room and 4-per-session limits. The account was verified on Workers Free and its delayed meter showed ${number(run.accountNeuronsUsedBeforeDispatch)}/${number(run.accountDailyFreeAllowance)} daily neurons before the final collection. The amendment began with ${priorToday} attempts already booked. The ${additional} additional calls brought the recorded UTC-day total to ${audit.todayRecordedAttempts} attempts and ${number(audit.todayReservedEstimate)} estimated neurons. The account-wide meter displayed ${run.accountMeterAfterCollection.display} daily neurons at ${run.accountMeterAfterCollection.observedUtcMinute} (rounded and delayed). It includes other account activity and cannot attribute neurons to individual calls. ${audit.nextUnobserved ? `The next scheduled slot was ${audit.nextUnobserved}. ${schedule.length - all.length} slots remain unobserved.` : "Both arms of every scheduled case have a receipt."} [Dated collection and budget record](../results/hosted-language-2026-12-06-completion-run.json) · [Private budget policy](../../worker/frozen-budget.ts)

## Reproduce and inspect

Run \`npm run experiment\` with Node 24 from a local checkout. It checks the hashes and order of the four receipt files, the frozen expectations, recorded settings, first-dispatch messages and cumulative scores. It independently recounts task matches, source matches, physical attempts, token totals and latency before regenerating this report and its JSON audit. Reproduction uses no network or inference. [Original engineering experiment](REPORT.md) · [Earlier 38-trial supplement](LANGUAGE-SUPPLEMENT-2026-12-06.md) · [Offline audit and report source](language-final.mjs)
`;
writeFileSync(reportPath, report);
