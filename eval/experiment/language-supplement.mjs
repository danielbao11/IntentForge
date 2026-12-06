import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const label = {
  "shared-brief": "Shared brief",
  "request-only": "Request only",
  development: "Development",
  holdout: "Holdout",
};
const ratio = (n, d) => (d ? `${n}/${d}` : "—");
const tableRow = (a) =>
  `| ${label[a.arm ?? a.split]} | ${ratio(a.attemptedSlots, a.scheduledSlots)} | ${ratio(a.validFinalOutputs, a.attemptedSlots)} | ${ratio(a.correctInterpretations, a.attemptedSlots)} | ${ratio(a.correctClarifications, a.expectedClarificationsAttempted)} | ${ratio(a.proposalsWithCorrectSource, a.expectedProposalsAttempted)} |`;

export function languageSupplement(study, earlier, extension, run) {
  const now = study.overall,
    previous = earlier.overall,
    pairs = study.pairedTaskMatches;
  const extSlots = now.attemptedSlots - previous.attemptedSlots;
  if (
    run.attemptedSlots !== extSlots ||
    run.physicalAttempts !==
      extension.reduce((n, r) => n + r.attempts.length, 0) ||
    run.totalReservedEstimate !==
      run.reservedEstimatePerAttempt * run.physicalAttempts
  )
    throw Error("Collection metadata disagrees with receipts.");
  if (
    extSlots <= 0 ||
    study.model !== earlier.model ||
    study.promptRevision !== earlier.promptRevision
  )
    throw Error(
      "Expected additional observed slots under the original frozen configuration.",
    );
  const n = new Intl.NumberFormat("en-US");
  const comma = (value) => n.format(value);
  const lat = now.physicalAttemptLatencyMs;
  const observed = study.outcomes.filter((row) => row.physicalAttempts > 0);
  const invalid = observed.filter((r) => r.observedKind === "no-valid-output");
  const wrongValid = observed.filter(
    (r) => r.observedKind !== "no-valid-output" && !r.correct,
  );
  const reasons = new Map();
  // Count one final failure per slot. A failed initial attempt followed by a valid
  // repair contributes to the repair count and final-output score instead.
  for (const r of invalid) {
    const reason = r.reasons.at(-1) || r.code || "No usable final response";
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  const reasonRows = [...reasons]
    .sort(([a, na], [b, nb]) => nb - na || a.localeCompare(b, "en"))
    .map(([k, v]) => `| ${String(k).replaceAll("|", "\\|")} | ${v} |`)
    .join("\n");
  const manifest = JSON.parse(
    readFileSync(new URL("../cases/interpretation.json", import.meta.url)),
  );
  const manifestRows = [...manifest.development, ...manifest.holdout];
  const examples = ["dev-05", "dev-06", "hold-01", "hold-06"]
    .map((id) => {
      const row = manifestRows.find((r) => r.id === id);
      const status = (arm) => {
        const r = observed.find((r) => r.id === id && r.arm === arm);
        if (!r) return "Unobserved";
        if (r.observedKind === "no-valid-output") return "No valid output";
        return (r.correct ? "Matched" : "Missed") + " · " + r.observedKind;
      };
      return `| ${row.id} · ${row.request} | ${status("shared-brief")} | ${status("request-only")} |`;
    })
    .join("\n");
  const scopedExample = extension.find(
    (r) => r.id === "dev-05" && r.arm === "shared-brief",
  );
  const edits = scopedExample?.output?.ops?.map((op) =>
    op.op === "set"
      ? `set \`${op.target}\` to \`${JSON.stringify(op.value)}\``
      : `add the \`${op.field.label}\` field`,
  );
  const exampleNote =
    edits?.length > 1
      ? `For the title-only request, the shared-brief response returned three operations (${edits.join(", ")}). The operations passed schema validation together. Only the title change matched the request. This is a case where additional context supplied plausible edits outside the requested scope.`
      : "";
  const seatProposal = extension.find(
    (r) => r.id === "hold-01" && r.arm === "shared-brief",
  )?.output;
  const seatEdit = seatProposal?.ops?.find((op) => op.target === "freePlaces");
  const seatRef = seatProposal?.refs?.find((r) => r.sourceId === "request");
  const seatNote =
    seatEdit && seatRef
      ? `For the free-seat request, the model cited “${seatRef.quote}” and returned the value ${seatEdit.value}. That quotation exists verbatim. The requested allocation is eleven. An exact source check alone leaves this numerical error undetected.`
      : "";
  const failureTable = reasonRows
    ? `\n\n| Last recorded reason | Slots |\n| --- | ---: |\n${reasonRows}`
    : "";
  return `# How often did shared context help interpret a workshop request?

**Language experiment supplement · December 6, 2026**

The extended collection adds ${extSlots} observed trials to the ${previous.attemptedSlots} in the original engineering report. Across ${pairs.bothAttempted} requests observed under both conditions, only the shared-brief response matched the frozen task in ${pairs.sharedBriefOnlyCorrect} pairs, and only the request-only response matched in ${pairs.requestOnlyCorrect}. Both matched in ${pairs.bothCorrect} pairs and neither matched in ${pairs.neitherCorrect}. ${pairs.oneAttempted} requests had a single observed arm and ${pairs.neitherAttempted} had neither. [Original report](REPORT.md) · [Observation ledger](../results/hosted-language-2026-12-06-extension.ndjson) · [Aggregate scores](../results/language-summary-2026-12-06-extension.json)

## What was measured

The protocol specifies 12 development and 16 held-out synthetic requests. Each request uses the same frozen interpreter, ${study.model}, temperature ${study.settings.temperature}, a ${study.settings.maxOutputTokens}-token limit and JSON-object output. Both conditions supply the request and application schema. One includes the shared brief and accepted decisions. The expected answers stay in the local scorer. The model and prompt revision \`${study.promptRevision}\` are fixed across collection dates. [Case manifest](../cases/interpretation.json) · [Protocol and scoring](../LIVE.md)

| Condition or split | Tried / scheduled | Valid / tried | Task matches / tried | Clarifications matched / expected | Source matched / expected proposal |
| --- | ---: | ---: | ---: | ---: | ---: |
${[...study.byArm, ...study.bySplit].map(tableRow).join("\n")}

The first two rows group trials by input condition. The last two group the same trials by corpus split. A valid output passed the response contract. A task match satisfies the expected variant and, for proposals, the expected operation, target and value. Source scoring checks the required reference independently. A proposal grounded entirely in the request must cite the request at least once and cite only that source. Clarification scoring checks whether the model asked, without grading the wording or options.

## What the two conditions returned

| Frozen case and original request | Shared brief | Request only |
| --- | --- | --- |
${examples}

${exampleNote}

${seatNote}

## Where responses fell short

${now.correctInterpretations} of ${now.attemptedSlots} observed trials matched the task. ${invalid.length} trials yielded no valid final response. ${wrongValid.length} yielded valid responses that missed the task. Errors are retained in the scorer’s denominator.${failureTable}

## Resources and limits

${now.attemptedSlots}/${now.scheduledSlots} arm–case slots ran, using ${now.physicalAttempts} physical attempts and ${now.repairs} repairs across collection dates. ${now.providerResponses} attempts received a provider response. Recorded attempt latency had a median of ${comma(lat.median)} ms and ranged from ${comma(lat.min)} to ${comma(lat.max)} ms across ${lat.n} measurements. Usage receipts cover ${now.promptTokens.reportedAttempts}/${now.physicalAttempts} attempts for input and ${now.outputTokens.reportedAttempts}/${now.physicalAttempts} for output, totaling ${comma(now.promptTokens.reportedTotal)} input and ${comma(now.outputTokens.reportedTotal)} output tokens. Each physical attempt reserved 200 estimated neurons. Reservations, reported tokens and the provider’s delayed account-wide neuron meter are separate measurements. [Collection conditions and stop receipt](../results/hosted-language-2026-12-06-extension-run.json) · [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

The private evaluator entered the extended run with ${run.previousAttemptsInSameEvaluatorUtcBucket} physical reservations already charged to its UTC-day counter. Its next ${run.physicalAttempts} attempts reserved ${comma(run.totalReservedEstimate)} estimated neurons. The shared authority refused ${run.firstUnrunSlot.id}/${run.firstUnrunSlot.arm} before dispatch with the daily ceiling at ${run.privateEvaluatorBudget.globalAttempts} attempts and ${comma(run.privateEvaluatorBudget.globalEstimatedNeurons)} estimated neurons. The schedule has ${now.unattemptedSlots} unobserved slots. The ordering was fixed and each observed condition ran once per case. These counts describe single observations of the frozen v2 interpreter on synthetic requests. Estimating effects for a wider population or a newer public interpreter requires separate observations. A request-only response can reasonably ask for an amount absent from its input and still miss the full-task target. [Model inputs](../language-context.mjs) · [Scorer](../language.mjs)

Cloudflare’s delayed daily account meter read ${run.accountNeuronsUsedBeforeDispatch} before the batch and ${run.postRunAccountMeter.neuronsUsedToday} of ${run.postRunAccountMeter.dailyAllowance.toLocaleString("en-US")} after it. Per-request neuron usage was unavailable.

## Reproduce the tables

From a Node 24 checkout, run the offline experiment. It validates the physical-attempt records, rescores all observed slots, checks the archived scores, and regenerates this supplement in its output directory.

\`\`\`sh
npm run experiment
\`\`\`
`;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [summary, prior, receipts, run] = process.argv.slice(2);
  if (!summary || !prior || !receipts || !run)
    throw Error(
      "Supply the new and previous summary JSON files and extension receipts and run metadata.",
    );
  process.stdout.write(
    languageSupplement(
      ...[summary, prior].map((p) => JSON.parse(readFileSync(p))),
      readFileSync(receipts, "utf8")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line)),
      JSON.parse(readFileSync(run)),
    ),
  );
}
