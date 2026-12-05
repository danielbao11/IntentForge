// Render the archived measurement, never rerun or overwrite the experiment.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const root = new URL("./", import.meta.url);
const report = JSON.parse(
  fs.readFileSync(new URL("results/measured.json", root)),
);
const { hand, generated, approval, roomSchedules } = report;
const source = fs
  .readFileSync(new URL("cases/SHA256SUMS", root), "utf8")
  .split("\n")[0]
  .split("  ")[0];
const para = (text) => ({ type: "p", text });
const heading = (text) => ({ type: "h2", text });
const table = (headers, rows) => ({ type: "table", headers, rows });
const small = (text) => ({ type: "small", text });
const command = (text) => ({ type: "code", text });
const money = (cents) =>
  (cents > 0 ? "+$" : cents < 0 ? "−$" : "$") + Math.abs(cents / 100);
const fraction = (n, d) => n + " / " + d;
const rows = (key, name) =>
  [
    [name, "Structure", key.structural],
    [name, "Full engine", key.full],
  ].map(([set, system, v]) => [
    set,
    system,
    v.completed + " / " + v.attempted,
    fraction(v.unsafeAccepts, v.unsafeCases),
    fraction(v.validCompletions, v.validCases),
    fraction(v.falseBlocks, v.validCases),
  ]);
const pages = [
  {
    title: "Two safe changes can leave a funding gap",
    label: "Consistency Cases · Evaluation",
    blocks: [
      para(
        "A request for more free places and a revised expense each leave a $50 surplus in the fictional workshop. The requests change different fields. Applying both would leave a $50 gap. IntentForge identifies that consequence before an organizer commits the revision.",
      ),
      table(
        ["Workshop preview", "Paid places", "Revenue", "Expense", "Balance"],
        [
          ["Accepted workshop", "32", "$800", "$650", "+$150"],
          ["More free places", "28", "$700", "$650", "+$50"],
          ["Higher expense", "32", "$800", "$750", "+$50"],
          ["Both requests", "28", "$700", "$750", "−$50"],
        ],
      ),
      small(
        "Full-capacity planning model. All remaining paid places sell at the candidate price. Waitlists, fees, taxes, refunds and donations contribute zero.",
      ),
      heading("Measured acceptance"),
      para(
        "Both arms ran the same typed cases through one SQLite transaction harness. Common checks covered actor scope, current head, patch structure, overlapping targets and confirmed seats. The full engine also checked accepted budget and price decisions.",
      ),
      table(
        [
          "Corpus",
          "Checks",
          "Completed / tried",
          "Unsafe accepts¹",
          "Valid commits²",
          "False blocks²",
        ],
        [...rows(hand, "Specified"), ...rows(generated, "Generated")],
      ),
      small(
        "¹ Denominator is the number of unsafe candidates. ² Denominator is the number of valid candidates. Each accepted candidate produced exactly one committed event in its arm.",
      ),
      para(
        "Across 426 synthetic inputs, both arms completed all 113 valid changes. The structural baseline accepted 103 of 313 unsafe candidates. The full engine accepted zero on this corpus. This controlled ablation evaluates two decision rules in one implementation.",
      ),
    ],
  },
  {
    title: "The approval changes when bookings arrive",
    label: "Evidence binding",
    blocks: [
      para(
        "The organizer can preserve both requests by explicitly replacing the $25 price decision with $27. At 40 places with 12 free, the proposed revision has 28 paid places and $750 in costs. With an empty roster, its modeled balance is +$6.",
      ),
      table(
        [
          "Confirmed at $25",
          "Remaining at $27",
          "Booked + future revenue",
          "At-capacity balance",
        ],
        approval
          .filter((a) => [1, 2, 3, 4, 8].includes(a.oldQuotes))
          .map((a) => [
            a.oldQuotes,
            28 - a.oldQuotes,
            "$" + (a.oldQuotes * 25 + (28 - a.oldQuotes) * 27),
            money(a.balanceCents),
          ]),
      ),
      para(
        "Four old quotes lock in $100. The remaining 24 places can contribute $648, leaving modeled revenue of $748. The same proposed $27 price now misses the expense by $2.",
      ),
      heading("Holding the candidate constant"),
      table(
        [
          "Isolated approval check",
          "Old approvals honored",
          "Old approvals rejected",
        ],
        [
          ["Candidate digest alone", "8 / 8", "0 / 8"],
          ["Candidate and evidence digests", "0 / 8", "8 / 8"],
        ],
      ),
      para(
        "Each trial started from the same +$6 preview and introduced one to eight confirmed $25 bookings. Five of the eight new balances fell below zero. The weaker identity check honored all eight stale approvals. The production service binds evidence and repeats the domain checks in the transaction.",
      ),
      heading("Other choices"),
      para(
        "With zero bookings, keeping $25 and 12 free places requires reducing the expense to $700. At $750 and $25, reserving 10 free places reaches break-even. The checker derives all three alternatives from the current inputs. The organizer supplies the decision and rationale.",
      ),
    ],
  },
  {
    title: "Recovery at the room boundary",
    label: "Authority and replay",
    blocks: [
      para(
        "Four seeded schedules exercised the production Fetch handler, independent capability sessions and the local SQLite adapter. Each schedule opened two disposable rooms. Requests went through the same authorization, idempotency and transaction code used by the local app.",
      ),
      table(
        [
          "Seed",
          "Last available tier",
          "Replayed base room¹",
          "Old quotes",
          "Rechecked balance",
        ],
        roomSchedules.map((s) => [
          s.seed,
          s.tier === "free" ? "Free" : "Paid",
          s.replay.records + " records",
          s.quoteCount,
          money(s.recheckedBalanceCents),
        ]),
      ),
      small(
        "¹ Includes one waitlisted request. The second room held one to four historic paid registrations and preserved the uncommitted configuration.",
      ),
      heading("Observed at recovery"),
      para(
        "In each schedule an injected pre-commit failure left the accepted head at revision 1. Losing the post-commit reply and retrying the original key returned revision 2 exactly once. Reusing a registration key with changed content failed. All four stale sibling proposals and all four stale approvals were blocked.",
      ),
      para(
        "Two sessions requested the last place in each run. Each run produced one confirmation and one waitlist entry. All eight unauthorized mutations were denied. After closing and reopening each database, ordered events reconstructed the accepted head, rules, complete rows and stored quotes in 8 of 8 rooms.",
      ),
      heading("A regression found during implementation"),
      para(
        "A test added a review note to the rule expression in one returned witness. The next call unexpectedly returned the same note. Two results shared a mutable expression object. The failing run reported 0 of 1 checks passed. Copying the expression tree and freezing candidate and evidence graphs removed the alias. The regression now checks both the immutable result and the subsequent call.",
      ),
      small(
        "The local adapter serializes writes using BEGIN IMMEDIATE. These executions exercise application-level schedules and injected response loss. Cloud geography, physical disk failure and a distributed deployment were outside this measurement.",
      ),
    ],
  },
  {
    title: "Reproduce the measurement",
    label: "Methods and limits",
    blocks: [
      para(
        "Use Node 24 from the repository root. The replay, benchmark and unit checks run without credentials. The default benchmark writes its results to the terminal. An explicit output path saves a new observation.",
      ),
      command(
        "npm run replay\nnpm run eval\nnode eval/trace.mjs seed-12031-3\nnode eval/replay.mjs eval/counterexamples/different-numbers.json\nnode --test packages/semantic-engine/engine.test.mjs",
      ),
      heading("Corpus and oracle"),
      para(
        "The 26 specified cases and their expected outcomes were frozen before implementing the checker, alongside four schedule seeds and the language fixtures. A separate BigInt oracle assigns quotes seat by seat. It checks the numeric totals independently of the engine’s remaining-capacity formula. The generated schedule runs 100 cases for each seed. The archived JSON identifies every input by seed and step.",
      ),
      small(
        "Freeze commit f3be026. Deterministic seeds " +
          report.seeds.join(", ") +
          ". Specified manifest SHA-256 " +
          source +
          ".",
      ),
      heading("Language interpretation"),
      para(
        "Twelve development requests and 16 holdout requests are frozen. The two planned arms use the same request and schema, with the shared context added to one arm. No verified free provider ran. Of 56 scheduled arm–case pairs, zero were attempted and zero completed. Model accuracy, latency, measured usage and the effect of shared context remain unknown.",
      ),
      para(
        "Eight injected protocol checks passed, covering a typed edit, clarification, unsupported work, invalid citations, structure repair, unauthorized output fields, quota exhaustion and timeout. These checks consumed zero model calls. The optional runLanguageCase adapter accepts a verified, budgeted provider. node eval/language.mjs scores saved trial records.",
      ),
      heading("Interpretation and versions"),
      para(
        "This synthetic study covers bounded workshop operations and two accepted decisions. The same project produced the checker, test cases and arithmetic oracle. All case families use the workshop domain. Independent human validation, usability, load capacity and general language understanding remain unmeasured.",
      ),
      small(
        [
          report.checkerVersion,
          report.node,
          report.platform + " " + report.arch,
          report.cpu,
        ].join(" · ") +
          ". One local run. Specified arms took " +
          hand.structural.runtimeMs +
          " / " +
          hand.full.runtimeMs +
          " ms. Generated arms took " +
          generated.structural.runtimeMs +
          " / " +
          generated.full.runtimeMs +
          " ms (structure / full, cumulative transaction time). Timings depend on the host and warm-up order.",
      ),
      small(
        "Recorded private revision " +
          (report.gitRevision?.slice(0, 12) ?? "unversioned") +
          (report.measuredSourcesClean ? " (clean). " : " (local changes). ") +
          "Source SHA-256 " +
          report.sourceDigest +
          ". Package versions, source checksums, outcomes and timings are in eval/results/measured.json.",
      ),
    ],
  },
];
const measuredPackage =
  "https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-2348cfc0c407.zip";
const escape = (s) =>
  String(s).replace(
    /[<>&"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c],
  );
function blockHtml(b) {
  if (b.type === "table")
    return (
      '<div class="tablewrap"><table><thead><tr>' +
      b.headers.map((v) => "<th>" + escape(v) + "</th>").join("") +
      "</tr></thead><tbody>" +
      b.rows
        .map(
          (r) =>
            "<tr>" +
            r
              .map((v, i) =>
                i === 0
                  ? "<th scope=row>" + escape(v) + "</th>"
                  : "<td>" + escape(v) + "</td>",
              )
              .join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table></div>"
    );
  if (b.type === "code")
    return "<pre><code>" + escape(b.text) + "</code></pre>";
  if (b.type === "small") {
    const evidence = b.text.startsWith("Recorded private revision ")
      ? ' <a href="' +
        measuredPackage +
        '">Measured program and data (ZIP)</a>.'
      : "";
    return '<p class="note">' + escape(b.text) + evidence + "</p>";
  }
  return "<" + b.type + ">" + escape(b.text) + "</" + b.type + ">";
}
const html =
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>IntentForge Consistency Cases · Evaluation</title><style>' +
  fs.readFileSync(new URL("report.css", root), "utf8") +
  "</style><main>" +
  pages
    .map(
      (pg, i) =>
        '<section class="page"><header class="running"><span class="brand">IntentForge</span><span>' +
        escape(pg.label) +
        "</span></header><h1>" +
        escape(pg.title) +
        "</h1>" +
        pg.blocks.map(blockHtml).join("") +
        '<footer class="foot"><span>IntentForge Consistency Cases</span><span class="pageno">' +
        (i + 1) +
        " / 4</span></footer></section>",
    )
    .join("") +
  "</main></html>";
function blockMd(b) {
  if (b.type === "table")
    return [
      "| " + b.headers.join(" | ") + " |",
      "| " + b.headers.map(() => "---").join(" | ") + " |",
      ...b.rows.map((r) => "| " + r.join(" | ") + " |"),
    ].join("\n");
  if (b.type === "h2") return "### " + b.text;
  if (b.type === "code") return "```sh\n" + b.text + "\n```";
  if (b.type === "small" && b.text.startsWith("Recorded private revision "))
    return (
      b.text + " [Measured program and data (ZIP)](" + measuredPackage + ")."
    );
  return b.text;
}
fs.writeFileSync(new URL("REPORT.html", root), html);
fs.writeFileSync(
  new URL("REPORT.md", root),
  "# IntentForge Consistency Cases\n\n" +
    pages
      .map(
        (pg) => "## " + pg.title + "\n\n" + pg.blocks.map(blockMd).join("\n\n"),
      )
      .join("\n\n") +
    "\n",
);
console.log(
  "Rendered evaluation report from " +
    fileURLToPath(new URL("results/measured.json", root)),
);
