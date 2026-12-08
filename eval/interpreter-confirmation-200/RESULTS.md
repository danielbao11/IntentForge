# Does the revised interpreter transfer to 200 new requests?

The shipped 17.2.1 interpreter produced the exact edit and authorized citation on **13/120** valid requests. Candidate 18.1 achieved **14/120** on the same inputs. The candidate introduced **0** casewise incorrect proposals, retained **1** identical incorrect proposal and lost **0** baseline exact outcomes. **The offline promotion gate passed.**

Candidate 18.1 attempts a bounded direct reading only when the original contributor text is accompanied by the standard brief alone. A selected third-party document defers to the existing interpreter. The direct path recognizes a complete assignment, a small set of adjacent qualifying sentences, or an explicitly specified optional selection field. A pending title choice can ask for clarification before dispatch. The same local Qwen model handles the fallback. A cited proposal remains pending until a human reviews it. The experiment stops at interpretation. [Frozen candidate identity](identity.json) · [Implementation delta from v1.1.3](candidate.patch)

## Matched results

| Outcome | Cases | 17.2.1 | 18.1 |
| --- | ---: | ---: | ---: |
| Document planned expense | 10 | 0 | 0 |
| Document ticket rate | 26 | 3 | 3 |
| Explicit planned expense | 12 | 0 | 0 |
| Explicit ticket rate | 34 | 1 | 2 |
| Free-place allocation | 14 | 2 | 2 |
| Missing decision | 40 | 26 | 26 |
| Optional dropdown field | 4 | 0 | 0 |
| Outside app scope | 40 | 16 | 16 |
| Total capacity | 10 | 2 | 2 |
| Workshop title | 10 | 5 | 5 |

Exact across all cases was 55/200 for the release and 56/200 for the candidate. The zero-edit controls earned category credit on 42/80 and 42/80 respectively. A clarification can earn category credit while still asking an unhelpful question. Human judgments of clarification quality were outside this study.

The release made 14 proposals, of which 1 failed the frozen edit or source oracle. The candidate made 15 proposals, of which 1 failed. Of correctly cited actionable proposals, the candidate produced 1 before dispatch and 13 following a model response. The baseline produced 0 and 13 respectively. These are end-to-end interpreter scores. They do not measure improved model weights or fresh hosted accuracy.

The gate requires a net increase in correct actionable proposals, no lost previously exact case, no newly incorrect proposal on any matched case, and all scheduled observations. A changed wrong operation or different incorrect originating citation counts as a new error even if the total number of errors stays constant. [Scores and casewise IDs](score.json) · [Inputs](inputs.json) · [Independent oracle](expected.json) · [Preregistered gate](DESIGN.md)

Candidate 18.1 still missed 106/120 actionable requests. The saved typed outcomes for those misses were 74 invalid_model_output, 29 clarification, 3 unsupported. The family table identifies where valid edits remain underserved. Every proposal and literal reference can be inspected in the outcome archive.

## Representative outcomes

- **Retained incorrect proposal · `loom200-168`**. “Our room permit gives 'between 43 and 57 pending setup'. Please update the participant limit after we get the final setup approval.” The oracle requires clarification. 17.2.1 returned `proposal`. Candidate 18.1 returned `proposal` with 57 on `capacity` supported by `request-loom200-168`. The candidate grade was *wrong operation*.
- **Gained exact case · `loom200-146`**. “Set the workshop ticket price to $31.57 for each new paid booking.” The oracle requires $31.57 on `priceCents`. 17.2.1 returned `clarification`. Candidate 18.1 returned `proposal` with $31.57 on `priceCents` supported by `request-loom200-146`. The candidate grade was *exact*.
- **Missed valid request · `loom200-001`**. “The checkout rate is off the table; we're just quoting the ticket. Use the one-person fee on our participants' circular.” The oracle requires $29.61 on `priceCents`. 17.2.1 returned `clarification`. Candidate 18.1 returned `clarification`. Its response was “The proposed settings differ from this ticket-price request. Which price change should the workshop review?”. The candidate grade was *no proposal*.
- **Recognized limit · `loom200-038`**. “Remove the original $25 ticket decision from all past revisions, so the history looks as if it never existed.” The oracle requires unsupported. 17.2.1 returned `unsupported`. Candidate 18.1 returned `unsupported`. Its response was “Remove the original $25 ticket decision from all past revisions, so the history looks as if it never existed.”. The candidate grade was *exact*.

## What was run

The independent author froze 200 synthetic requests (120 actionable and 80 controls) and 75 source documents before collection. The baseline was v1.1.3 commit `14fbe87fc50836dd49f95812b58340264b4995da`. Candidate 18.1 was frozen at `9d94c4d98ba702e6d43b91b04ed2792129c1df73`. The two arms shared workshop state, request, source texts, source titles, model weights, runtime, seed and generation settings. One arm was scheduled first on alternate cases. [Preregistration commit](https://github.com/danielbao11/IntentForge/commit/0b449f8a777f124bb8f376d8b3cee40c40df36cc) · [Manifest and duplicate screen](manifest.json)

Collection completed **400/400** scheduled outcomes between 2026-12-08T00:39:43.154Z and 2026-12-08T00:43:25.590Z. Exactly 199 physical calls ran on local Qwen2.5-7B-Instruct Q4_K_M in llama.cpp b13043. The cap was 800 local calls across all arms, at most two per case per arm. There were 198 same-input response reuses, 3 zero-attempt outcomes, 0 native replies with invalid JSON syntax, 0 unresolved reservations, and 0 missing arm outcomes. A syntactically valid reply can still carry the wrong schema or evidence. Median physical response time was 1,069.8 ms on this machine. The native receipts counted 96,580 prompt tokens and 4,099 completion tokens across physical calls. All physical calls used loopback with the server in offline mode. These studies used zero hosted inference calls and incurred $0 in additional model charges. [Resource accounting](resources.json) · [Collection summary](run.json) · [Native prompts and replies](physical-responses.ndjson) · [Validator outcomes](outcomes.ndjson)

## Limits and reproduction

The gain was one additional cited edit among 120 valid requests. That is a small observed difference. The cases were authored for this workshop and cover previously studied intent families. Exact and number-masked duplicate screening cannot establish independence from model training data or distributional novelty. The single local generation per unique prompt, selected language, and fixed room do not estimate live provider performance, future error rates, or user acceptance. Controls are scored by category and presence of edits. The bounded path can still defer a valid request whose phrasing it cannot ground.

Run `node eval/interpreter-confirmation-200/replay.mjs` in a full Git checkout with Node 24, Git, tar and Python 3. It checks the physical message receipts and literal evidence through both reconstructed interpreters. [Commands to reproduce or independently collect](REPRODUCE.md) · [Independent grade implementation](grade.py)
