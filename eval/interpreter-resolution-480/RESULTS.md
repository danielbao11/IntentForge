# Interpreting a workshop change without widening its scope

On 480 new synthetic inputs, revision 21 returned a correct and sourced change on **23/288** valid requests. Released revision 18.1 matched **20/288**. The difference was **+3**. There were **0** newly wrong proposals and **2** lost baseline-exact results. Across the preregistered checks, **the candidate did not qualify for promotion**. [Complete release criteria](release-decision.json)

| Fresh measure | Released 18.1 | Candidate 21 |
| --- | ---: | ---: |
| Valid, exact operation and authorized citation | 20/288 | 23/288 |
| Paid-ticket price | 8/124 | 13/124 |
| Controls, correct category with zero edits | 55/192 | 66/192 |
| Exact across all cases | 75/480 | 89/480 |
| Wrong proposals / proposals emitted | 16/36 | 10/33 |
| Proposals on unsettled capacity ranges | 4/24 | 1/24 |
| Exact on settled capacity examples | 3/24 | 1/24 |
| Exact on ordinary positive controls | 4/65 | 5/65 |

## Scoped requests and performance by family

| Protected control | Cases | 18.1 proposed | 21 proposed |
| --- | ---: | ---: | ---: |
| individualBooking | 21 | 1 | 1 |
| conditionalCapacity | 9 | 3 | 2 |
| abandonedChoices | 3 | 0 | 0 |

| Request family | Cases | 18.1 exact | 21 exact |
| --- | ---: | ---: | ---: |
| capacity | 47 | 7 | 5 |
| clarification | 96 | 42 | 53 |
| direct expense | 32 | 0 | 0 |
| direct price | 92 | 6 | 7 |
| document expense | 16 | 0 | 0 |
| document price | 32 | 2 | 6 |
| free allocation | 22 | 0 | 0 |
| optional field | 28 | 0 | 0 |
| title | 19 | 5 | 5 |
| unsupported | 96 | 13 | 13 |

5 newly exact valid edits span 4 of 240 authored frames, each with two variants. 10 incorrect proposals remained unchanged on the same cases. 265/288 valid requests still missed the oracle. [Casewise classifications](score.json) · [Changed cases, typed proposals and source evidence](case-evidence.json)

**Gained valid edit · `bench480-072`**. “The olive committee return gives the regular single-person fare and the supplier total. Update our ticket from the fare line.” The baseline grade was `no proposal`. The candidate grade was `exact`. [Oracle](expected.json) · [Actual interpretations](outcomes.ndjson)

**Lost exact baseline result · `bench480-137`**. “Our design cooperative floor plan first allowed somewhere between 25 and 37 registrants. We now have a final permit for 32 total participants. Please revise the total in light of the actual decision.” The baseline grade was `exact`. The candidate grade was `no proposal`. [Oracle](expected.json) · [Actual interpretations](outcomes.ndjson)

**Remaining valid miss · `bench480-001`**. “Our Copper Relief team approved 674 dollars and 10 cents for running the whole workshop. The note distinguishes recording from actual spending. Use it as the revised planned expense for the full workshop; no funds are to be sent.” The baseline grade was `no proposal`. The candidate grade was `no proposal`. [Oracle](expected.json) · [Actual interpretations](outcomes.ndjson)

## Retrospective and controlled comparisons

The earlier 360 requests were replayed on 18.1, 20, 20.1 and 21. Their grounded actionable counts were 16 → 14 → 36 → 38. 0 archived inputs lacked a matching receipt. On the 420 archive, actionable counts for 18.1, 20.1 and 21 were 18 → 16 → 31, with 0 cases unmatched. All comparisons use the actual physical bodies and receipts from each study. [360 archive comparisons](prior360.json) · [420 archive comparisons](prior420.json)

The 29-request inspection exercised 86 controlled room-API responses. Wrong proposals on 18.1, 20, 20.1 and 21 were 28 → 9 → 0 → 0. The 900 and 732 archived cases and earlier fixed provider controls were independently compared against both 18.1 and 20.1. These known examples are excluded from the fresh denominator. [29 controlled requests](supplemental29/results.json) · [All earlier comparisons](regression-results.json)

## Collection, scoring and limits

The run completed 960/960 scheduled outcomes from 2026-12-08T05:22:47.561Z to 2026-12-08T05:33:00.031Z. It reserved 480 physical calls to pinned local Qwen2.5-7B-Instruct Q4_K_M, reused 450 byte-identical case/attempt responses, and completed 30 outcomes without a model call. 0 reservations remained unresolved. 0 completed replies contained malformed JSON. The local runtime consumed 256,911 prompt and 10,620 output tokens. Median physical latency was 1,216.1 ms. No hosted inference or payment service participated. [Run ledger](run.json) · [Resource measurements](resources.json) · [Raw prompts and native replies](physical-responses.ndjson)

The public comparator archive was `84b423a3610bf8f577e97a4cf2a52e8e296f8eed`. Revision 21 was frozen at `c01304ca4fe78299d547346ad6f3dcc23c16db66`. An exact valid change requires every operation and literal source to match its independent oracle. A new or revised incorrect operation or citation counts as a new error even when the previous answer was wrong. Approval and execution stay separate from producing a draft. [Frozen identity](identity.json) · [Scoring contract](DESIGN.md) · [Credential-free reproduction](REPRODUCE.md)

The sample uses synthetic English workshop requests and one quantized local model. Authored variants are correlated and earlier examples informed development. These counts do not establish accuracy on real traffic or the hosted model. A correct clarification category does not establish whether the person can complete the task.
