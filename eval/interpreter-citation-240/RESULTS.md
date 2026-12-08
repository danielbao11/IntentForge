# Recovering a source citation from an otherwise incomplete model edit

Interpreter 18.2 supplied the complete edit and authorized citation on **27/144** valid requests, compared with **27/144** for 18.1. The net change was **+0**. The candidate introduced **0** newly wrong proposals and lost **0** previously exact outcomes. **The preregistered promotion gate failed.**

Candidate 18.2 can complete an omitted citation when the native reply contains one bounded ticket-price edit, the contributor has stated exactly that USD amount, and the validator can establish its intended use and original passage. The existing model, prompt and approval boundary are shared across arms. A recovered edit remains a pending proposal for human review. [Incremental validator patch](candidate.patch)

The comparison used 144 synthetic actionable requests and 96 zero-edit controls. The candidate needed at least five additional exact actionable results, no lost exact case, and no new wrong proposal on any case. A wrong proposal with a changed operation or citation counts as a new error. Every planned observation had to complete. These criteria were frozen before seeing outcomes. [Design and scoring rules](DESIGN.md) · [Frozen source and model identity](identity.json) · [Full casewise results](score.json)

## Results by request family

| Family | Cases | 18.1 exact | 18.2 exact |
| --- | ---: | ---: | ---: |
| Allocation | 18 | 0 | 0 |
| Capacity | 12 | 5 | 5 |
| Clarify | 48 | 34 | 34 |
| Direct-expense | 18 | 2 | 2 |
| Direct-price | 42 | 4 | 4 |
| Document-expense | 12 | 0 | 0 |
| Document-price | 24 | 7 | 7 |
| Field | 9 | 3 | 3 |
| Title | 9 | 6 | 6 |
| Unsupported | 48 | 20 | 20 |

The control category and zero-edit requirement matched on 54/96 for the baseline and 54/96 for the candidate. The full exact counts were 81/240 and 81/240. On the baseline, 1/28 proposals failed the operation or source oracle. On the candidate that figure was 1/28. Both versions made the same incorrect proposal on one case. Control-category scoring does not measure the quality of a clarifying question.

Of exact actionable proposals, 18.1 produced 11 before inference and 16 after receiving a model response. For 18.2 these counts were 11 and 16. A model-assisted proposal can be derived by deterministic validation of a recorded model reply. These are interpreter results, independent of human approval.

The 0 newly exact cases span 0 of the 80 authoring frames. Lost baseline matches span 0 frames, and newly wrong proposals span 0. Each frame has three variants. These related cases should not be treated as 240 independent samples of user intent. [Paired changes by frame](frame-results.json) · [Frame memberships](groups.json)

## Why pricing requests still failed

Each interpreter recovered 11 of the 66 valid pricing requests. In 32 of the 55 misses the final native reply nominated the correct price and amount as its sole edit but omitted the citation slot. Six of those requests depended on a selected document, which the proposed repair deliberately leaves to ordinary interpretation. The other 26 were direct requests. For example, “Raise the paid seat quote to 47.10 USD. Earlier tickets keep their original quotes.” supplied both the future rate and the historical constraint. Neither interpreter produced a correctly cited proposal. On eight other misses the matching edit already included a third slot. The compact edit contained no recognized matching price on the remaining 15. These are descriptive counts from the archived replies. They do not license inserting a source based on the amount alone. [Per-case pricing diagnosis](pricing-misses.json) · [Recalculate from native responses](pricing-misses.py)

Replaying the frozen verifier explains why those 32 amounts did not become cited proposals. On 13 the first failed check was the wording for a standing rate on future tickets. On six it was the explicit ticket or admission wording. Another six relied on a selected document, four did not yield exactly one recognized USD amount, and three had an amount or supporting clause outside the accepted grammar. For a valid request, missing a wording check establishes a limitation of the verifier. Further checks could also have rejected the same case. [First failed check on each request](abstention-trace.json) · [Reproduce the trace](trace-abstention.mjs)

The proposed repair had recovered ten additional valid requests on the two disclosed development sets. That gain appeared in zero of the 80 fresh wording frames. Replaying 660 older requests and a separate 72-case archive preserved their earlier scores. The native replies and the development results remain available alongside the failed confirmation. [Development and regression results](regressions/results.json) · [Offline regression replay](regressions/check.py)

## Inspect a matched case

- **Inherited incorrect proposal · `shuttle240-176`**. “We'd like a workshop capacity somewhere between 43 and 50 for bronze casting. The seating plan hasn't been selected.” The oracle requires clarification. 18.1 returned `proposal` with capacity = 43 citing `request-shuttle240-176`. 18.2 returned `proposal` with capacity = 43 citing `request-shuttle240-176`.
- **Remaining actionable miss · `shuttle240-002`**. “New paid tickets should be USD 40.66 each at the hide stitching workshop. Could you get that proposal ready for my review?” The oracle requires priceCents = 4066 cents ($40.66). 18.1 returned `invalid_model_output`. 18.2 returned `invalid_model_output`.

117/144 valid requests still missed. Observed response categories on those cases were 75 `invalid_model_output`, 41 `clarification`, 1 `unsupported`. [Typed outcomes](outcomes.ndjson) · [Native replies and original prompts](physical-responses.ndjson)

## Execution and limits

The collector completed 480/480 arm outcomes between 2026-12-08T00:59:22.032Z and 2026-12-08T01:03:56.391Z. It reserved 224 physical calls, of which 0 remained unresolved. It reused 224 responses across matching inputs, and 32 outcomes needed zero attempts. Native replies with unparseable JSON syntax numbered 0. Median local physical response latency was 1,151.9 ms. Physical usage was 113,065 prompt tokens and 5,069 completion tokens. Responses reused across arms are counted once. No hosted inference or paid service was used. [Run summary](run.json) · [Token and latency accounting](resources.json)

The baseline is the 18.1 interpreter from `0f875bbb6fe11d8189fc02d7d8dad0e31529e8f8`. The candidate is `0ab5c8f0c361418068c444895b20d724e1dff5bf`. Both arms see the same workshop state and source passages. Distinct model inputs use distinct local calls. A reply is shared only when every serialized input byte and generation setting matches on the same case and physical-attempt index. The server ran Qwen2.5-7B-Instruct Q4_K_M in llama.cpp b13043 on macOS arm64 in offline mode. Every provider attempt is reserved in SQLite before dispatch, at most two per case per arm. [Preregistration in Git history](https://github.com/danielbao11/IntentForge/commit/3ffb5f3365925e238b42e3864264fc8373dbca93) · [Case manifest](manifest.json) · [Pre-measurement harness correction](HARNESS-ERRATUM.md) · [Final preregistered code](https://github.com/danielbao11/IntentForge/commit/b131f0e10aa2c49e8362e551e06e6c7c2177c77f)

These synthetic requests reuse documented construction families. They are fresh measured samples from that design. They do not estimate accuracy on natural traffic, the hosted provider, or unrelated domains. The main comparison does not assess demand, inference quality over repeated stochastic samples, or whether an organizer would choose to approve the output. [Reproduction steps](REPRODUCE.md)
