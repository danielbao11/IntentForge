# Did the interpreter repair transfer to new requests?

**December 6, 2026.** The released interpreter matched **9 of 12 previously unseen requests**. Its immediate predecessor matched **7/12** and the original research interpreter matched **6/12** on the same requests. The two gains over the predecessor were a spelled-out seat allocation and an expense copied from an invoice. Both gains also reproduced when each decoder received the exact same recorded model response. [Frozen plan](DESIGN.md) · [Per-case scores](results/scores.json) · [Matched-response results](results/matched-responses.json)

| Interpreter | Exact task | Valid output | Required source | Clarifications | Unsupported actions | Median model call |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original study, v2 | 6/12 | 6/12 | 3/6 | 2/3 | 1/3 | 2.40 s |
| First repair, v9 | 7/12 | 9/12 | 2/6 | 3/3 | 2/3 | 0.93 s |
| Released repair, v10 | **9/12** | **10/12** | **4/6** | **3/3** | **2/3** | 0.83 s |

V10 and v9 both succeeded on seven requests and both missed three. V10 alone succeeded on two. Against v2, v10 gained four cases and lost one. V2 alone produced the correct Table setup dropdown. No revision returned an incorrect validated proposal on this particular set. Four out of six means the recorded citation matched the expected source and contained all required terms. [Inputs](inputs.json) · [Expected operations and evidence](expected.json)

## From the original failures to the release

The original **15/56** combined 28 requests under two context conditions. Of the 41 misses, 25 responses failed validation and another 16 passed validation but missed the requested outcome. A correctly cited request for eleven seats became a proposal for 19. A request to collect payments became a dropdown. Some requests also lacked the brief needed to answer them in the request-only condition. [Failure breakdown](../experiment/INTERPRETER-DIAGNOSIS.md) · [Original study](../experiment/LANGUAGE-RESULTS-2026-12-06.md)

The first repair moved proposal construction and citation binding into the server. The model identified the requested change and the source passage supporting it. On the first 16 fresh requests, this revision (v9) scored 10/16, the preceding production version (v8) scored 0/16 and v2 scored 9/16. The raw replies exposed a failure hidden by the original summary. V8 repeatedly placed a pseudo-serialized proposal inside a single JSON field. The application correctly rejected it even when the value inside was plausible. V9 also rejected some correct values when the model expressed a number in digits or cited both a request and the evidence document. [First comparison and all six failures](../fresh/REPORT.md)

The second repair kept the same model messages as v9. It allowed the server to resolve an unambiguous spelled-out count to the number in the request, isolate a supporting passage from redundant references, recognize a bounded dropdown encoding, and distinguish some prospective pricing changes from requests to rewrite existing quotes. Every proposal still went through the application's public validator. Replaying the first comparison's 16 v9 responses through the repaired decoder recovered all six disclosed misses. Those cases informed the repair. The 12 cases in the table above were reserved for the independent test. [Decoder source at collection](https://github.com/danielbao11/IntentForge/blob/9e3de58/server/passage-interpretation.ts)

## Why two gains are attributable to decoding

The model returned a numeric value for “seventeen places” and a price for the studio invoice. V9 could not ground those returns. V10 bound the count to the contributor's wording and the $419.90 expense to its invoice passage. All 12 paired cases had identical model-input bytes. The provider returned identical first-response text on nine pairs. The offline check fed each of the 24 primary responses into both decoders. On each group of 12 replies, both decoded seven correctly, only v10 decoded two correctly, and both missed three. No response required an unobserved repair. This isolates the contribution of the decoder on these observed replies. It adds zero live trials. [Predeclared check](DECODER-CHECK.md) · [Raw model responses and source hashes](results/receipts.ndjson)

## Where the release still fails

| New request | What the user would experience |
| --- | --- |
| Add an optional Table setup dropdown | The model nested a passage ID inside the dropdown value. Validation rejected the edit despite the options appearing in the request. |
| Set the ticket price for new sign-ups to $34.80 | The model read the correct amount. The price guard still asked the contributor to specify it again. |
| Relabel the existing required Name field | The operation is outside the supported schema. The model returned a malformed edit, so the contributor would get a rejection instead of the appropriate explanation. |

These 12 synthetic English requests test a bounded workshop, with one call per case and revision. The sample cannot establish a production-wide accuracy rate. Category scoring checks that a clarification was asked, without grading whether its wording would help a contributor. Provider-internal model version, latency on user traffic and performance in other domains are unknown. The two case sets have different requests and case mixes, so their scores should be compared within each table.

## Reproduce and inspect

The second case set and criteria were committed at `478ba00`. Interpreter, scorer, schedule and matched-response method were locked at `9e3de58` before inference. V9 and v10 alternated first position across pairs. The v2 historical arm followed. All three received the same workshop context, fixed Cloudflare Llama 3.3 70B binding, temperature 0, 512-token output ceiling and JSON-object mode. There were 36 booked attempts, 36 provider responses, zero repairs, and zero unobserved slots. Input/output tokens were 5,542/245 for v9, 5,542/229 for v10 and 4,703/801 for v2. Normal tests and offline reproduction require no AI credentials. [Scoring code](score.mjs) · [Run settings, quota checkpoints and hashes](results/run.json)

```sh
npm run experiment
node eval/transfer/score.mjs eval/transfer/results/receipts.ndjson
node eval/transfer/decoder-check.mjs eval/transfer/results/receipts.ndjson
```

Both follow-ups ran on the existing Workers Free account at zero additional cost. The private study ledger reserved each physical call, retained previous usage and left headroom under the free allocation. The public room service kept its ordinary limits. The released Worker was verified against existing registration data. [Collection guide](COLLECTION.md) · [Release verification](../../docs/RELEASE.md)
