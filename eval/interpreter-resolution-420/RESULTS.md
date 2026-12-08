# Interpreting a workshop change without widening its scope

On 420 new synthetic inputs, revision 20.1 returned a correct and sourced change on **16/252** valid requests. Released revision 18.1 matched **18/252**. The difference was **-2**. There were **0** newly wrong proposals and **2** lost baseline-exact results. Across the four preregistered checks, **the candidate did not qualify for promotion**. [Complete release criteria](release-decision.json)

| Fresh measure | Released 18.1 | Candidate 20.1 |
| --- | ---: | ---: |
| Valid, exact operation and authorized citation | 18/252 | 16/252 |
| Paid-ticket price | 12/132 | 12/132 |
| Controls, correct category with zero edits | 69/168 | 75/168 |
| Exact across all cases | 87/420 | 91/420 |
| Wrong proposals / proposals emitted | 5/23 | 4/20 |
| Proposals on unsettled capacity ranges | 0/28 | 0/28 |
| Exact on settled capacity examples | 3/20 | 1/20 |
| Exact on ordinary positive controls | 1/30 | 1/30 |

## Scoped requests and performance by family

| Protected control | Cases | 18.1 proposed | 20.1 proposed |
| --- | ---: | ---: | ---: |
| individualBooking | 26 | 2 | 2 |
| conditionalCapacity | 20 | 0 | 0 |
| abandonedChoices | 12 | 0 | 0 |

| Request family | Cases | 18.1 exact | 20.1 exact |
| --- | ---: | ---: | ---: |
| capacity | 26 | 3 | 1 |
| clarification | 84 | 52 | 58 |
| direct expense | 28 | 0 | 0 |
| direct price | 96 | 6 | 6 |
| document expense | 14 | 0 | 0 |
| document price | 36 | 6 | 6 |
| free allocation | 20 | 0 | 0 |
| optional field | 16 | 0 | 0 |
| title | 16 | 3 | 3 |
| unsupported | 84 | 17 | 17 |

0 newly exact valid edits span 0 of 210 authored frames, each with two variants. 4 incorrect proposals remained unchanged on the same cases. 236/252 valid requests still missed the oracle. [Casewise classifications](score.json) · [Changed cases, typed proposals and source evidence](case-evidence.json)

**Lost exact baseline result · `loom420-130`**. “We needed to know which room we'd get before changing capacity. The session lead confirms the room is assigned and the permitted limit is 55. The earlier 39 to 59 placeholders can be discarded.” The baseline grade was `exact`. The candidate grade was `no proposal`. [Oracle](expected.json) · [Actual interpretations](outcomes.ndjson)

**Remaining valid miss · `loom420-002`**. “Our revised Linen Printing rate is USD 42.07 for a regular one-person ticket. Could you put that in the price setting ready for approval?” The baseline grade was `no proposal`. The candidate grade was `no proposal`. [Oracle](expected.json) · [Actual interpretations](outcomes.ndjson)

## Retrospective and controlled comparisons

The 360 historical inputs were separately replayed against the shipped interpreter and the previously frozen revision 20. 0 inputs lacked a byte-identical archived response. The exact actionable counts were 16, 14 and 36 for revisions 18.1, 20 and 20.1 respectively. Against 18.1, 20.1 lost 0 exact responses and introduced 0 newly wrong proposals. Against 20 those numbers were 0 and 0. [Full retrospective comparison](prior360.json)

The separate 29-request inspection exercised 86 controlled room-API response conditions. Wrong proposal counts were 28, 9 and 0 for revisions 18.1, 20 and 20.1. Every created room retained its original accepted capacity and fare. No model generated those controlled responses. The older 900 development requests, 732 historical requests and other controls were assessed separately. [All controlled request traces](supplemental29/results.json) · [Older regression checks](regression-results.json)

## Collection, scoring and limits

The run completed 840/840 scheduled outcomes from 2026-12-08T04:56:59.394Z to 2026-12-08T05:05:47.700Z. It reserved 420 physical calls to pinned local Qwen2.5-7B-Instruct Q4_K_M, reused 398 byte-identical case/attempt responses, and completed 22 outcomes without a model call. 0 reservations remained unresolved. 1 completed replies contained malformed JSON. The local runtime consumed 214,364 prompt and 9,935 output tokens. Median physical latency was 1,177.3 ms. No hosted inference or payment service participated. [Run ledger](run.json) · [Resource measurements](resources.json) · [Raw prompts and native replies](physical-responses.ndjson)

The public comparator archive was `0a68e949dbfe505b28c292011eb300248d1d5c5f`. Revision 20.1 was frozen at `99cc540bf9db11da6df629241d1f8c2cf08cba78`. An exact valid change requires every operation and literal source to match its independent oracle. A new or revised incorrect operation or citation counts as a new error even when the previous answer was wrong. Approval and execution stay separate from producing a draft. [Frozen identity](identity.json) · [Scoring contract](DESIGN.md) · [Credential-free reproduction](REPRODUCE.md)

The sample uses synthetic English workshop requests and one quantized local model. Authored variants are correlated and earlier examples informed development. These counts do not establish accuracy on real traffic or the hosted model. A correct clarification category does not establish whether the person can complete the task.
