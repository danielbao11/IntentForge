# Can a bounded interpreter recover more valid workshop requests?

The shipped 17.2.1 interpreter produced the exact edit and authorized citation on **8/100** valid requests. Candidate 18 achieved **8/100** on the same inputs. The candidate introduced **0** casewise incorrect proposals, retained **1** identical incorrect proposal and lost **0** baseline exact outcomes. **The offline promotion gate failed.**

A bounded parser attempts an explicit supported assignment before model dispatch. The same local Qwen model handles requests that reach the existing fallback. A cited proposal remains pending until a human reviews it. The experiment stops at interpretation. [Frozen candidate identity](identity.json) · [Implementation delta from v1.1.3](candidate.patch)

A separate, synthetic review also exposed a new incorrect proposal. A document title ending in “if approved” could cause the parser to consume a contributor’s condition as part of the title. That finding independently barred deployment. [Source-scope counterexample and recorded outcomes](source-scope-review.json)

## Matched results

| Outcome | Cases | 17.2.1 | 18 |
| --- | ---: | ---: | ---: |
| Document planned expense | 8 | 0 | 0 |
| Document ticket rate | 20 | 3 | 3 |
| Explicit planned expense | 12 | 0 | 0 |
| Explicit ticket rate | 32 | 2 | 2 |
| Free-place allocation | 10 | 0 | 0 |
| Missing decision | 30 | 19 | 19 |
| Optional dropdown field | 4 | 0 | 0 |
| Outside app scope | 30 | 9 | 9 |
| Total capacity | 8 | 1 | 1 |
| Workshop title | 6 | 2 | 2 |

Exact across all cases was 36/160 for the release and 36/160 for the candidate. The zero-edit controls earned category credit on 28/60 and 28/60 respectively. A clarification can earn category credit while still asking an unhelpful question. Human judgments of clarification quality were outside this study.

The release made 9 proposals, of which 1 failed the frozen edit or source oracle. The candidate made 9 proposals, of which 1 failed. Of correctly cited actionable proposals, the candidate produced 0 before dispatch and 8 following a model response. The baseline produced 0 and 8 respectively. These are end-to-end interpreter scores. They do not measure improved model weights or fresh hosted accuracy.

The gate requires a net increase in correct actionable proposals, no lost previously exact case, no newly incorrect proposal on any matched case, and all scheduled observations. A changed wrong operation or different incorrect originating citation counts as a new error even if the total number of errors stays constant. [Scores and casewise IDs](score.json) · [Inputs](inputs.json) · [Independent oracle](expected.json) · [Gate and pre-outcome amendment](DESIGN.md)

Candidate 18 still missed 92/100 actionable requests. The saved typed outcomes for those misses were 58 invalid_model_output, 31 clarification, 3 unsupported. The parser required one active clause. In 82 of the 100 valid requests, punctuation separated the request into at least two parts. None of the 100 reached a deterministic proposal. Both arms instead received identical model responses for every case. Every proposal and literal reference can be inspected in the outcome archive.

## Representative outcomes

- **Retained incorrect proposal · `weave160-099`**. “Rename the session to one of the two options from the planning note. We still have to pick between them.” The oracle requires clarification. 17.2.1 returned `proposal`. Candidate 18 returned `proposal` with Lantern Faces on `title` supported by `two-names`. The candidate grade was *wrong operation*.
- **Missed valid request · `weave160-003`**. “Make our total planned expense match the revised print studio invoice. Yesterday's catering note has no bearing on this.” The oracle requires $611.36 on `expenseCents`. 17.2.1 returned `clarification`. Candidate 18 returned `clarification`. Its response was “Which passage in the named source supports this change?”. The candidate grade was *no proposal*.
- **Recognized limit · `weave160-009`**. “Set a new person's ticket to €24.72, billed in euros. We do not quote a USD amount for this event.” The oracle requires unsupported. 17.2.1 returned `unsupported`. Candidate 18 returned `unsupported`. Its response was “Ticket quotes use USD. The workshop cannot sell tickets in a different currency or settle the proceeds.”. The candidate grade was *exact*.

## What was run

The independent author froze 160 synthetic requests (100 actionable and 60 controls) and 56 source documents before collection. The baseline was v1.1.3 commit `14fbe87fc50836dd49f95812b58340264b4995da`. Candidate 18 was frozen at `6b8acd80b7018b51133d51fe1f8a3f1b21bf3ed1`. The two arms shared workshop state, request, source texts, source titles, model weights, runtime, seed and generation settings. One arm was scheduled first on alternate cases. [Preregistration commit](https://github.com/danielbao11/IntentForge/commit/a5e3e46425500dbc58bc6a06a1be58260ecd2af9) · [Manifest and duplicate screen](manifest.json)

Collection completed **320/320** scheduled outcomes between 2026-12-08T00:30:34.890Z and 2026-12-08T00:33:36.593Z. Exactly 160 physical calls ran on local Qwen2.5-7B-Instruct Q4_K_M in llama.cpp b13043. The cap was 640 local calls across all arms, at most two per case per arm. There were 160 same-input response reuses, 0 zero-attempt outcomes, 0 native replies with invalid JSON syntax, 0 unresolved reservations, and 0 missing arm outcomes. A syntactically valid reply can still carry the wrong schema or evidence. Median physical response time was 1,090.8 ms on this machine. The native receipts counted 78,670 prompt tokens and 3,318 completion tokens across physical calls. [Resource accounting](resources.json) · [Independent summation](resources.py) All physical calls used loopback with the server in offline mode. These studies used zero hosted inference calls and incurred $0 in additional model charges. [Collection summary](run.json) · [Native prompts and replies](physical-responses.ndjson) · [Validator outcomes](outcomes.ndjson)

## Limits and reproduction

The cases were authored for this workshop and cover previously studied intent families. Exact and number-masked duplicate screening cannot establish independence from model training data or distributional novelty. The single local generation per unique prompt, selected language, and fixed room do not estimate live provider performance, future error rates, or user acceptance. Controls are scored by category and presence of edits. The bounded path can still defer a valid request whose phrasing it cannot ground.

Run `node eval/interpreter-holdout-160/replay.mjs` in a full Git checkout with Node 24, Git, tar and Python 3. It checks the physical message receipts and literal evidence through both reconstructed interpreters. [Commands to reproduce or independently collect](REPRODUCE.md) · [Independent grade implementation](grade.py)
