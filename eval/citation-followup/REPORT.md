# A correct price quote can still support the wrong change

Two experimental interpreters made more correct individual-ticket proposals. Both also introduced wrong proposals. Under the rule set before collection, **neither qualified for promotion**. These experiments evaluated a local Qwen model against the released 17.2 interpreter. They preserve the existing hosted measurements and do not measure Cloudflare model accuracy.

| Result | 17.2 on first set | Candidate 17.3 | 17.2 on second set | Candidate 17.4 |
| --- | ---: | ---: | ---: | ---: |
| All cases with the required outcome | 6/40 | 21/40 | 6/32 | 11/32 |
| Actionable cases with exact operation and source | 0/26 | 11/26 | 2/20 | 7/20 |
| Direct ticket prices with exact rate and citation | 0/12 | 5/12 | 0/10 | 4/10 |
| Document prices with exact rate and citation | 0/4 | 4/4 | 1/6 | 2/6 |
| Unsupported requests correctly declined | 2/6 | 4/6 | 2/8 | 2/8 |
| Clarification category on ambiguous requests | 4/8 | 6/8 | 2/4 | 2/4 |
| Clarifications judged to ask for the missing decision | 3/8 | 4/8 | 2/4 | 2/4 |
| Wrong proposals / all proposals | 0/0 | 2/13 | 0/2 | 1/8 |

`0/0` records that the baseline proposed no changes on the first set. A precision estimate is undefined for that cell. In that set, 17.3 produced two correctly cited workshop expenses out of six and no fully correct allocation or capacity edits out of four. The separate inputs make a direct 17.3-to-17.4 success-rate comparison inappropriate. [First set and scores](v17.3/score.json) · [Second set and scores](v17.4/score.json)

## What each experiment tested

**17.3** let the model select a numbered passage in place of transcribing the amount in an operation. A deterministic validator then derived the value from the passage. Both versions saw the same request, workshop, original $25 ticket decision, selected documents and case order. On `rc40-004` the candidate correctly proposed $26.38 from the contributor’s request despite a superseded price in a linked document. On `rc40-032` it quoted a request to debit a card and proposed changing the future ticket price to $31.22. The user had requested payment collection. On `rc40-003` it found the requested 11 free places but also emitted a redundant capacity-setting operation at the already accepted value of 40. The second error had lower practical impact, but failed the preregistered single-edit contract. Sixteen cases improved, one regressed, five passed both versions and 18 passed neither. [Frozen protocol](v17.3/DESIGN.md) · [Original cases](v17.3/inputs.json) · [Validation outcomes](v17.3/outcomes.ndjson)

**17.4** used the shorter response only when existing logic had found a prospective individual ticket amount and its source. The other requests retained the original transport. After the first study was exposed, 32 different synthetic requests and their labels were frozen before opening the new candidate. On `confirm32-012` it correctly cited a single learner’s $29.07 ticket. On `confirm32-014` it turned a $95.03 pass for two people into a proposed individual price. The cited sentence really did contain $95.03. The failure was the unit of admission. Five cases improved, six passed both versions and 21 passed neither. One of those 21 changed from a non-proposal into the wrong price proposal. No candidate had authority to approve or apply anything. [Frozen confirmation protocol](v17.4/DESIGN.md) · [Original cases](v17.4/inputs.json) · [Validation outcomes](v17.4/outcomes.ndjson)

## How the comparison was run

The released baseline was commit `c82385f86478992b316685dcf67747a045c7653c`. Each experimental source patch and both candidate file hashes are archived. The case author knew the prior failure families and proposed design direction. They prepared the cases separately from the implementation, without seeing the new prompt or its responses. A normalized full-text comparison found no exact matches for the new requests or source passages in 138 public evaluation files. The second duplicate check also included the first holdout. All cases are synthetic. Neither intent-family novelty nor provider training-data independence was established. [Baseline](https://github.com/danielbao11/IntentForge/tree/c82385f86478992b316685dcf67747a045c7653c) · [First manifest](v17.3/manifest.json) · [Second manifest](v17.4/manifest.json)

The model was Qwen2.5-7B-Instruct in Q4_K_M quantization under llama.cpp b13043 on macOS arm64. Collection used a serial loopback server with a 4,096-token context, temperature zero, seed 2026120703, a JSON-object response and a 512-output-token limit. Within each case the first arm alternated. Distinct prompts received separate physical calls. A second arm could reuse a response only if the complete serialized prompt and model settings matched for the same case and attempt index. The collector reserved each physical attempt in SQLite before dispatch. One arm could make at most two attempts on a case. [First runtime and candidate hashes](v17.3/identity.json) · [Second runtime and candidate hashes](v17.4/identity.json)

The first comparison completed 80/80 arm outcomes with 78 physical calls against a 96-call ceiling. Two outcomes completed before inference. Median local request time was 1,039.5 ms. The second completed 64/64 outcomes with 40 physical calls against an 80-call ceiling and 24 identical-input response reuses. Median time was 1,079.3 ms. There were no unresolved reservations. The two exclusively local studies made zero hosted calls and incurred no additional model charges. These timings describe this machine and run. [First native responses](v17.3/physical-responses.ndjson) · [Second native responses](v17.4/physical-responses.ndjson)

For actionable edits, a success needed exactly the requested operation, the correct integer value or title, and a literal quotation covering that value from the specified source. Extra operations counted against exactness. For the remaining requests, the main score required the correct clarification or unsupported category with zero operations. A separate AI-assisted assessment evaluated the text of the clarifying questions with the response arms masked. For example, one reply literally asked “specific question” when the missing piece was the number of free places. It earned category credit alone. The qualitative labels have no independent human adjudication. [First adjudication and rationales](v17.3/clarification-review.json) · [Second adjudication and rationales](v17.4/clarification-review.json)

The promotion rule required more complete successes, more correctly cited directly stated prices, and no increase in wrong proposals. The last condition failed in both experiments. A well-grounded amount still needs a separate decision about who pays it and what operation the user authorized. Any subsequent deterministic guard regression on these disclosed requests is a known-case check. Fresh hosted transfer, human usefulness and generalization beyond these selected workshop cases remain open.

## Reproduce without credentials

From a Git checkout containing the tagged baseline, run the following with Node 24, Python 3, Git and tar. It rebuilds the two experimental interpreters in a temporary directory, replays all 144 outcomes against the archived native replies, verifies input and source hashes, checks that each physical receipt was used once at origin, and independently regrades both sets. It makes no model or network calls.

```sh
node eval/citation-followup/replay.mjs
```

A shallow checkout may need the baseline first. Run `git fetch --depth=1 origin tag v1.1.2` once to retrieve the historical source. For an independent score from the stored typed outcomes alone, run `python3 eval/citation-followup/grade.py`. Raw responses and typed outcomes are different evidence. The first command also verifies their relationship.
