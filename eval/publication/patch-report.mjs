// Print the release report from versioned observations without a provider binding.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { reportLanguage } from "../language.mjs";
import { check } from "../../packages/semantic-engine/index.ts";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const benchmark = JSON.parse(read("../results/measured-v1.0.2.json"));
const release = JSON.parse(
  read("../../docs/evidence/v1.0.2-verification.json"),
);
const language = reportLanguage(
  read("../results/hosted-language-through-2026-12-05.ndjson")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line)),
);
assert(benchmark.measuredSourcesClean && benchmark.synthetic);
assert.equal(benchmark.gitRevision, release.applicationCommit);
const full = [benchmark.hand.full, benchmark.generated.full];
const structural = [benchmark.hand.structural, benchmark.generated.structural];
const sum = (rows, key) => rows.reduce((total, r) => total + r[key], 0);
const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const git = "https://github.com/danielbao11/IntentForge";
const tag = git + "/blob/v1.0.2/";
const table = (head, rows) =>
  '<div class="tablewrap"><table><thead><tr>' +
  head.map((h) => '<th scope="col">' + escape(h) + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map(
      (row) =>
        "<tr>" +
        row
          .map((cell, i) =>
            i
              ? "<td>" + escape(cell) + "</td>"
              : '<th scope="row">' + escape(cell) + "</th>",
          )
          .join("") +
        "</tr>",
    )
    .join("") +
  "</tbody></table></div>";
const page = (n, category, title, content) =>
  `<section class="page"><div class="running"><span>INTENTFORGE / CONSISTENCY CASES</span><span>${escape(category)}</span></div><h1>${escape(title)}</h1>${content}<div class="foot"><span>Fictional workshop · release 1.0.2</span><span>${n} / 4</span></div></section>`;
const lang = language.results;
const sourceTrials = lang.filter((r) => r.sourceCorrect !== null);
const usage = lang.flatMap((result) => result.usage);
assert(
  usage.every(
    (u) =>
      Number.isSafeInteger(u?.promptTokens) &&
      Number.isSafeInteger(u?.outputTokens),
  ),
);
function witnessFrom(name) {
  const fixture = JSON.parse(read("../counterexamples/" + name + ".json"));
  const result = check(fixture.input);
  assert.deepEqual(result.base, fixture.expected.base);
  assert.deepEqual(result.individual, fixture.expected.individual);
  assert.deepEqual(result.witness, fixture.expected.witness);
  return result;
}
const flagship = witnessFrom("flagship");
const otherWorkshop = witnessFrom("different-numbers");
const money = (cents) =>
  (cents < 0 ? "−" : "") +
  "$" +
  (Math.abs(cents) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const balance = (cents) => (cents > 0 ? "+" : "") + money(cents);

const compare = (name, rows) => [
  name,
  sum(rows, "completed") + "/" + sum(rows, "attempted"),
  sum(rows, "unsafeAccepts") + "/" + sum(rows, "unsafeCases"),
  sum(rows, "validCompletions") + "/" + sum(rows, "validCases"),
  sum(rows, "falseBlocks") + "/" + sum(rows, "validCases"),
];
const checks = release.checks;
// The archived observation identifies the checkout used for the original run.
assert.equal(
  release.applicationCommit,
  "298d4c465107bcb6efe08dc36b65d5cfeb926981",
);
const measuredPackage =
  "https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-298d4c465107.zip";
for (const v of [checks.deterministic, checks.browser])
  assert(
    Number.isSafeInteger(v) && v > 0,
    "Expected a positive verified check count",
  );
for (const v of [
  release.chromium,
  release.operationalSummary,
  checks.stale,
  checks.dropdown,
  checks.draft,
  checks.bootstrap,
  release.earlierHostedRun,
])
  assert(typeof v === "string" && v.trim(), "Missing release observation");
const sheets = [
  page(
    1,
    "Workshop decision",
    "Two individually valid requests can leave a funding gap.",
    `
 <p>Maya wants twelve free places. Leo reports a $750 venue expense. Both requests start from the same 40-seat workshop, where eight seats are free and paid tickets cost $25. The organizer has already accepted a requirement to cover expenses at full capacity.</p>
 ${table(
   ["Candidate", "Paid places", "Revenue", "Expense", "Balance"],
   [flagship.base, ...flagship.individual, flagship.witness].map((w, i) => [
     ["Accepted workshop", "Maya alone", "Leo alone", "Both requests"][i],
     w.paidAllocation,
     money(w.revenueCents),
     money(w.expenseCents),
     balance(w.balanceCents),
   ]),
 )}
 <h2>What the organizer can change</h2><p>A $27 future ticket preserves the twelve free places and revised expense. At full capacity it brings in $756. The organizer can also reconsider the allocation or ask for a smaller expense. Each alternative identifies the promise it would change. The team chooses.</p>
 <h2>Three old quotes break even. Four leave a $2 shortfall.</h2><p>Each attendee who already booked keeps the original $25 price. Each such quote reduces the $27 candidate’s margin by $2. Even the first new booking invalidates the old approval. The organizer can approve again while the fresh candidate still meets the budget rule.</p>
 ${table(
   ["Existing $25 bookings", "Remaining $27 seats", "Modeled balance"],
   [0, 3, 4].map((n) => [
     n,
     flagship.witness.paidAllocation - n,
     balance(
       n * flagship.base.priceCents +
         (flagship.witness.paidAllocation - n) * 2700 -
         flagship.witness.expenseCents,
     ),
   ]),
 )}
 <p class="note">Modeled revenue assumes every remaining paid seat sells. The model excludes waitlisted attendees, taxes, refunds, donations and fees. <a href="https://intentforge.danielb292749.workers.dev/guided.html">Change the inputs in the public proof sheet.</a></p>`,
  ),
  page(
    2,
    "Structural comparison",
    "The full checker admitted all valid changes in this corpus.",
    `
 <p>Both arms attempted the same typed inputs through a SQLite transaction harness. The structural baseline checks permissions, revision, operation bounds, overlapping targets and confirmed allocations. The full arm also evaluates accepted price and budget decisions. The comparison measures two accepted decisions in one workshop domain.</p>
 ${table(["Arm", "Completed / tried", "Unsafe accepts", "Valid completions", "False blocks"], [compare("Structural", structural), compare("Full", full)])}
 <p>The ${benchmark.hand.full.attempted} specified cases and ${benchmark.generated.full.attempted} generated inputs use an independent oracle. Generator seeds are ${benchmark.seeds.map(escape).join(", ")}. A separate 25-seat counterexample leaves ${balance(otherWorkshop.individual[0].balanceCents)} and ${balance(otherWorkshop.individual[1].balanceCents)} on individual previews and ${balance(otherWorkshop.witness.balanceCents)} in combination. <a href="${tag}eval/counterexamples/different-numbers.json">Replay the second case.</a></p>
 <h2>Approval under changed bookings</h2><p>Binding the approval only to the configuration honored ${benchmark.approval.filter((x) => x.candidateOnlyApprovalHonored).length}/${benchmark.approval.length} obsolete approvals. Binding the candidate and the evidence honored ${benchmark.approval.filter((x) => x.exactApprovalHonored).length}/${benchmark.approval.length}. A stale approval can be invalid even when a fresh review would still pass.</p>
 <h2>Review after a retry or a source edit</h2><p>${benchmark.roomSchedules.length} synthetic schedule families exercise competing commands, registration and replay. A competing source edit requires a fresh review. The room preserves the original and replacement ticket decisions. A version 2 portable witness includes the expected source versions and checks them on replay. The version 1 format omitted those expected versions.</p>
 <p class="note"><a href="${tag}eval/results/measured-v1.0.2.json">Full run, timing, hashes and counterexamples</a> · <a href="${tag}eval/oracle.mjs">Independent oracle</a>. Expected cases and seeds predate the kernel. The generator and oracle implementation came later.</p>`,
  ),
  page(
    3,
    "Frozen language comparison",
    "Two of eight frozen trials matched the requested task.",
    `
 <p>The frozen v2 interpretation protocol sent a synthetic request with either a shared brief or the request alone. The manifest contains 12 development and 16 holdout requests, each with two input conditions. ${lang.length}/56 trials have observations. ${lang.filter((r) => r.validOutput).length}/${lang.length} responses passed validation, and ${lang.filter((r) => r.correctInterpretation).length}/${lang.length} matched the expected task. Both matches were clarifications.</p>
 ${table(
   ["Case", "Input condition", "Observed", "Match", "Latency"],
   lang.map((r) => [
     r.id,
     r.arm === "shared-brief" ? "Shared brief" : "Request only",
     r.observedKind === "no-valid-output" ? "Invalid fields" : r.observedKind,
     r.correctInterpretation ? "Yes" : "No",
     (r.totalLatencyMs / 1000).toFixed(3) + " s",
   ]),
 )}
 <p>Six trials requested a proposal. ${sourceTrials.filter((r) => r.sourceCorrect).length}/${sourceTrials.length} produced a correct supporting reference. The shared-brief expense case had the amount but returned unexpected fields. In the request-only condition the model reasonably asked for the missing estimate. The other four observed development responses also returned unexpected fields.</p>
 <p class="note">Fixed Llama 3.3 70B Instruct FP8 Fast, temperature 0, JSON object, 512 output tokens. The ${sum(lang, "physicalAttempts")} recorded model calls consumed ${sum(usage, "promptTokens").toLocaleString("en-US")} input tokens and ${sum(usage, "outputTokens").toLocaleString("en-US")} output tokens. A daily operator cap of four stopped further collection before dispatch. Some scenario families appear in both splits. The sample cannot establish a general accuracy difference. <a href="${tag}eval/LIVE.md">Cases, settings and observed rows.</a></p>`,
  ),
  page(
    4,
    "Production verification",
    "What the deployed workshop actually did.",
    `
 <p>The hosted application uses a later interpretation protocol. The frozen benchmark preserves the earlier behavior and its measured failures. Routine tests use injected or recorded responses and consume zero model quota.</p>
 <h2>Current release observations</h2><p>${escape(release.operationalSummary)}</p>
 ${table(
   ["Check", "Measured result"],
   [
     ["Deterministic tests", checks.deterministic + " passed"],
     ["Chromium workflows", checks.browser + " passed"],
     ["Hosted stale quotes", checks.stale],
     ["Historical dropdown answers", checks.dropdown],
     ["Concurrent draft and source edit", checks.draft],
     ["Lost session responses", checks.bootstrap],
   ],
 )}
 <p class="note">${escape(release.earlierHostedRun)} <a href="${tag}docs/evidence/v1.0.2-room-drafts-hosted-first.json">First-run receipt</a> · <a href="${tag}docs/evidence/v1.0.2-room-drafts-hosted.json">Rerun receipt</a>.</p>
 <h2>Reproduce without credentials</h2><pre>npm ci &amp;&amp; npm run build\nnpm test &amp;&amp; npm run eval &amp;&amp; npm run replay\nnode eval/language.mjs eval/results/hosted-language-through-2026-12-05.ndjson\nnpx playwright install chromium &amp;&amp; npm run test:browser</pre>
 <p class="note">Recorded private revision ${escape(benchmark.gitRevision.slice(0, 12))} · Node ${escape(benchmark.node)} · Chromium ${escape(release.chromium)}. Daniel Bao set the product direction and constraints. The checker, fixtures and oracle were developed within the same project. Independent human usability, load capacity and general model accuracy remain unmeasured. <a href="${measuredPackage}">Measured program and data (ZIP)</a> · <a href="${tag}docs/evidence/v1.0.2-verification.json">Verification record</a> · <a href="${tag}docs/HOSTED_VERIFICATION.md">Hosted observations</a>.</p>`,
  ),
];
const browser = await chromium.launch();
try {
  const tab = await browser.newPage();
  await tab.setContent(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>IntentForge Consistency Cases · Release 1.0.2</title><style>' +
      read("../report.css") +
      `@media print {
        .page:first-child .tablewrap:first-of-type tr:last-child { color:#713e1e; background:#faf2e8; }
        .page:first-child .tablewrap:nth-of-type(3) tr:last-child { font-weight:600; }
        .page:last-child td, .page:last-child thead th:last-child { text-align:left; }
        .page:last-child tbody th { width:36%; }
        a { color:#214d6a; text-decoration-thickness:0.6pt; text-underline-offset:1.5pt; }
        pre { overflow-wrap:anywhere; }
      }</style></head><body><main>` +
      sheets.join("") +
      "</main></body></html>",
  );
  await tab.emulateMedia({ media: "print" });
  const overflow = await tab.locator("section.page").evaluateAll((pages) =>
    pages.flatMap((p, i) => {
      const footer = p.querySelector(".foot").getBoundingClientRect().top;
      const bodyEnd =
        p.lastElementChild.previousElementSibling.getBoundingClientRect()
          .bottom;
      return bodyEnd > footer - 7 ? [i + 1] : [];
    }),
  );
  assert.deepEqual(overflow, [], "Content overlaps the page footer");
  await tab.pdf({
    path:
      process.argv[2] ||
      fileURLToPath(
        new URL(
          "../../docs/evidence/IntentForge-Evaluation-v1.0.2.pdf",
          import.meta.url,
        ),
      ),
    printBackground: true,
    preferCSSPageSize: true,
    tagged: true,
    outline: true,
  });
} finally {
  await browser.close();
}
