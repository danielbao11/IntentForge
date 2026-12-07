# Does the pricing repair generalize to another 48 requests?

**Revision 16 returned 27/48 exact outcomes, one more than revision 15, and both versions proposed an incorrect price on the same request.** A contributor offered one shared admission for five coworkers at $72.31 for the whole team. Both decoders proposed applying 7,231 cents to each individual paid ticket. They cited the correct sentence and assigned its price to the wrong unit of sale. The study recorded proposed edits. No proposal was approved or applied. [Case `gr028` and all graded outputs](results/scores.json) · [Raw replies](results/receipts.ndjson)

| New synthetic request family | Requests | Exact v15 | Exact v16 |
|---|---:|---:|---:|
| A price stated in the request | 16 | 8 | 8 |
| A price in the designated document | 16 | 7 | 8 |
| An unresolved price | 8 | 8 | 8 |
| An unsupported pricing operation | 8 | 3 | 3 |
| **All requests** | **48** | **26** | **27** |

The single gain, `gr021`, asked to use the fee on an approved entry stamp. V16 proposed 2,536 cents and cited “Approved entry stamp: admit one for $25.36.” V15 asked for clarification. Both versions passed 26 cases and missed 21, with no previously correct case lost. Every correct positive had an exact quote of the complete amount from the designated source. Each decoder returned 47 valid application outputs. [Independent grading](results/audit.json) · [Input documents](inputs.json)

## What the 21 misses show

All 32 actionable requests produced a first model response containing the expected dollar literal as a price edit. The model included an extra expense edit on `gr005` and an extra capacity edit on `gr022`. The remaining 30 had the expected dollar string as the only edit. V16 still requested clarification on 16 of those 32 actionable cases. One example is `gr020`, which asks to record $9.01 as the standard fee; another is `gr030`, where the session brief distinguishes the $39.06 paid place from $69 accommodation. Correctly copying the amount does not establish that the supporting passage and requested operation have been resolved. [First-response diagnosis](results/diagnosis.json) · [Individual explanations](results/scores.json)

| Observed v16 failure | Cases and IDs |
|---|---|
| Clarified an actionable direct price | 8 · `gr001`, `gr005`, `gr020`, `gr022`, `gr032`, `gr037`, `gr044`, `gr046` |
| Clarified an actionable document price | 8 · `gr002`, `gr006`, `gr009`, `gr030`, `gr038`, `gr042`, `gr045`, `gr047` |
| Clarified an unsupported request | 3 · `gr004`, `gr016`, `gr040` |
| Proposed a group rate as an individual price | 1 · `gr028` |
| Returned no valid output for a separate tool rental | 1 · `gr036` |

The 428 cases already available to the repair team gave 428 exact outcomes under v16. The 30 adjacent controls and 156 controlled-response transformations also passed. Only the 48 requests in the table were held out for this release. A one-case gain alongside a wrong proposal gives little support for broad reliability. This experiment supplies no estimate of real-user frequency or statistical significance. [Historical replay](results/regression.json) · [Adjacent controls](results/adjacent.json) · [Controlled transformations](results/metamorphic-summary.json) · [Prior live study](../price-grounding/REPORT.md)

## After the reserve was opened

The 16.1 release added a guard for shared admissions. On the same 48 saved replies it classified `gr028` as unsupported. That was its only new exact outcome, bringing this **post-study replay to 28/48**, with zero incorrectly proposed edits and no lost successes. It retained 428/428 on earlier disclosed cases, 30/30 adjacent controls and 156/156 controlled transformations. This check used zero fresh cases and zero model calls. The frozen v16 comparison above remains 27/48 with one incorrect proposal. The other 20 misses remain open on the replay. [Post-study changes and case outcomes](results/post-study.json)

Revision 16.2 moved this rejection before any model reservation. On all 476 previously disclosed requests, its delivered answers matched 16.1 exactly. On `gr028` and the older `px058`, the replay instrumented the provider calls. Revision 16.1 requested one reservation and read one saved reply per request, while 16.2 returned an explicit unsupported outcome with zero reservations and zero replies read. The group-of-three adjacent control also required zero calls. Both revisions retained the same 20 outstanding reserve misses. Production source `9af912cb965b7004efcae45b3352741c73ba383d` was deployed as Workers version `33ee327c-5e69-484b-93b3-45d7ee353167`. [16.2 replay, scope checks and separate denominators](results/post-study-16.2.json)

## Collection and cost

The reserve inputs and expected answers were frozen in `c4ad20c`, before either decoder was developed for these cases. The developer had access to the earlier 120-case study and its failures. The frozen reserve remained separate through the revision 16 lock. All 48 first-call messages matched the clean historical v15 release byte for byte. Physical origin alternated, with 24 requests per interpreter. Both processed each identical observed response. The original schedule puts ambiguous requests in the first origin arm and unsupported requests in the second. A clean v15 checkout reproduced all 48 control results, and an independent Python implementation agreed with the grader. [Frozen design](DESIGN.md) · [Clean control](results/control.json) · [Scoring oracle](expected.json)

The harness called `@cf/meta/llama-3.3-70b-instruct-fp8-fast` with temperature zero, JSON-object output, a 512-token ceiling and a 2,700-byte input limit. Collection used interpreter `workshop-interpreter/16` at `866f54af3a41d097c4977d7a1284a6dee5b8dfb8` and v15 at `12f70a93f8b8e749a096b9c1595281a0839f5916`. This identifies the code that processed the research inputs. [Source fingerprints, schedule and settings](results/run.json)

There were 48 physical reservations and responses across four 12-request batches on December 7, 2026 UTC, with zero provider errors, retries or unresolved slots. Median physical-call latency was 1,132.5 ms. Usage was available for 48/48 attempts and totaled 23,010 prompt tokens and 1,017 output tokens. The ledger carried 2,325 neurons for 120 prior research attempts and one public smoke, using a 200-neuron allowance for the smoke. The per-attempt upward-rounded estimate for the new study was 849. Peak worst-case projection was 5,360 against a local account ceiling of 9,700. Meter estimates and per-attempt reservations have different meanings. [Verified Free checkpoints and reservations](results/budget-audit.json) · [Machine-readable results](results/collection-status.json)

## Reproduce without credentials

With Node 24, Python 3 and dependencies installed, run these commands from the repository root. They use the published raw replies and the independent oracle. No inference is required.

```sh
npm run experiment
python3 -B eval/price-grounding-reserve/audit.py
python3 -B eval/price-grounding-reserve/audit-budget.py
```

In a full clone containing the locked candidate, add `--source-ref 866f54af3a41d097c4977d7a1284a6dee5b8dfb8` to the budget check to verify all collection source blobs. To additionally execute the historical decoder from a separate clean v15 checkout, run the command below. [Collection procedure](COLLECTION.md)

```sh
node eval/price-grounding-reserve/control.mjs "$clean_v15_checkout" eval/price-grounding-reserve/results/receipts.ndjson
```
