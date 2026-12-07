# When two valid changes break a workshop budget

**IntentForge v1.1.2 · Release evaluation · 7 December 2026**

Maya asks for 12 free places. Leo updates the venue expense to $750. Both requests satisfy the workshop’s funding rule on their own. A conventional structural check can accept both edits and leave a $50 gap. IntentForge calculates the consequence, shows the rule and supporting sources, and leaves the choice of resolution to the organizer.

[Release source and checks](https://github.com/danielbao11/IntentForge/tree/v1.1.2) · [Download this report as a PDF](https://github.com/danielbao11/IntentForge/blob/v1.1.2/docs/evidence/IntentForge-Evaluation-v1.1.2.pdf)

## What the consistency checker catches

Both arms received identical typed edits, author permissions, base revisions, records and SQLite transaction safeguards. Both checked schema, overlapping fields and existing allocations. The full engine additionally evaluated the team’s accepted funding and price decisions and produced a witness. A separate BigInt oracle visited individual seats, summed historical quotes and priced the remaining paid places independently of the engine’s formula.

| Synthetic inputs | Completed | Eligible pairs | Joint violations | Joint passes |
| --- | ---: | ---: | ---: | ---: |
| Specified cases | 26 | 6 | 3 | 3 |
| Seeded cases | 400 | 68 | 30 | 38 |
| Numeric grid | 80 | 64 | 32 | 32 |
| Total | 506 | 138 | 65 | 73 |

**The structural baseline accepted all 65 violating pairs. The full engine blocked all 65. Both accepted all 73 valid pairs.** Eligibility required two effective edits to different fields that each passed individually on the same base and could be combined structurally. Of the 400 seeded inputs, 318 failed an individual check and 14 contained a no-op. The grid deliberately sampled financial boundaries, so the fraction of failures says little about prevalence among real teams.

A counterexample outside the flagship changes capacity and cost. With three earlier quotes and a $179.51 cost, each edit passes alone. Combined, they miss by one cent. Change the cost to $179.50 and both arms commit. [Case ledger and exclusions](https://github.com/danielbao11/IntentForge/blob/v1.1.2/eval/results/interaction-cases.ndjson) · [Oracle](https://github.com/danielbao11/IntentForge/blob/v1.1.2/eval/oracle.mjs) · [One-cent fixture](https://github.com/danielbao11/IntentForge/blob/v1.1.2/eval/counterexamples/capacity-expense-cent.json)

<!-- page -->

## When an approval goes stale

The organizer can explicitly replace the $25 ticket decision with $27. With 28 paid places and $750 in costs the proposed plan initially leaves $6. A confirmed booking keeps its original quote. Four bookings at $25 plus 24 places at $27 bring in $748, leaving a $2 shortfall at capacity.

| Old $25 bookings | Projected balance | Candidate-only approval with fresh rule checks | Room using original approval |
| ---: | ---: | --- | --- |
| 0 | +$6 | Eligible | Accepted |
| 1 | +$4 | Eligible | Rejected as stale |
| 3 | $0 | Eligible | Rejected as stale |
| 4 | −$2 | Blocked by funding rule | Rejected as stale |

The candidate identity matched in 8/8 changed paid-booking cases. Retaining fresh rule checks in the weaker comparison would have allowed only 3/8 through, all still solvent. The room bound approval to the exact booking evidence and rejected the old approval in 8/8. It also required a new review after one free booking left the balance unchanged. Binding evidence protects the decision a human actually saw, at the cost of extra review after some harmless changes.

The harness completed 10/10 approval scenarios and 5/5 targeted systems checks. Two separate SQLite writers racing for the last place produced one confirmation and one waitlist entry for each ticket class. A lost response after commit returned the original result on retry. A changed payload with that same key was refused. Reopening the databases preserved the registrations and ordered events. These local schedules leave multi-region availability, sustained traffic and organizer preferences unmeasured. [Authority observations and approval comparison](https://github.com/danielbao11/IntentForge/blob/v1.1.2/eval/results/approval-systems-2026-12-06.json) · [Four-booking fixture](https://github.com/danielbao11/IntentForge/blob/v1.1.2/eval/counterexamples/four-older-quotes.json)

### Reproduce from the release

Use Node 24. The deterministic experiment reruns both arms, compares the case ledger with its recorded digest and rescores saved model replies. These commands need no credentials, package installation or new inference.

```sh
git clone --branch v1.1.2 https://github.com/danielbao11/IntentForge.git
cd IntentForge
npm run replay
npm run replay -- eval/counterexamples/four-older-quotes.json
npm run experiment
```

The witness commands reproduce the original −$50 and changed-record −$2 results. The original synthetic generator used seeds 12031, 76543, 99173 and 71001. [Experimental design and limitations](https://github.com/danielbao11/IntentForge/blob/v1.1.2/eval/experiment/REPORT.md) · [Release verification](https://github.com/danielbao11/IntentForge/blob/v1.1.2/docs/RELEASE.md)

<!-- page -->

## What the interpreter still misses

The release uses interpreter 17.2. In the archived 64-request study, two interpreter versions processed identical replies from local Qwen2.5-7B-Instruct Q4_K_M. The 64 synthetic inputs and expected outcomes were frozen before the replies were collected. Each version originated 32 calls, and its paired comparison used the same reply after matching the input digest.

| Fresh pricing requests | Cases | Exact, rev. 17.1 | Exact, rev. 17.2 |
| --- | ---: | ---: | ---: |
| Price stated directly | 20 | 0 | 0 |
| Price in a designated document | 20 | 0 | 3 |
| Ambiguous price | 12 | 10 | 11 |
| Unsupported operation | 12 | 2 | 2 |
| Total | 64 | 12 | 16 |

**Only 3/40 actionable requests produced the right price with the required citation.** For a direct $67.24 request the model supplied 6,724 cents but omitted its source, and the interpreter asked for clarification. For a $96.16 document price, it retained both the amount and the passage. The remaining 13 successes earned category credit for 11 clarifications and two refusals. One accepted clarification asked for an already supplied $25 price while leaving a possible deposit unresolved. User comprehension remains unmeasured. [Inputs, replies and failure analysis](https://github.com/danielbao11/IntentForge/blob/v1.1.2/eval/price-transport-17-2/REPORT.md)

The local collector completed 64/64 calls at temperature zero with a 512-token ceiling. Median latency was 1,129.5 ms. No model proposal was executed. Production-model accuracy on these inputs remains unmeasured. The recorded model condition, inputs and study design differ from the earlier hosted experiment.

In that separate study, hosted Llama 3.3 70B completed 56/56 trials under the earlier frozen interpreter protocol. It matched 7/28 with the shared brief and 8/28 from the request alone. Both matched four requests and missed 17. One sample per condition leaves the benefit of context unresolved. The release harness rescored these original replies offline. [Hosted study and receipts](https://github.com/danielbao11/IntentForge/blob/v1.1.2/eval/experiment/LANGUAGE-RESULTS-2026-12-06.md)

Before the release rollout, the unchanged 17.2 interpreter received two real model replies on Workers Free. Neither produced a usable proposal (0/2). One reply cited passages that were nonadjacent or out of order. Neither request mutated the workshop’s accepted state. These two operational checks establish that the provider answered those requests. Their selection and sample size cannot estimate hosted accuracy. [Public check record](https://github.com/danielbao11/IntentForge/blob/v1.1.2/docs/evidence/v1.1.2-reviewer-check.json)

AI assistance contributed to implementation, case authoring and documentation. All scenarios above are synthetic. Independent human adjudication and evidence of demand remain outstanding. The release preserves the original measurements and raw outputs where retained. [Study design, seeds and scoring](https://github.com/danielbao11/IntentForge/blob/v1.1.2/eval/price-transport-17-2/DESIGN.md) · [Signed-out workshop](https://intentforge.danielb292749.workers.dev/)
