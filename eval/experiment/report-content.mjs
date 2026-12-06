// All reported scores are read from the published receipts and reproduction artifacts.
import { readFileSync } from "node:fs";
const results = new URL("../results/", import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(name, results), "utf8"));
const ledger = readFileSync(
  new URL("interaction-cases.ndjson", results),
  "utf8",
)
  .trim()
  .split("\n")
  .map((s) => JSON.parse(s));
const a = json("approval-systems-2026-12-06.json"),
  s = json("interaction-summary.json"),
  c = json("comparison-2026-12-06.json"),
  l = json("language-summary-2026-12-06.json"),
  v = json("boundary-checks-2026-12-06.json"),
  p = json("provenance-2026-12-06.json"),
  d = json("hosted-language-2026-12-06-run.json");
const chapters = Object.values(s.families),
  sum = (key) => chapters.reduce((n, f) => n + f[key], 0);
const fmt = (n) =>
  (n < 0 ? "−$" : n > 0 ? "+$" : "$") +
  (Math.abs(n) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const pair = (id) => ledger.find((r) => r.id === id);
const receipt = (id) => a.approval.rows.find((r) => r.id === id);
const paid = a.approval.rows.filter((r) => r.paid > 0),
  only = paid.filter((r) => r.candidateOnly.permitsAfterFreshRules).length;
const table = (heads, rows) => ({ heads, rows }),
  sub = (text) => ({ sub: text }),
  code = (text) => ({ code: text });
const snap = p.checkout.slice(0, 7);
const f = l.overall;
const reports = "https://github.com/danielbao11/IntentForge";
export const title = "When two valid edits break a workshop budget";
export const pages = [
  {
    label: "Finding",
    title,
    blocks: [
      "An organizer reviews requests for more free places and a higher venue expense. Both edits pass the same workshop budget rule in isolation. A structural merge can commit both fields and leave the workshop underfunded.",
      table(
        ["Change on the same base", "Modeled balance at capacity"],
        [
          ["Accepted workshop", fmt(pair("flagship").base.balanceCents)],
          [
            "Maya · 8 → 12 free places",
            fmt(pair("flagship").individual[0].balanceCents),
          ],
          [
            "Leo · $650 → $750 expense",
            fmt(pair("flagship").individual[1].balanceCents),
          ],
          [
            "Both requests · 28 paid places × $25 − $750",
            fmt(pair("flagship").joint.balanceCents),
          ],
        ],
      ),
      sub("What the experiment found"),
      `Across ${sum("completed")} synthetic inputs, ${sum("eligible")} pairs met the definition of two independently valid changes. The structural baseline committed all ${sum("jointRuleFailures")} combinations that violated a rule. The full engine blocked all ${sum("jointRuleFailures")}. Both committed all ${sum("jointValid")} compatible combinations.`,
      "Each request carries its author, typed edits, source identifiers and base revision. A pure TypeScript checker calculates the candidate, accepted-rule comparisons and a consequence witness. The organizer can review the source and explicitly supersede the ticket-price decision. The room authority rechecks the exact candidate and evidence inside the transaction that advances the head.",
      "The result supports the narrow hypothesis that a versioned funding rule catches a class of cross-field failure left open by schema and revision checks. It depends on the team having encoded the right rule and having current records. Neither the frequency of real conflicts nor the quality of human decisions was measured.",
      sub("Relation to earlier work"),
      "Bailis and colleagues formalize when valid states from a common ancestor can merge while preserving an invariant. This study supplies concrete witnesses for one funding rule. It offers no general confluence decision procedure. Fu and Simons describe typed, reviewable edits to shared artifacts. IntentForge adds an inspectable application consequence and binds the organizer’s approval to the records used to calculate it. [Coordination Avoidance in Database Systems](https://www.vldb.org/pvldb/vol8/p185-bailis.pdf) · [Fluid Framework position paper](https://github.com/microsoft/FluidFramework/blob/main/docs/content/whitepapers/collaborative-human-ai-artifacts.mdx)",
      "[Replay the flagship witness](../counterexamples/flagship.json) · [Inspect the accepted decision and approval contract](../../docs/adr/002-exact-review.md)",
    ],
  },
  {
    label: "Controlled comparison",
    title: "Count the interactions separately",
    blocks: [
      "Both arms receive identical typed inputs. They share the SQLite transaction, owner check, stored head, patch schema, overlapping-field and existing-allocation safeguards. The full arm also evaluates the accepted budget and price decisions and builds its witness. Every acceptance must append one event. A refused edit must append zero.",
      table(
        [
          "Synthetic family",
          "Run",
          "Eligible",
          "Joint failures",
          "Joint passes",
        ],
        Object.entries(s.families).map(([k, r]) => [
          { hand: "Specified", generated: "Seeded", grid: "Numeric grid" }[k],
          r.completed + "/" + r.attempted,
          r.eligible,
          r.jointRuleFailures,
          r.jointValid,
        ]),
      ),
      "Eligibility requires a valid common base, two distinct effective single-field edits, each edit passing independently on the same records and rules, and a structurally admissible combination. Explicit decision replacements were excluded. Of 400 seeded cases, 318 had at least one individually invalid edit and 14 contained a no-op. Counting them as composition failures would inflate the result. The original 313 unsafe cases comprise 210 structural rejections and 103 structurally admissible rule failures.",
      table(
        [
          "Original 426 inputs",
          "Unsafe accepts / unsafe",
          "Valid commits / valid",
          "False blocks / valid",
        ],
        ["structural", "full"].map((k) => {
          const h = c.hand[k],
            g = c.generated[k];
          return [
            k === "full" ? "Full engine" : "Structural",
            h.unsafeAccepts +
              g.unsafeAccepts +
              " / " +
              (h.unsafeCases + g.unsafeCases),
            h.validCompletions +
              g.validCompletions +
              " / " +
              (h.validCases + g.validCases),
            h.falseBlocks +
              g.falseBlocks +
              " / " +
              (h.validCases + g.validCases),
          ];
        }),
      ),
      `A separate oracle visits seats, adds historical quotes with BigInt arithmetic and prices remaining paid seats one by one. Frozen hand expectations and grid expectations are checked against that oracle. On ${sum("witnessChecked")} combined witnesses, the checks cover balances, rule operands, versions, source IDs and per-proposal attribution. Reversing proposal order preserved both verdicts on ${sum("orderChecked")} inputs.`,
      sub("One cent changes the decision"),
      `In a 12-place workshop with three free places and three earlier quotes ($17, $32 and $22.50), reducing capacity to ten leaves +$27. Raising cost to $179.51 alone leaves +$53.99. Together the result is ${fmt(pair("grid-12-2700-3-capacity-one-cent-above").joint.balanceCents)}. At $179.50 the result is ${fmt(pair("grid-12-2700-3-capacity-break-even").joint.balanceCents)} and both arms commit. The grid deliberately samples this boundary. Its failure rate has no population interpretation.`,
      "[Case-level verdicts and exclusions](../results/interaction-cases.ndjson) · [Grid definitions](../cases/interaction-grid.json) · [Independent oracle](../oracle.mjs) · [One-cent witness](../counterexamples/capacity-expense-cent.json)",
    ],
  },
  {
    label: "Authorization and storage",
    title: "The candidate stayed the same. The evidence changed.",
    blocks: [
      "Superseding the $25 price decision with $27 gives the combined candidate 28 paid places and $750 in costs. Each booking at the old price removes $2 from the projected surplus. Four produce $100 of existing revenue plus 24 × $27 = $748. Old registrations keep their quotes.",
      table(
        [
          "Old $25 bookings",
          "Fresh balance",
          "Candidate-only + fresh rules",
          "Room accepting old approval",
        ],
        [0, 1, 3, 4, 8].map((n) => {
          const r = receipt(n ? "paid-" + n : "unchanged");
          return [
            n,
            fmt(r.currentBalanceCents),
            r.candidateOnly.permitsAfterFreshRules ? "Allow" : "Block",
            r.applyStatus === 200 ? "200 · accepted" : "409 · stale evidence",
          ];
        }),
      ),
      `Each case used a fresh SQLite room and the actual preview, approval, booking and apply routes. The weaker identity predicate was evaluated offline on the very same responses. It matched the old candidate in ${paid.filter((r) => r.candidateOnly.identityMatches).length}/${paid.length} paid-booking cases. With fresh rule validation retained, it could proceed in ${only}/${paid.length}. Exact binding matched 0/${paid.length}. The room also rejected the old approval after one free booking, even though the balance stayed at +$6. This conservative rule can require additional human review.`,
      sub("What survived concurrent writes and response loss"),
      `${a.integration.counts.passed}/${a.integration.counts.planned} targeted integration checks passed. Separate SQLite connections competed for the last paid and free places. Each race produced one confirmation and one waitlist entry. Competing approvals yielded one HTTP 200 and one 409. Closing and reopening the databases preserved 33 and nine records. Replaying 43 and 19 ordered events verified the reopened heads and registration histories.`,
      "A failure before commit left head 1. A fault injected after commit made the client see HTTP 500. Retrying the same command returned 200 at head 2. A changed payload with the same key was refused. A registration inserted during an event-page read first appeared on the next cursor. Four seeded schedules also reopened eight rooms.",
      `${v.browser.passed.length} local Chromium workflows passed. A separate local Worker run used two editor sessions, reproduced +$50 for each isolated proposal, −$50, +$6 and −$2, and observed HTTP 409 after the four bookings. A disconnected viewer replayed one missed registration. The expiry test observed HTTP 410 after the room alarm.`,
      "[Approval and writer observations](../results/approval-systems-2026-12-06.json) · [Changed-record witness](../counterexamples/four-older-quotes.json) · [Browser and Worker checks](../results/boundary-checks-2026-12-06.json)",
    ],
  },
  {
    label: "Live language experiment",
    title: "Six paired requests leave the context question open",
    blocks: [
      "Both arms received the request, configuration, role, output schema and model settings. One also received the shared brief and accepted rules. Expected answers stayed in the local scorer. A response can have valid structure, express the wrong intent or cite the wrong source. Each outcome has its own denominator.",
      table(
        [
          "Observed arm",
          "Slots run",
          "Schema valid",
          "Task match",
          "Right source¹",
        ],
        l.byArm.map((a) => [
          a.arm,
          a.attemptedSlots + " / " + a.scheduledSlots,
          a.validFinalOutputs + " / " + a.attemptedSlots,
          a.correctInterpretations + " / " + a.attemptedSlots,
          a.proposalsWithCorrectSource + " / " + a.expectedProposalsAttempted,
        ]),
      ),
      `¹ Source denominator counts expected proposals, including missing proposals. All ${f.proposalsWithCorrectSource} correct references came from explicit requests. Neither arm supplied the required citation on the brief-lookup request. Both arms asked for clarification on the ambiguous allocation (2/2). Clarification scoring checks the response kind. The wording and alternatives still need human assessment. The six invalid raw bodies were discarded. Offline scoring preserves their recorded rejection reasons but cannot revalidate those bodies.`,
      "Both arms proposed the requested $27 ticket. For a request to allow 48 people, only the request-only arm succeeded. The shared-brief output contained unexpected fields. For the $750 brief lookup, asking for the missing amount can be reasonable when the model cannot see the brief. The frozen task still scores that response as a miss.",
      `The provider returned ${f.providerResponses}/${f.physicalAttempts} times across three collection dates. Of ${f.scheduledSlots} scheduled slots, ${f.unattemptedSlots} remain unrun. Development contributed 8/24 slots and holdout 4/32. Of six complete pairs, two matched in both arms, three in neither, and one only without the brief. Fixed arm order, one sample per slot, variable input lengths and unknown backend model revisions limit inference.`,
      sub("Cost and latency"),
      `Frozen prompt workshop-interpreter/2 · Llama 3.3 70B FP8 Fast · temperature 0 · JSON object · ${l.settings.maxOutputTokens} output-token ceiling. Across ${f.physicalAttempts} attempts the measured median was ${f.physicalAttemptLatencyMs.median.toLocaleString("en-US")} ms (range ${f.physicalAttemptLatencyMs.min}–${f.physicalAttemptLatencyMs.max.toLocaleString("en-US")}). Receipts reported ${f.promptTokens.reportedTotal.toLocaleString("en-US")} input and ${f.outputTokens.reportedTotal} output tokens. No repair ran. These are attempt timings including validation.`,
      `On December 6 the account showed Workers Free. Four physical attempts reserved ${d.totalReservedEstimate} estimated neurons in total. The evaluator denied the next slot before dispatch at its four-attempt limit. The delayed daily account meter rose from 0 to ${d.postRunAccountMeter.neuronsUsedToday}/10,000 by 09:27 UTC. Individual neuron charges were unavailable. These scores cover the frozen v2 interpreter. Eight separate offline protocol checks exercised bounded repair, invalid references, ambiguity, unsupported requests and quota or provider failure.`,
      "[Trial receipts, scoring and limitations](../LIVE.md) · [Per-arm and split metrics](../results/language-summary-2026-12-06.json) · [Provider pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)",
    ],
  },
  {
    label: "Reproduction and interpretation",
    title: "Replay the result from a clean checkout",
    blocks: [
      `The measured application source is release v1.1.1 (5b495fa). Research checkout ${snap} contains the harness and redacted model receipts. The deterministic rerun required only Node ${p.node.slice(1)} with SQLite ${p.sqlite}, on ${c.cpu} (${p.platform}/${p.arch}). The released checker identified itself as ${s.checkerVersion}. No provider credentials or package installation are needed for this command.`,
      code(
        "git clone https://github.com/danielbao11/IntentForge.git\ncd IntentForge\ngit checkout " +
          p.checkout +
          "\nnpm run experiment",
      ),
      "The command creates a fresh local output directory, reruns both comparison arms and the room checks, verifies the three exported witnesses, and rescores the recorded provider responses. It checks the complete case-ledger digest. To save the run at a chosen path, append a new directory name after two hyphens. In a fresh checkout the verdict ledger and language scores matched the published artifacts.",
      `The original 26 specified cases and four 100-case sequences retain their published hashes. Mulberry32 seeds were ${p.seeds.join(", ")}. The 80-case grid and its expectations were fixed before arm scoring. Historical cases were already known. The grid tests an explicit boundary and received no subsequent engine tuning. AI assistance contributed to case authoring and implementation. Independent arithmetic and frozen inputs reduce shared errors. External human adjudication remains outstanding.`,
      `Aggregate SQLite execute time over the 400 original generated inputs was ${c.generated.structural.runtimeMs} ms for the baseline and ${c.generated.full.runtimeMs} ms for the full engine in one sequential local run. This includes transaction and checker work. It cannot establish a production latency difference. The archive includes timings, configurations, hashes and all individual outcomes.`,
      sub("A defect in the experiment itself"),
      "The original harness seeded the database head from the submitted head. It could test a stale proposal base, yet could never simulate a newer stored head. Supplying the two versions independently exercised the missing rejection in both arms. The regression checks both the refusal and the absence of a commit. [Before/after reproduction](harness-regression.md)",
      "Open questions include whether organizers understand the witness, how often they prefer fresh review after a financially neutral change, and how well the interpreter handles unfamiliar domains. The evidence covers synthetic workshop tasks, bounded inputs and local fault schedules.",
      "[Source and manifest digests](../results/provenance-2026-12-06.json) · [Full comparison record](../results/comparison-2026-12-06.json) · [Research checkout](" +
        reports +
        "/tree/" +
        p.checkout +
        ")",
    ],
  },
];
