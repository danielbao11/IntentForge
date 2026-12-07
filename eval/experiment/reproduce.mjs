// Run the released experiment offline. Historical provider observations are inputs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const args = process.argv.slice(2);
if (args.length > 1)
  throw Error("Usage: npm run experiment -- [new-output-directory]");
const output = args.length
  ? resolve(args[0])
  : mkdtempSync(join(tmpdir(), "intentforge-study-"));
if (args.length) mkdirSync(output); // Preserve archived measurements and previous runs.
const file = (name) => join(output, name);
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const archive = (name) => join(repo, "eval/results", name);
const sha = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");

function run(script, args, log) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: repo,
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  writeFileSync(file(log), result.stdout || "");
  if (result.error || result.status !== 0) {
    process.stderr.write(result.stderr || "");
    throw result.error || Error(script + " failed; inspect " + file(log));
  }
}

console.log("Experiment outputs:", output);
run("eval/run.mjs", ["--output", file("comparison.json")], "comparison.log");
run(
  "eval/interaction-study.mjs",
  [
    "--output",
    file("interaction-summary.json"),
    file("interaction-cases.ndjson"),
  ],
  "interaction.log",
);
run(
  "eval/approval-systems.mjs",
  [file("approval-systems.json")],
  "approval.log",
);
const extensionReceipts = archive(
  "hosted-language-2026-12-06-extension.ndjson",
);
const originalReceipts = [
  archive("hosted-language-through-2026-12-05.ndjson"),
  archive("hosted-language-2026-12-06.ndjson"),
];
run("eval/language-summary.mjs", originalReceipts, "language-summary.json");
run(
  "eval/language-summary.mjs",
  [...originalReceipts, extensionReceipts],
  "language-summary-extension.json",
);
run(
  "eval/experiment/language-supplement.mjs",
  [
    file("language-summary-extension.json"),
    file("language-summary.json"),
    extensionReceipts,
    archive("hosted-language-2026-12-06-extension-run.json"),
  ],
  "LANGUAGE-SUPPLEMENT-2026-12-06.md",
);
const completionReceipts = archive(
  "hosted-language-2026-12-06-completion.ndjson",
);
run(
  "eval/language-summary.mjs",
  [...originalReceipts, extensionReceipts, completionReceipts],
  "language-summary-completion.json",
);
run(
  "eval/experiment/language-final.mjs",
  [
    file("language-summary-completion.json"),
    file("language-audit.json"),
    file("LANGUAGE-RESULTS-2026-12-06.md"),
  ],
  "language-audit.log",
);
const completion = read(file("language-summary-completion.json"));
const fresh = (name) => join(repo, "eval/fresh/results", name);
run("eval/fresh/score.mjs", [fresh("receipts.ndjson")], "fresh-scores.json");
assert.deepEqual(read(file("fresh-scores.json")), read(fresh("scores.json")));
run("eval/fresh/replay.mjs", [fresh("receipts.ndjson")], "fresh-replay.json");
const freshRun = read(fresh("run.json"));
const freshReplay = read(file("fresh-replay.json"));
assert.equal(freshRun.budget.unresolvedSlots, 0);
assert.equal(freshReplay.receipts, freshRun.receiptCount);
assert.equal(
  freshReplay.physicalPromptsAndResponsesReplayed,
  freshRun.budget.physicalDebits,
);
const transfer = (name) => join(repo, "eval/transfer/results", name);
for (const [script, summary] of [
  ["score", "scores.json"],
  ["decoder-check", "matched-responses.json"],
]) {
  run(
    "eval/transfer/" + script + ".mjs",
    [transfer("receipts.ndjson")],
    "transfer-" + summary,
  );
  assert.deepEqual(read(file("transfer-" + summary)), read(transfer(summary)));
}
run(
  "eval/transfer/replay.mjs",
  [transfer("receipts.ndjson")],
  "transfer-replay.json",
);
const transferReplay = read(file("transfer-replay.json"));
const transferRun = read(transfer("run.json"));
assert.equal(transferRun.budget.unresolvedSlots, 0);
assert.equal(transferReplay.receipts, transferRun.receiptCount);
assert.equal(
  transferReplay.physicalPromptsAndResponsesReplayed,
  transferRun.budget.physicalDebits,
);
const generalization = (name) =>
  join(repo, "eval/generalization/results", name);
assert.equal(
  sha(generalization("receipts.ndjson")),
  "e3aca62fa141f266028a990d8635f22df7ea5a872aecc4e53b8def785eb0c893",
  "Published response bytes changed",
);
const generalRun = read(generalization("run.json"));
for (const name of [
  "DESIGN.md",
  "inputs.json",
  "expected.json",
  "protocol.mjs",
  "score.mjs",
]) {
  const path = "eval/generalization/" + name;
  assert.equal(sha(join(repo, path)), generalRun.sourceHashes[path], path);
}
run(
  "eval/generalization/score.mjs",
  [generalization("receipts.ndjson"), generalization("run.json")],
  "generalization.json",
);
const generalScores = read(file("generalization.json"));
assert.deepEqual(generalScores, read(generalization("scores.json")));
run(
  "eval/generalization/development-replay.mjs",
  [],
  "development-replay.json",
);
assert.deepEqual(
  read(file("development-replay.json")),
  read(generalization("development-replay.json")),
);
const pricing = (name) => join(repo, "eval/pricing/results", name);
assert.equal(
  sha(pricing("receipts.ndjson")),
  "208c84dd55800cbe714c6e32d0d8f397b037d138417cae127493732afad8e457",
  "Pricing response archive changed",
);
const priceRun = read(pricing("run.json"));
for (const name of [
  "DESIGN.md",
  "inputs.json",
  "expected.json",
  "protocol.mjs",
  "score.mjs",
]) {
  const path = "eval/pricing/" + name;
  assert.equal(sha(join(repo, path)), priceRun.sourceHashes[path], path);
}
run(
  "eval/pricing/score.mjs",
  [pricing("receipts.ndjson"), pricing("run.json")],
  "pricing.json",
);
const priceScores = read(file("pricing.json"));
assert.deepEqual(priceScores, read(pricing("scores.json")));
run("eval/pricing/regression.mjs", [], "pricing-regression.json");
assert.deepEqual(
  read(file("pricing-regression.json")),
  read(pricing("regression.json")),
);
const confirmation = (name) =>
  join(repo, "eval/price-confirmation/results", name);
const finalRun = read(confirmation("run.json"));
for (const study of ["pricing", "price-confirmation"]) {
  run("eval/pricing/diagnose.mjs", [study], study + "-diagnosis.json");
  assert.deepEqual(
    read(file(study + "-diagnosis.json")),
    read(join(repo, "eval", study, "results/diagnosis.json")),
  );
}
assert.equal(
  sha(confirmation("receipts.ndjson")),
  "e801076f5621abe4d8755338c51fe10aeba57c35e13ba2c34511146c1df1b0cb",
  "Confirmation receipts changed",
);
for (const name of [
  "DESIGN.md",
  "inputs.json",
  "expected.json",
  "protocol.mjs",
  "score.mjs",
]) {
  const path = "eval/price-confirmation/" + name;
  assert.equal(sha(join(repo, path)), finalRun.sourceHashes[path], path);
}
run(
  "eval/price-confirmation/score.mjs",
  [confirmation("receipts.ndjson"), confirmation("run.json")],
  "price-confirmation.json",
);
const confirmationScores = read(file("price-confirmation.json"));
assert.deepEqual(confirmationScores, read(confirmation("scores.json")));
run(
  "eval/pricing/regression.mjs",
  ["--revision=13"],
  "confirmation-regression.json",
);
assert.deepEqual(
  read(file("confirmation-regression.json")),
  read(confirmation("regression.json")),
);
const expansion = (name) => join(repo, "eval/price-expansion/results", name);
const expansionRun = read(expansion("run.json"));
assert.equal(
  sha(expansion("receipts.ndjson")),
  "d6f9f7529647a1b78cebb9884affc2e2dc86949db6c9ae6da1da3caa45685bdf",
  "Price expansion receipts changed",
);
assert.equal(
  sha(expansion("run.json")),
  "d77a08855a46b7c30b13f7ed5dd3e3035a712d88d340f442ab983bbe01b08c76",
  "Price expansion schedule or budget changed",
);
for (const name of [
  "DESIGN.md",
  "inputs.json",
  "expected.json",
  "score.mjs",
  "protocol.mjs",
  "collect.mjs",
]) {
  const path = "eval/price-expansion/" + name;
  assert.equal(sha(join(repo, path)), expansionRun.sourceHashes[path], path);
}
run(
  "eval/price-expansion/score.mjs",
  [expansion("receipts.ndjson"), expansion("run.json")],
  "price-expansion.json",
);
const expansionScores = read(file("price-expansion.json"));
assert.deepEqual(expansionScores, read(expansion("scores.json")));
run(
  "eval/pricing/diagnose.mjs",
  ["price-expansion"],
  "price-expansion-diagnosis.json",
);
assert.deepEqual(
  read(file("price-expansion-diagnosis.json")),
  read(expansion("diagnosis.json")),
);
run(
  "eval/price-expansion/regression.mjs",
  [],
  "price-expansion-regression.json",
);
assert.deepEqual(
  read(file("price-expansion-regression.json")),
  read(expansion("regression.json")),
);
run(
  "eval/price-grounding/regression.mjs",
  [],
  "price-grounding-regression.json",
);
assert.deepEqual(
  read(file("price-grounding-regression.json")),
  read(join(repo, "eval/price-grounding/results/regression.json")),
  "The 308 archived interpretations or citations changed",
);

const grounding = (name) => join(repo, "eval/price-grounding/results", name);
const groundingRun = read(grounding("run.json"));
assert.equal(
  sha(grounding("receipts.ndjson")),
  "8ebc6bfec00367b87b788130f46f95f96fbf2dd71f50cbb50b581041979d2b50",
  "price-grounding receipts changed",
);
assert.equal(
  sha(grounding("run.json")),
  "05488642ff7ee2675fa122b04dda485a6d3193baaa078794adb88b94e3fec614",
  "price-grounding metadata changed",
);
for (const path of Object.keys(groundingRun.sourceHashes).filter(
  (p) =>
    p.startsWith("eval/price-grounding/") ||
    p.startsWith("eval/matched-pricing/"),
)) {
  assert.equal(sha(join(repo, path)), groundingRun.sourceHashes[path], path);
}
run(
  "eval/price-grounding/score.mjs",
  [grounding("receipts.ndjson"), grounding("run.json")],
  "price-grounding-score.json",
);
const groundingScores = read(file("price-grounding-score.json"));
assert.deepEqual(groundingScores, read(grounding("scores.json")));
const groundingStatus = read(grounding("collection-status.json"));
assert.equal(groundingStatus.scheduledRequests, groundingRun.schedule.length);
assert.equal(
  groundingStatus.physicalCalls,
  groundingScores.modelCalls.physical,
);
assert.equal(
  groundingStatus.assessedPairs,
  groundingScores.paired.completePairs,
);
assert.equal(groundingStatus.exactScore, groundingScores.arms.candidate.exact);
assert.equal(
  groundingStatus.sourceScore,
  groundingScores.arms.candidate.groundedExactProposals,
);

run(
  "eval/pricing/diagnose.mjs",
  ["price-grounding"],
  "price-grounding-diagnosis.json",
);
assert.deepEqual(
  read(file("price-grounding-diagnosis.json")),
  read(grounding("diagnosis.json")),
);

const reservePricing = (name) =>
  join(repo, "eval/price-grounding-reserve/results", name);
const reservePricingRun = read(reservePricing("run.json"));
assert.equal(
  sha(reservePricing("receipts.ndjson")),
  "68c288ed490999449a4628a0ddfb2e8614b685e8e82b4e4b964ccb0538673ea1",
  "price-grounding-reserve receipts changed",
);
assert.equal(
  sha(reservePricing("run.json")),
  "0a23c3ed7f42c5c7cf9a03a0c341f203a5c4daa65e94a36ee666fe3b08e6c79c",
  "price-grounding-reserve metadata changed",
);
for (const path of Object.keys(reservePricingRun.sourceHashes).filter(
  (p) =>
    p.startsWith("eval/price-grounding-reserve/") ||
    p.startsWith("eval/matched-pricing/"),
)) {
  assert.equal(
    sha(join(repo, path)),
    reservePricingRun.sourceHashes[path],
    path,
  );
}
run(
  "eval/price-grounding-reserve/score.mjs",
  [reservePricing("receipts.ndjson"), reservePricing("run.json")],
  "price-grounding-reserve-score.json",
);
const reservePricingScores = read(file("price-grounding-reserve-score.json"));

const reserveControlStatus = read(reservePricing("collection-status.json"));
assert.equal(
  reserveControlStatus.scheduledRequests,
  reservePricingRun.schedule.length,
);
assert.equal(
  reserveControlStatus.physicalCalls,
  reservePricingScores.modelCalls.physical,
);
assert.equal(
  reserveControlStatus.assessedPairs,
  reservePricingScores.paired.completePairs,
);
assert.equal(
  reserveControlStatus.exactScore,
  reservePricingScores.arms.candidate.exact,
);
assert.equal(
  reserveControlStatus.sourceScore,
  reservePricingScores.arms.candidate.groundedExactProposals,
);
run("eval/price-expansion/adjacent.mjs", ["--v16"], "v16-adjacent.json");
assert.deepEqual(
  read(file("v16-adjacent.json")),
  read(reservePricing("adjacent.json")),
);
run(
  "eval/price-grounding-metamorphic/run.mjs",
  ["--v16"],
  "v16-metamorphic.json",
);
const { cases: reserveMetamorphCases, ...reserveMetamorphicSummary } = read(
  file("v16-metamorphic.json"),
);
assert.equal(reserveMetamorphCases.length, 156);
assert.deepEqual(
  reserveMetamorphicSummary,
  read(reservePricing("metamorphic-summary.json")),
);
run(
  "eval/price-grounding-reserve/release-replay.mjs",
  [],
  "post-study-price-replay.json",
);
assert.deepEqual(
  read(file("post-study-price-replay.json")),
  read(reservePricing("post-study.json")),
  "The separately labeled 16.1 post-study release replay changed",
);
run(
  "eval/price-grounding-reserve/release-replay.mjs",
  ["--v16.2"],
  "post-study-price-replay-16.2.json",
);
assert.deepEqual(
  read(file("post-study-price-replay-16.2.json")),
  read(reservePricing("post-study-16.2.json")),
  "The 16.2 pre-model release replay changed",
);

run(
  "eval/price-grounding-reserve/release-replay.mjs",
  ["--v17"],
  "post-study-price-replay-17.json",
);
assert.deepEqual(
  read(file("post-study-price-replay-17.json")),
  read(reservePricing("post-study-17.json")),
  "The revision 17 historical price and source replay changed",
);

assert.deepEqual(reservePricingScores, read(reservePricing("scores.json")));
run(
  "eval/pricing/diagnose.mjs",
  ["price-grounding-reserve"],
  "price-grounding-reserve-diagnosis.json",
);
assert.deepEqual(
  read(file("price-grounding-reserve-diagnosis.json")),
  read(reservePricing("diagnosis.json")),
);
run(
  "eval/price-grounding-reserve/regression.mjs",
  [],
  "price-grounding-reserve-regression.json",
);
assert.deepEqual(
  read(file("price-grounding-reserve-regression.json")),
  read(reservePricing("regression.json")),
);

assert.deepEqual(
  completion,
  read(archive("language-summary-2026-12-06-completion.json")),
  "Final cumulative score changed",
);
assert.deepEqual(
  read(file("language-audit.json")),
  read(archive("language-audit-2026-12-06.json")),
  "Independent receipt audit changed",
);
assert.equal(
  sha(file("LANGUAGE-RESULTS-2026-12-06.md")),
  sha(join(repo, "eval/experiment/LANGUAGE-RESULTS-2026-12-06.md")),
  "Final interpretation report differs from the receipts",
);
for (const name of ["flagship", "capacity-expense-cent", "four-older-quotes"]) {
  run(
    "eval/replay.mjs",
    ["eval/counterexamples/" + name + ".json"],
    name + ".log",
  );
}
const rows = read(file("interaction-summary.json"));
assert.equal(sha(file("interaction-cases.ndjson")), rows.ledgerSha256);
assert.equal(
  rows.ledgerSha256,
  read(archive("interaction-summary.json")).ledgerSha256,
  "Case verdicts differ from the published ledger",
);
assert.deepEqual(
  read(file("language-summary.json")),
  read(archive("language-summary-2026-12-06.json")),
  "Frozen observation scoring changed",
);
const extension = read(file("language-summary-extension.json"));
assert.deepEqual(
  extension,
  read(archive("language-summary-2026-12-06-extension.json")),
  "Extended observation scoring changed",
);
assert.equal(
  sha(file("LANGUAGE-SUPPLEMENT-2026-12-06.md")),
  sha(join(repo, "eval/experiment/LANGUAGE-SUPPLEMENT-2026-12-06.md")),
  "The published language supplement differs from the current evidence",
);

const metamorphs = (name) =>
  join(repo, "eval/price-grounding-metamorphic", name);
assert.equal(
  sha(metamorphs("manifest.json")),
  "9afbf0e5f15a2df9e25073ab3dfbfc6492fdc56fcc5992ac9dad868c7f2de3ce",
  "Offline metamorphic cases changed",
);
run("eval/price-grounding-metamorphic/run.mjs", [], "price-metamorphs.json");
const controlledPriceResults = read(file("price-metamorphs.json"));
assert.deepEqual(
  controlledPriceResults,
  read(metamorphs("results/measured.json")),
);

run(
  "eval/price-transfer-17/reproduce.mjs",
  [],
  "price-transfer-17-summary.json",
);
run(
  "eval/price-grounding-reserve/release-replay.mjs",
  ["--v17.1"],
  "post-study-price-replay-17.1.json",
);
assert.deepEqual(
  read(file("post-study-price-replay-17.1.json")),
  read(reservePricing("post-study-17.1.json")),
  "The 17.1 archived 476-request release replay changed",
);
run(
  "eval/price-transport-17-2/reproduce.mjs",
  [],
  "price-transport-17.2-summary.json",
);
run(
  "eval/price-grounding-reserve/release-replay.mjs",
  ["--v17.2"],
  "post-study-price-replay-17.2.json",
);
assert.deepEqual(
  read(file("post-study-price-replay-17.2.json")),
  read(reservePricing("post-study-17.2.json")),
  "The 17.2 archived 476-request release replay changed",
);
const trial = read(file("approval-systems.json"));
const comparison = read(file("comparison.json"));
const git = spawnSync("git", ["rev-parse", "--verify", "HEAD"], {
  cwd: repo,
  encoding: "utf8",
});
const provenance = {
  generatedAt: new Date().toISOString(),
  checkout: git.status === 0 ? git.stdout.trim() : null,
  node: process.version,
  sqlite: process.versions.sqlite,
  platform: process.platform,
  arch: process.arch,
  checker: rows.checkerVersion,
  seeds: comparison.seeds,
  ledgerSha256: rows.ledgerSha256,
  manifests: comparison.manifestHashes,
  approvalProtocolSha256: trial.protocolHash,
  sourceFiles: comparison.sourceFiles,
  languageReceiptSha256: completion.inputSha256,
  freshReceiptSha256: sha(fresh("receipts.ndjson")),
  transferReceiptSha256: sha(transfer("receipts.ndjson")),
  generalizationReceiptSha256: sha(generalization("receipts.ndjson")),
  pricingReceiptSha256: sha(pricing("receipts.ndjson")),
  priceConfirmationReceiptSha256: sha(confirmation("receipts.ndjson")),
  priceExpansionReceiptsSha256: sha(expansion("receipts.ndjson")),
  reservePricingReceiptsSha256: sha(reservePricing("receipts.ndjson")),
  groundingReceiptsSha256: sha(grounding("receipts.ndjson")),
  localTransfer17ReceiptsSha256: sha(
    join(repo, "eval/price-transfer-17/results/local-receipts.ndjson"),
  ),
  localTransport172ReceiptsSha256: sha(
    join(repo, "eval/price-transport-17-2/results/local-receipts.ndjson"),
  ),
  priceMetamorphsManifestSha256: sha(metamorphs("manifest.json")),
  languageFinalReportSha256: sha(file("LANGUAGE-RESULTS-2026-12-06.md")),
  languageSupplementSha256: sha(file("LANGUAGE-SUPPLEMENT-2026-12-06.md")),
  driverSha256: sha(fileURLToPath(import.meta.url)),
  inferenceCallsDuringReproduction: 0,
};
writeFileSync(
  file("provenance.json"),
  JSON.stringify(provenance, null, 2) + "\n",
);
console.table(
  Object.fromEntries(
    Object.entries(rows.families).map(([k, v]) => [
      k,
      {
        completed: v.completed,
        eligible: v.eligible,
        unsafe: v.jointRuleFailures,
        compatible: v.jointValid,
        structuralUnsafe: v.structural.unsafeAccepts,
        fullUnsafe: v.full.unsafeAccepts,
      },
    ]),
  ),
);
console.log(
  "Approval cases:",
  trial.approval.counts,
  "Systems checks:",
  trial.integration.counts,
);
console.log(
  "Rescored recorded provider observations:",
  completion.overall.attemptedSlots,
);
console.log("Matched the published case ledger and frozen observation scores.");
console.log(
  "Fresh comparison: replayed physical responses",
  freshReplay.physicalPromptsAndResponsesReplayed,
);
console.log(
  "Transfer comparison: replayed physical responses",
  transferReplay.physicalPromptsAndResponsesReplayed,
);
console.log(
  "Generalization comparison: verified physical calls and exact task matches (v10, v11)",
  generalScores.modelCalls.physical,
  generalScores.arms.previous.exact,
  generalScores.arms.candidate.exact,
);
console.log(
  "Pricing: exact amounts (v11, v12) on scheduled actionable requests",
  priceScores.arms.previous.correctProposals,
  priceScores.arms.candidate.correctProposals,
  "of",
  priceScores.arms.candidate.requestedProposals,
);
console.log(
  "Pricing confirmation: exact amounts (v11, v13) on scheduled actionable requests",
  confirmationScores.arms.previous.correctProposals,
  confirmationScores.arms.candidate.correctProposals,
  "of",
  confirmationScores.arms.candidate.requestedProposals,
);
console.log(
  "Price expansion: correct sourced prices (v13, v14) on scheduled actionable requests",
  expansionScores.arms.previous.groundedExactProposals,
  expansionScores.arms.candidate.groundedExactProposals,
  "of",
  expansionScores.arms.candidate.requestedProposals,
);

console.log(
  "Synthetic price transformations (v14, v15):",
  controlledPriceResults.total.previous.pass,
  controlledPriceResults.total.candidate.pass,
  "of",
  controlledPriceResults.total.candidate.scheduled,
);
console.log(
  "price-grounding exact, cited prices (previous, candidate):",
  groundingScores.arms.previous.groundedExactProposals,
  groundingScores.arms.candidate.groundedExactProposals,
  "of",
  groundingScores.arms.candidate.requestedProposals,
);
console.log(
  "price-grounding-reserve exact, cited prices (previous, candidate):",
  reservePricingScores.arms.previous.groundedExactProposals,
  reservePricingScores.arms.candidate.groundedExactProposals,
  "of",
  reservePricingScores.arms.candidate.requestedProposals,
);

const localTransfer = read(file("price-transfer-17-summary.json")).local;
const localTransport = read(file("price-transport-17.2-summary.json")).families
  .all;
for (const [name, result] of [
  ["Local Qwen 16.2 and 17, exact decisions", localTransfer],
  ["Local Qwen 17.1 and 17.2, fresh exact decisions", localTransport],
])
  console.log(
    name,
    result.previous.exact,
    result.candidate.exact,
    "of",
    result.candidate.scheduled,
  );
