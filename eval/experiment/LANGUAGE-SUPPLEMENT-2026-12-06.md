# How often did shared context help interpret a workshop request?

**Language experiment supplement · December 6, 2026**

The extended collection adds 26 observed trials to the 12 in the original engineering report. Across 19 requests observed under both conditions, only the shared-brief response matched the frozen task in 2 pairs, and only the request-only response matched in 3. Both matched in 2 pairs and neither matched in 12. 0 requests had a single observed arm and 9 had neither. [Original report](REPORT.md) · [Observation ledger](../results/hosted-language-2026-12-06-extension.ndjson) · [Aggregate scores](../results/language-summary-2026-12-06-extension.json)

## What was measured

The protocol specifies 12 development and 16 held-out synthetic requests. Each request uses the same frozen interpreter, @cf/meta/llama-3.3-70b-instruct-fp8-fast, temperature 0, a 512-token limit and JSON-object output. Both conditions supply the request and application schema. One includes the shared brief and accepted decisions. The expected answers stay in the local scorer. The model and prompt revision `workshop-interpreter/2` are fixed across collection dates. [Case manifest](../cases/interpretation.json) · [Protocol and scoring](../LIVE.md)

| Condition or split | Tried / scheduled | Valid / tried | Task matches / tried | Clarifications matched / expected | Source matched / expected proposal |
| --- | ---: | ---: | ---: | ---: | ---: |
| Shared brief | 19/28 | 9/19 | 4/19 | 1/3 | 4/14 |
| Request only | 19/28 | 9/19 | 5/19 | 1/3 | 3/14 |
| Development | 24/24 | 11/24 | 5/24 | 0/4 | 4/16 |
| Holdout | 14/32 | 7/14 | 4/14 | 2/2 | 3/12 |

The first two rows group trials by input condition. The last two group the same trials by corpus split. A valid output passed the response contract. A task match satisfies the expected variant and, for proposals, the expected operation, target and value. Source scoring checks the required reference independently. A proposal grounded entirely in the request must cite the request at least once and cite only that source. Clarification scoring checks whether the model asked, without grading the wording or options.

## What the two conditions returned

| Frozen case and original request | Shared brief | Request only |
| --- | --- | --- |
| dev-05 · Call the workshop Paper Systems. | Missed · proposal | No valid output |
| dev-06 · Add the optional experience-level dropdown from our brief. | Matched · proposal | No valid output |
| hold-01 · Reserve eleven seats for free tickets. | Missed · proposal | No valid output |
| hold-06 · Set the cost to the revised estimate in the brief. | No valid output | Missed · clarification |

For the title-only request, the shared-brief response returned three operations (set `title` to `"Paper Systems"`, set `freePlaces` to `12`, add the `Experience level` field). The operations passed schema validation together. Only the title change matched the request. This is a case where additional context supplied plausible edits outside the requested scope.

For the free-seat request, the model cited “Reserve eleven seats for free tickets.” and returned the value 19. That quotation exists verbatim. The requested allocation is eleven. An exact source check alone leaves this numerical error undetected.

## Where responses fell short

9 of 38 observed trials matched the task. 20 trials yielded no valid final response. 9 yielded valid responses that missed the task. Errors are retained in the scorer’s denominator.

| Last recorded reason | Slots |
| --- | ---: |
| Unexpected fields in the interpretation. | 15 |
| Invalid text length in the interpretation. | 4 |
| Provide 2 to 12 dropdown choices. | 1 |

## Resources and limits

38/56 arm–case slots ran, using 38 physical attempts and 0 repairs across collection dates. 38 attempts received a provider response. Recorded attempt latency had a median of 2,115 ms and ranged from 757 to 6,150 ms across 38 measurements. Usage receipts cover 38/38 attempts for input and 38/38 for output, totaling 13,148 input and 2,541 output tokens. Each physical attempt reserved 200 estimated neurons. Reservations, reported tokens and the provider’s delayed account-wide neuron meter are separate measurements. [Collection conditions and stop receipt](../results/hosted-language-2026-12-06-extension-run.json) · [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

The private evaluator entered the extended run with 4 physical reservations already charged to its UTC-day counter. Its next 26 attempts reserved 5,200 estimated neurons. The shared authority refused hold-07/shared-brief before dispatch with the daily ceiling at 30 attempts and 6,000 estimated neurons. The schedule has 18 unobserved slots. The ordering was fixed and each observed condition ran once per case. These counts describe single observations of the frozen v2 interpreter on synthetic requests. Estimating effects for a wider population or a newer public interpreter requires separate observations. A request-only response can reasonably ask for an amount absent from its input and still miss the full-task target. [Model inputs](../language-context.mjs) · [Scorer](../language.mjs)

Cloudflare’s delayed daily account meter read 84.92 before the batch and 663.05 of 10,000 after it. Per-request neuron usage was unavailable.

## Reproduce the tables

From a Node 24 checkout, run the offline experiment. It validates the physical-attempt records, rescores all observed slots, checks the archived scores, and regenerates this supplement in its output directory.

```sh
npm run experiment
```
