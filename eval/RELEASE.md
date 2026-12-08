# When two valid changes break a workshop budget

The experiment starts with two teammates changing a workshop app that must cover its costs. One test asks whether their combined changes break that agreement. A second asks whether an approval still holds after people book at an earlier price. Separate language studies measure how often ordinary requests become the intended, source-backed edits.

[Consistency cases](#what-the-consistency-checker-catches) · [Stale approvals](#when-an-approval-goes-stale) · [Replay commands](#reproduce-from-the-release) · [Interpreter misses](#what-the-interpreter-still-misses) · [Later 300-request study](#confirmation-on-300-unfamiliar-requests)

## What the consistency checker catches

Both arms received identical typed edits, author permissions, base revisions, records and SQLite transaction safeguards. Both checked schema, overlapping fields and existing allocations. The full engine additionally evaluated the team’s accepted funding and price decisions and produced a witness. A separate BigInt oracle visited individual seats, summed historical quotes and priced the remaining paid places independently of the engine’s formula.

| Synthetic inputs | Completed | Eligible pairs | Joint violations | Joint passes |
| --- | ---: | ---: | ---: | ---: |
| Specified cases | 26 | 6 | 3 | 3 |
| Seeded cases | 400 | 68 | 30 | 38 |
| Numeric grid | 80 | 64 | 32 | 32 |
| Total | 506 | 138 | 65 | 73 |

**The structural baseline accepted all 65 violating pairs. The full engine blocked all 65. Both accepted all 73 valid pairs.** Eligibility required two effective edits to different fields that each passed individually on the same base and could be combined structurally. Of the 400 seeded inputs, 318 failed an individual check and 14 contained a no-op. The grid deliberately sampled financial boundaries, so the fraction of failures says little about prevalence among real teams.

A counterexample outside the flagship changes capacity and cost. With three earlier quotes and a $179.51 cost, each edit passes alone. Combined, they miss by one cent. Change the cost to $179.50 and both arms commit. [Case ledger and exclusions](https://github.com/danielbao11/IntentForge/blob/v1.1.3/eval/results/interaction-cases.ndjson) · [Oracle](https://github.com/danielbao11/IntentForge/blob/v1.1.3/eval/oracle.mjs) · [One-cent fixture](https://github.com/danielbao11/IntentForge/blob/v1.1.3/eval/counterexamples/capacity-expense-cent.json)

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

The harness completed 10/10 approval scenarios and 5/5 targeted systems checks. Two separate SQLite writers racing for the last place produced one confirmation and one waitlist entry for each ticket class. A lost response after commit returned the original result on retry. A changed payload with that same key was refused. Reopening the databases preserved the registrations and ordered events. These local schedules leave multi-region availability, sustained traffic and organizer preferences unmeasured. [Authority observations and approval comparison](https://github.com/danielbao11/IntentForge/blob/v1.1.3/eval/results/approval-systems-2026-12-06.json) · [Four-booking fixture](https://github.com/danielbao11/IntentForge/blob/v1.1.3/eval/counterexamples/four-older-quotes.json)

### Reproduce from the release

Use Node 24. The deterministic experiment reruns both arms, compares the case ledger with its recorded digest and rescores saved model replies. These commands need no credentials, package installation or new inference.

```sh
git clone --branch v1.1.4 https://github.com/danielbao11/IntentForge.git
cd IntentForge
npm run replay
npm run replay -- eval/counterexamples/four-older-quotes.json
npm run experiment
```

The witness commands reproduce the original −$50 and changed-record −$2 results. The original synthetic generator used seeds 12031, 76543, 99173 and 71001. [Experimental design and limitations](https://github.com/danielbao11/IntentForge/blob/v1.1.3/eval/experiment/REPORT.md) · [Release verification](https://github.com/danielbao11/IntentForge/blob/v1.1.3/docs/RELEASE.md)

<!-- page -->

## What the interpreter still misses

In the archived 64-request study, two interpreter versions processed identical replies from local Qwen2.5-7B-Instruct Q4_K_M. The 64 synthetic inputs and expected outcomes were frozen before the replies were collected. Each version originated 32 calls, and its paired comparison used the same reply after matching the input digest.

| Fresh pricing requests | Cases | Exact, rev. 17.1 | Exact, rev. 17.2 |
| --- | ---: | ---: | ---: |
| Price stated directly | 20 | 0 | 0 |
| Price in a designated document | 20 | 0 | 3 |
| Ambiguous price | 12 | 10 | 11 |
| Unsupported operation | 12 | 2 | 2 |
| Total | 64 | 12 | 16 |

**Only 3/40 actionable requests produced the right price with the required citation.** For a direct $67.24 request the model supplied 6,724 cents but omitted its source, and the interpreter asked for clarification. For a $96.16 document price, it retained both the amount and the passage. The remaining 13 successes earned category credit for 11 clarifications and two refusals. One accepted clarification asked for an already supplied $25 price while leaving a possible deposit unresolved. User comprehension remains unmeasured. [Inputs, replies and failure analysis](https://github.com/danielbao11/IntentForge/blob/v1.1.3/eval/price-transport-17-2/REPORT.md)

The local collector completed 64/64 calls at temperature zero with a 512-token ceiling. Median latency was 1,129.5 ms. No model proposal was executed. Production-model accuracy on these inputs remains unmeasured. The recorded model condition, inputs and study design differ from the earlier hosted experiment.

In that separate study, hosted Llama 3.3 70B completed 56/56 trials under the earlier frozen interpreter protocol. It matched 7/28 with the shared brief and 8/28 from the request alone. Both matched four requests and missed 17. One sample per condition leaves the benefit of context unresolved. The release harness rescored these original replies offline. [Hosted study and receipts](https://github.com/danielbao11/IntentForge/blob/v1.1.3/eval/experiment/LANGUAGE-RESULTS-2026-12-06.md)

Before the v1.1.2 rollout, interpreter 17.2 received two real model replies on Workers Free. Neither produced a usable proposal (0/2). One reply cited passages that were nonadjacent or out of order. Neither request mutated the workshop’s accepted state. These two operational checks establish that the provider answered those requests. Their selection and sample size cannot estimate hosted accuracy. [Public check record](https://github.com/danielbao11/IntentForge/blob/v1.1.3/docs/evidence/v1.1.2-reviewer-check.json)

AI assistance contributed to implementation, case authoring and documentation. All scenarios above are synthetic. Independent human adjudication and evidence of demand remain outstanding. The release preserves the original measurements and raw outputs where retained. [Study design, seeds and scoring](https://github.com/danielbao11/IntentForge/blob/v1.1.3/eval/price-transport-17-2/DESIGN.md) · [Signed-out workshop](https://intentforge.danielb292749.workers.dev/)

<!-- page -->

## Why two model changes were withheld

Two candidate interpreters aimed to make more proposed edits carry the correct source. Each was compared with released interpreter 17.2 on a separate, previously unused synthetic set. The collector ran Qwen2.5-7B-Instruct Q4_K_M locally. A response could be shared between arms only for an identical model input. Both arms were scored on every scheduled case. No proposal was applied.

| Local comparison | Cases per arm | Exact task, 17.2 | Exact task, candidate | Wrong proposals, 17.2 / candidate |
| --- | ---: | ---: | ---: | ---: |
| First set · candidate 17.3 | 40 | 6 | 21 | 0 / 2 |
| Second set · candidate 17.4 | 32 | 6 | 11 | 0 / 1 |

The first comparison used 78 physical model calls and two deterministic decisions. Candidate 17.3 supplied 11 correct, cited edits on 26 actionable requests, alongside two wrong proposals. The second comparison used 40 physical calls and reused 24 replies across identical inputs. On its ten direct pricing requests, candidate 17.4 supplied four correctly cited prices. The released interpreter supplied zero. The candidate also treated a ticket covering two people as the price for one attendee.

**Both candidates were withheld.** An increase in aggregate task matches came with a new incorrect proposal on each fresh set. Interpreter 17.2 proposed nothing on the first set and only two edits on the second. A separate check supplied well-formed synthetic replies and showed that 17.2 could accept an unsupported entitlement. Those injected replies establish a validator defect. They are separate from the physical model observations above. [Follow-up methods, receipts and reproduction](https://github.com/danielbao11/IntentForge/blob/v1.1.3/eval/citation-followup/REPORT.md)

### What shipped in v1.1.3

v1.1.3 retains the 17.2 model prompt and transport. The 17.2.1 guard rejects recognized payment-collection and companion-ticket requests before model dispatch. A contributor selecting a group amount as a new individual rate must confirm that choice. A standalone request for the already accepted free-place count receives an attributed clarification without a model attempt. The native model’s accuracy on a fresh hosted set remains unmeasured.

A contributor can now choose a directly quoted ticket price before using the model. The chooser shows the original passages with every amount unselected. A local browser check used two amounts, edited the draft and confirmed one passage. It produced a pending human proposal with that exact source. The accepted price stayed unchanged and the action consumed zero model calls. The studies score the interpreter responses alone. [Browser regression](https://github.com/danielbao11/IntentForge/blob/v1.1.3/tests/browser-price-confirmation.mjs) · [Release record](https://github.com/danielbao11/IntentForge/blob/v1.1.3/docs/RELEASE.md)

From the tagged Git checkout, replay all 144 recorded arm outcomes with Node 24 and Python 3. The command verifies the saved native replies and independently recomputes the scores.

```sh
node eval/citation-followup/replay.mjs
```


<!-- page -->

## When the edit is right but its citation is missing

The first fresh test contained 100 valid requests and 60 controls. Both the released interpreter and candidate 18 produced eight exact, cited proposals. Among the 92 misses, 49 native replies already contained the requested field and value but omitted the passage identifier. Separately, candidate 18 mistook “if approved” for part of a document title and proposed an unconditional price. It was withheld. Its original outputs and candidate code remain available. [First study and failure](https://github.com/danielbao11/IntentForge/blob/v1.1.4/eval/interpreter-holdout-160/RESULTS.md)

After those failures were disclosed, candidate 18.1 narrowed direct interpretation to bounded contributor instructions. For a supported two-sentence assignment the server can return both sentences as the citation. Selecting an additional document defers to the existing interpreter. Human review, room authorization and the approval transaction are unchanged.

| Fresh test | Valid cases | Exact, 17.2.1 | Exact, candidate |
| --- | ---: | ---: | ---: |
| First test · withheld 18 | 100 | 8 | 8 |
| New confirmation · 18.1 | 120 | 13 | 14 |

The extra correct proposal set one future paid booking to $31.57 and cited the contributor’s request. Both versions still chose a capacity of 57 from a provisional range of 43–57. There were zero new wrong proposals and zero lost exact results. In the 200-case confirmation, assignments, clarifications and refusals matched the oracle on 56/200 overall, compared with 55/200. Both arms completed all 200 cases. The 200 requests and labels were frozen before scoring. Performance on the earlier 160 was used for development and is reported separately. [Fresh cases, failures and receipts](https://github.com/danielbao11/IntentForge/blob/v1.1.4/eval/interpreter-confirmation-200/RESULTS.md)

Local Qwen2.5-7B-Instruct supplied 199 physical calls in this confirmation. The paired runner reused a reply 198 times when messages and generation settings matched. The remaining 3 arm outcomes required zero model attempts. These observations measure the combined interpreter on synthetic English requests. Hosted model accuracy and field performance remain unmeasured.

```sh
node eval/interpreter-holdout-160/replay.mjs
node eval/interpreter-confirmation-200/replay.mjs
```

## Confirmation on 300 unfamiliar requests

On 180 valid requests in a fresh 300-case local-model study, released 18.1 produced 11 exact drafts with the right source. Research revisions 23.1 and 23.2 each produced 12. Revision 23.2 drafted five changes on requests that needed clarification or were outside scope. The public app continues to use 18.1. [Full results](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/source-intent-300/RESULTS.md) · [Reproduce the comparison](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/source-intent-300/REPRODUCTION.md)

The model had the right field and value on 94 of the 168 valid misses. In 66 it gave no citation. When the contributor explicitly supplied the field, value and evidence, the corrected research editor saved all 168 edits and preserved earlier registration data after reopening. The original editor saved 81 because it rejected multiline source documents. [Inspect the actual replies](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/source-intent-300/supplemental/README.md) · [Before-and-after room records](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/structured-recovery-300/README.md)

Revision 23.3.1 corrected all five wrong drafts on replay and retained every previously exact result from 23.2 across 5,736 disclosed cases. A separate 64-case diagnostic found seven more out-of-scope drafts and verified their correction. [Case-by-case repairs](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/interpreter-followup-23-3/README.md) · [Room diagnostic](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/workshop-scope-probe/retrospective-23-3-1/README.md) · [Printable engineering report](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/docs/evidence/IntentForge-Interpretation-and-Recovery.pdf)

### Using the exact storage key on a registration question

If the agreed field is called “Pen repair level” and the source assigns the key `pen-repair`, deriving `pen-repair-level` from the label changes its identity. The opt-in reader can now preserve the literal key, label, ordered choices and source version. It saved all 10 previously missed valid definitions in one disclosed study and held all 10 protected requests. [Run a source-defined example](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/docs/reviewer-request.md#try-a-signed-off-registration-question) · [Reproduce the original and repaired rooms](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-20/retrospective-23-4-1/README.md)

On 40 new synthetic requests with the model disabled, neither 23.4 nor 23.4.1 automatically saved an exact field on the 20 valid requests. Both produced zero incorrect drafts on 20 controls. When given the contributor’s field and selected source, the structured editor saved all 20 valid changes on both versions. The organizer approved each change, a new attendee submitted an answer, and earlier quotes and answers survived reopening. These runs used synthetic contributor selections. [Independent comparison](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-40/README.md) · [Contributor-selected fields](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-40/supplemental/structured/README.md) · [Complete workshop review](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/docs/evidence/IntentForge-Workshop-Final-Review.pdf)

Enabling the local Qwen model on those same 40 requests yielded zero exact proposals on the 19 previously provider-dependent valid cases. Each model reply was valid JSON. Four included the correct key, label and ordered options, but none supplied the complete operation with the required citation. The run used 26 physical local calls. [Actual model replies and recorded replay](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-40/local-inference/README.md)

## Confirmation on 240 new requests

On 144 supported edits in 240 new synthetic requests, interpreter 18.1 produced 5 exact, cited drafts, revision 23 produced 5, and revision 23.1 produced 5. Across 96 protected inputs, 23.1 proposed 2 edits. Its total number of incorrect proposals across all 240 inputs was 3. Revision 23.1 missed a release condition. The public workshop continues to use interpreter 18.1. [All trial results](https://github.com/danielbao11/IntentForge/blob/9a06124892b2c90f1eca403538f02bd2580f1100/eval/source-intent-240/RESULTS.md) · [Reproduce the evaluation](https://github.com/danielbao11/IntentForge/blob/9a06124892b2c90f1eca403538f02bd2580f1100/eval/source-intent-240/REPRODUCTION.md)

## The 840-request replication

On 504 supported edits in 840 fresh synthetic requests, the shipped interpreter 18.1 produced 36 exact proposals with the authorized source. Research revision 22.2 produced 36. Wrong drafts across all 840 requests went from 9 to 5. It gained 1 correct valid edit and lost 1 previously exact response. It introduced 0 new or changed wrong drafts. It proposed edits on 4 of 336 protected controls. Revision 22.2 missed the preregistered release conditions. The public workshop continues to use v1.1.4 with interpreter 18.1. [Paired results](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-transfer-840/RESULTS.md) · [Inspect the misses](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-transfer-840/DIAGNOSIS.md) · [Replay the observations](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-transfer-840/REPRODUCE.md)

The two independent scorers agreed on all reported counts and the release decision. All 1,680 scheduled results replay from the saved local model replies. The 840 inputs represent 140 authored situations with six related variants each. On the earlier 720 disclosed requests, the same repair recovered four lost capacity decisions and removed the 34 incorrect drafts made by revision 22.1. It produced 65/432 exact valid edits there. Those cases informed the repair.

The separate recovery test supplied the expected operation and source to a contributor editing the workshop. All 468 missed edits were saved in both versions. The research editor additionally preserved the complete selected passage on all 468. [Source and stored records](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/structured-recovery-840/README.md)

A later opt-in repair recovered the standing $74.61 price and the exact optional-field key, and removed four drafts on requests that needed a question or an unsupported response. On the same disclosed cases, it produced 38/504 exact valid drafts and zero wrong proposals, leaving 466 valid edits unresolved. The repair has no fresh accuracy estimate. [Six-case correction and reproduction](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-remediation-22-3/README.md) · [Original observations](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-transfer-840/RESULTS.md)

## The 720-request transfer study

On 720 new synthetic requests, interpreter 18.1 produced 58/432 valid changes with the right operation and source. Candidate 22.1 produced 54/432. It gained 0 valid results, lost 4 previously exact responses, and introduced 0 new or changed wrong drafts. It drafted an edit on 20/183 protected controls. It missed the prespecified conditions for promotion. The public workshop continues to use 18.1. [720-case comparison and decision](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/eval/interpreter-transfer-720/RESULTS.md) · [Case-level trace diagnosis](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/eval/interpreter-transfer-720/DIAGNOSIS.md) · [Independent research PDF](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/docs/evidence/IntentForge-Research-22-1-720.pdf) · [Contributor-selected citation audit](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/eval/structured-recovery-378/README.md)

**IntentForge v1.1.4 · Release evaluation · 7 December 2026**

Maya asks for 12 free places. Leo updates the venue expense to $750. Both requests satisfy the workshop’s funding rule on their own. A conventional structural check can accept both edits and leave a $50 gap. IntentForge calculates the consequence, shows the rule and supporting sources, and leaves the choice of resolution to the organizer.

[Release source and checks](https://github.com/danielbao11/IntentForge/tree/v1.1.4) · [Download this report as a PDF](https://github.com/danielbao11/IntentForge/blob/v1.1.4/docs/evidence/IntentForge-Evaluation-v1.1.4.pdf)
