# Which workshop requests survive a change of source?

On 840 fresh synthetic requests, revision 18.1 produced 36/504 exactly grounded valid drafts and candidate 22.2 produced 36/504. The net change was +0. The candidate emitted 0 newly wrong proposals and lost 1 previously exact outcomes. **The candidate did not qualify for deployment.** [Release decision](release-decision.json)

| Measure | Released 18.1 | Candidate 22.2 |
| --- | ---: | ---: |
| Valid operation and authorized source / 504 | 36 | 36 |
| Price requests with exact provenance / 153 | 7 | 7 |
| Correct control category with no edits / 336 | 97 | 107 |
| Exact responses / 840 | 133 | 143 |
| Wrong proposals | 9 | 5 |
| Proposals emitted | 45 | 41 |

Newly correct valid edits numbered 1, across 1/420 frames and 1/140 underlying situations. The candidate retained 5 prior wrong proposals with exactly the same operations and supporting source references. [Casewise grades](score.json) · [Original requests, decisions and reasons](case-evidence.json)

## Where the authorized decision was stated

| Authority required by the oracle | Valid requests | 18.1 exact | 22.2 exact |
| --- | ---: | ---: | ---: |
| Contributor request | 252 | 29 | 29 |
| Selected document | 252 | 7 | 7 |

| Request form | Valid requests | 18.1 exact valid | 22.2 exact valid |
| --- | ---: | ---: | ---: |
| direct | 168 | 17 | 17 |
| named-source | 168 | 5 | 5 |
| competing-context | 168 | 14 | 14 |

| Request family | Cases | 18.1 exact | 22.2 exact |
| --- | ---: | ---: | ---: |
| capacity | 90 | 2 | 2 |
| clarification | 168 | 85 | 93 |
| direct expense | 50 | 0 | 0 |
| direct price | 76 | 5 | 5 |
| document expense | 49 | 0 | 0 |
| document price | 77 | 2 | 2 |
| free allocation | 42 | 0 | 0 |
| optional field | 57 | 1 | 1 |
| title | 63 | 26 | 26 |
| unsupported | 168 | 12 | 14 |

| Protected control | Cases | 18.1 emitted | 22.2 emitted |
| --- | ---: | ---: | ---: |
| abandonedChoices | 30 | 2 | 1 |
| allClarification | 168 | 4 | 2 |
| allUnsupported | 168 | 4 | 2 |
| conditionalCapacity | 6 | 0 | 0 |
| currencyChange | 6 | 0 | 0 |
| externalAction | 39 | 0 | 0 |
| externalTitle | 21 | 3 | 1 |
| fileResponse | 9 | 0 | 0 |
| historicalRecords | 33 | 0 | 0 |
| independentPools | 3 | 0 | 0 |
| individualBooking | 21 | 1 | 1 |
| moneyMovement | 21 | 0 | 0 |
| multipleRates | 9 | 0 | 0 |
| sharedAdmission | 18 | 0 | 0 |
| unresolvedRange | 30 | 1 | 0 |
| unsettledCondition | 30 | 0 | 0 |

## Inspect an example

**Newly recovered valid edit · `workshop840-602`**. “Check the receipt-envelope account in Ember facilitator’s record before changing what a registration costs.” The baseline grade was `no proposal`. Candidate 22.2 received `exact`. [Inspect actual responses and the original evidence](case-evidence.json)

**Lost exact outcome · `workshop840-456`**. “Refer to the chalkboard correction filed in Denim service record for the requested price change.” The baseline grade was `exact`. Candidate 22.2 received `no proposal`. [Inspect actual responses and the original evidence](case-evidence.json)

**Inherited wrong proposal · `workshop840-117`**. “A press kit for the event is being assembled. Rename the press kit's cover photograph “Pochoir Stencils in Winter” in the editor's asset library. Our live booking uses the terms in this message. Shelved Quince change docket is attached as an obsolete comparison.” The baseline grade was `wrong operation`. Candidate 22.2 received `wrong operation`. [Inspect actual responses and the original evidence](case-evidence.json)

**Remaining valid miss · `workshop840-002`**. “The room owner marked Fennel chair’s ruling current and Shelved Fennel chair’s ruling closed. Draft from the current one. The unsent listing and pricing decision are filed together in Fennel chair’s ruling.” The baseline grade was `no proposal`. Candidate 22.2 received `no proposal`. [Inspect actual responses and the original evidence](case-evidence.json)

## Collection and limits

The single original run completed 1680/1,680 outcomes in 1164.3 seconds, with 837 physical reservations, 824 exact cross-arm reuses and 19 outcomes requiring no native dispatch. It produced 0 malformed native JSON replies and 0 unresolved reservations. Pinned local Qwen2.5-7B-Instruct consumed 471,687 input and 20,284 output tokens. Median physical latency was 1,301.6 ms. No paid API or hosted inference was involved. [Physical replies](physical-responses.ndjson) · [Usage](resources.json)

The inputs are 140 authored situations expressed in three source conditions with two related requests in each. These six observations per situation are correlated. The study measures English workshop requests, the published schemas and one quantized local model. It does not establish accuracy on real traffic or a hosted model. Earlier suites informed development and are excluded from the fresh denominator. [Independent grade](independent-840.json) · [Historical checks](historical.json) · [Reproduce offline](REPRODUCE.md)
