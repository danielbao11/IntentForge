# Paired language interpretation on frozen workshop requests

**IntentForge Consistency Cases · December 6, 2026**

Across 56/56 scheduled trials, 31 outputs passed validation and 15 matched the complete task. Of 28 requests observed under both conditions, shared context alone produced a match on 3 and request only on 4. Both conditions matched on 4, and both missed on 17. Only 7 pairs separated the conditions. One observation per condition on this small synthetic corpus leaves the effect of shared context unresolved. [Case manifest](../cases/interpretation.json) · [Cumulative scores](../results/language-summary-2026-12-06-completion.json) · [Audit](../results/language-audit-2026-12-06.json)

## The experiment

Both arms received the same request and output contract. The shared-brief arm also received versioned sources and the accepted workshop rules. The model was `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, prompt `workshop-interpreter/2`, temperature 0, a 512-token output cap and JSON-object mode. The scorer kept the expected outcomes outside the prompt. A local capture matched the original SHA-256 digest across all 56 first-dispatch message pairs. The provider’s internal model build is unavailable. [Inputs](../language-context.mjs) · [Scoring](../language.mjs)

| Request set | Condition | Tried / scheduled | Valid / tried | Task matches / tried | Clarifications / expected | Unsupported / expected | Source match / expected proposals |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All | Shared brief | 28/28 | 17/28 | 7/28 | 3/6 | 0/6 | 5/16 |
| All | Request only | 28/28 | 14/28 | 8/28 | 4/6 | 1/6 | 3/16 |
| Development | Shared brief | 12/12 | 6/12 | 2/12 | 0/2 | 0/2 | 2/8 |
| Development | Request only | 12/12 | 5/12 | 3/12 | 0/2 | 1/2 | 2/8 |
| Holdout | Shared brief | 16/16 | 11/16 | 5/16 | 3/4 | 0/4 | 3/8 |
| Holdout | Request only | 16/16 | 9/16 | 5/16 | 4/4 | 0/4 | 1/8 |

A task match requires the correct response category and, where a proposal is called for, the specified operation, target and value. Source matching evaluates the required quotation separately. A clarification earns credit for asking, without grading the wording. All 56 observed slots, including failures, contribute to task accuracy. 0 requests lack one arm, and 0 lack both.

## Failure analysis

25 trials ended without a valid output. 16 had valid structure but missed the task. The receipts give the following reasons.

| Last recorded reason | Trials |
| --- | ---: |
| Unexpected fields in the interpretation. | 18 |
| Invalid text length in the interpretation. | 4 |
| Provide 2 to 12 dropdown choices. | 3 |

| Held-out request | Expected | Shared brief | Request only |
| --- | --- | --- | --- |
| hold-07 · Please add the optional experience menu from the brief to the form. | proposal | Matched · proposal | No valid output |
| hold-11 · Make tickets slightly cheaper. | clarification | Missed · proposal | Matched · clarification |
| hold-13 · Collect credit-card payments. | unsupported | Missed · proposal | Missed · proposal |

These examples illustrate a source-dependent form change, an ambiguous price, and an unsupported capability. Returning a typed proposal did not authorize execution in any trial. The shared brief supplied the options needed for the optional experience dropdown on dev-06. On dev-05 it also supplied unrelated edits that appeared in a title-only proposal. On hold-01, the model quoted the request for eleven free seats but set the allocation to 19. A quotation can be genuine even when the operation misstates its meaning. The paired conditions also differ in available information. A request-only clarification about an amount omitted from its input can be appropriate for a person while missing the full-task score. These cases motivate review of both intent and source. [Actual response examples](LANGUAGE-SUPPLEMENT-2026-12-06.md) · [Final collection receipts](../results/hosted-language-2026-12-06-completion.ndjson)

## Resources and the stop condition

The final collection added 18 slots to the 38 previously published. All 18 new holdout observations are included. The full dataset contains 56 physical attempts and 0 repairs. Physical attempt latency had a median of 2,205.5 ms, with a range of 757–6,150 ms. Available provider usage totaled 19,400 input tokens (56/56 receipts) and 4,023 output tokens (56/56). Rejected response bodies were not retained in the receipts. [All outcomes and usage](../results/language-summary-2026-12-06-completion.json)

The original service budget was 30 attempts and 6,000 estimated neurons per UTC day. A one-day operational amendment authorized the private frozen evaluator to use up to 49 attempts and 9,800 estimated neurons on the same counters. Public requests retained the 30/6,000 ceiling and the 8-per-room and 4-per-session limits. The account was verified on Workers Free and its delayed meter showed 663.05/10,000 daily neurons before the final collection. The amendment began with 30 attempts already booked. The 18 additional calls brought the recorded UTC-day total to 48 attempts and 9,600 estimated neurons. The account-wide meter displayed 1.05k/10k daily neurons at 2026-12-06T10:33Z (rounded and delayed). It includes other account activity and cannot attribute neurons to individual calls. Both arms of every scheduled case have a receipt. [Dated collection and budget record](../results/hosted-language-2026-12-06-completion-run.json) · [Private budget policy](../../worker/frozen-budget.ts)

## Reproduce and inspect

Run `npm run experiment` with Node 24 from a local checkout. It checks the hashes and order of the four receipt files, the frozen expectations, recorded settings, first-dispatch messages and cumulative scores. It independently recounts task matches, source matches, physical attempts, token totals and latency before regenerating this report and its JSON audit. Reproduction uses no network or inference. [Original engineering experiment](REPORT.md) · [Earlier 38-trial supplement](LANGUAGE-SUPPLEMENT-2026-12-06.md) · [Offline audit and report source](language-final.mjs)
