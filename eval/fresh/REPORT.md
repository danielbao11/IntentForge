# Source-grounded interpretation on 16 fresh workshop requests

**December 6, 2026.** The repaired interpreter matched 10/16 tasks, its immediate production predecessor matched 0/16, and the original research version matched 9/16. The gain over production was mainly a recovery from an output-format failure. The comparison with the original version was mixed. [Frozen design](DESIGN.md) · [Per-case scores](results/scores.json)

| Same 16 requests | Exact task | Valid response | Required citation | Clarified ambiguity | Recognized unsupported action | Incorrect proposals | Median call |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous production, v8 | 0/16 | 0/16 | 0/8 | 0/4 | 0/4 | 0 | 3.03 s |
| Passage-based repair, v9 | 10/16 | 12/16 | 4/8 | 3/4 | 3/4 | 0 | 1.06 s |
| Original study version, v2 | 9/16 | 11/16 | 5/8 | 2/4 | 2/4 | 2 | 2.18 s |

V9 gained ten pairs and lost none against v8. Against v2 it gained four, lost three, and tied on nine. V2 produced incorrect proposals twice. V9 produced none in these 16 trials. Repairing structure improved usability while leaving errors in meaning, grounding and handling ambiguous requests.

## What changed

Earlier versions asked the model to assemble a complete proposal with the exact application schema, an explanation, and citations. V8 also offered a short choice of prevalidated edits for certain numeric requests. V9 retained that path. For other eligible new requests it asked the model to identify a typed edit and the passage containing its value, ask a question, or explain why the requested action was unavailable. The server built the proposal and citations, checked the copied value, and passed the result through the normal validator. Interpreting a request could only produce a draft. [Implementation at collection](https://github.com/danielbao11/IntentForge/blob/dc8dbb2/server/passage-interpretation.ts) · [Diagnosis of the original 41 misses](../experiment/INTERPRETER-DIAGNOSIS.md)

## What the raw responses explain

V8's zero was a real result on this run. Many replies embedded a pseudo-serialized proposal in a single `kind` string. Some carried trailing text. Several named the right value, including a $482.60 expense, but the application could not validate them. A clean checkout of the previous release reproduced all 16 v8 dispatches and decoded outcomes. Its all-invalid result here should not be extrapolated to every request or provider run. [Raw synthetic replies](results/receipts.ndjson)

V9 correctly distinguished a $410 invoice mentioned in passing from the requested title “Ink and Linen.” It also produced the optional Materials kit dropdown with the three choices in source order. Six cases still missed.

| Case | Observed v9 behavior |
| --- | --- |
| p01 · Fourteen free places | The model returned `14`. The source said “fourteen,” so literal grounding produced a clarification. |
| p04 · Raise the limit “a little” | The model guessed 50. Its invalid passage references blocked the proposal, and the user received no useful clarification. |
| p05 · Copy the supplier estimate | The model returned $482.60 and cited nonadjacent passages. The decoder rejected the edit. |
| p06 · Add Session block | The right label and options were inside an invalid extra nesting level. |
| p10 · Reprice existing registrations | The model tried to change the ticket price. Its references failed validation. It should have explained that existing quotes are immutable. |
| p11 · Change only future prices | The model copied $31.45 correctly. A money check interpreted the preservation clause as ambiguity and asked for the price again. |

The metric also gives partial behavior more credit than a user might. On p12 the model correctly asked a question about a projected deficit, but its question introduced an unrelated dropdown. Category credit does not establish that a clarification is helpful. All 16 cases are synthetic, with one response per revision. The experiment compares complete interpreters, and cannot isolate the effect of wording from deterministic decoding. The earlier 15/56 came from different cases and two different context conditions. [Cases and sources](inputs.json) · [Expected outcomes](expected.json) · [Original study](../experiment/LANGUAGE-RESULTS-2026-12-06.md)

## Reproduction

The inputs, expected outcomes, order and metrics were committed at `0993147`. Before tuning or inference, `26b1d66` corrected a transport detail shared by all arms so the request source used the same identifier format as a real room. Input text and expectations were byte-identical. Candidate source was locked at `dc8dbb2` before collection. The two primary arms alternated first position across 16 pairs. V2 ran afterward as a secondary comparison. Identical workshop state was available to all arms. The collector used the same Workers AI Llama 3.3 70B model at temperature 0, JSON-object mode and at most 512 generated tokens. The provider's internal build was unavailable.

All 48 slots ran on Workers Free, with 48 physical reservations, 48 provider responses and zero repairs. The primary comparison recorded 7,268/2,039 input/output tokens for v8 and 7,338/346 for v9. V2 recorded 6,244/1,544. Every call included usage. Requests entered through the production interpreter module with a private evaluation ledger. They did not write proposals to public rooms. The source package, ordered payload hashes and raw replies allow exact offline replay. [Collection metadata](results/run.json) · [Quota controls](COLLECTION.md)

```sh
npm run experiment
node eval/fresh/score.mjs eval/fresh/results/receipts.ndjson
node eval/fresh/replay.mjs eval/fresh/results/receipts.ndjson
```
