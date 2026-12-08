# Where the interpreter still loses intent

This post hoc inspection uses the saved responses from the 480-case experiment. Revision 21 recovered five valid price requests and lost two settled capacity requests. Its net gain of three fell short of the preregistered five. Both independent scorers rejected promotion. [Primary results](RESULTS.md) · [Independent casewise results](independent-480.json)

## The correct number can arrive without its evidence

Of 124 valid price requests, the released interpreter completed 8 and the candidate completed 13 with the exact price and an authorized citation. The new five used the deterministic interpretation path. On 47 of the candidate's 111 remaining price misses, the last native reply contained a single compact edit with the correct field and amount and no citation slot. Another 20 missed cases had the correct amount plus additional tuple slots. Those slots alone establish neither a usable citation nor authority to set a workshop-wide price. [Per-request price evidence](price-diagnosis.json)

For `bench480-009`, the request explicitly gives USD 47.61 as the default for one paid ticket. The model returned `{"edits":[["priceCents",4761]]}`. The candidate produced `invalid_model_output`. In `bench480-130`, the request restricts USD 37.96 to Drew’s booking and explicitly preserves the standard rate. Here the model did return a citation. Both interpreters produced the same incorrect workshop-wide price draft. A citation can support an amount while leaving the scope of the proposed operation unsupported. These are pending drafts in the review workflow. [Inputs](inputs.json) · [Native responses](physical-responses.ndjson) · [Interpreter outcomes](outcomes.ndjson)

## Two nearly identical capacity requests expose opposite errors

`bench480-137` first mentions a 25–37 range and then a final permit for 32. The model returned 32 with a citation. The released interpreter proposed 32. The candidate's `capacity_decision_pending` check turned that proposal into a request for the final capacity. The matched `bench480-251` explicitly says neither layout was adopted. Both interpreters proposed 37, citing the earlier range. A second supported case, `bench480-437`, cites a signed document setting capacity to 44 after a 35–49 discussion. The candidate also returned `capacity_decision_pending` for the correctly supplied 44. [Source texts, decisions and typed outputs](case-evidence.json) · [Frozen candidate implementation](candidate.patch)

Across all 240 authored pairs, both members were exact in three pairs on the release and five on the candidate. Neither completed both members of any of the 96 pairs that combine a supported request with an unsupported one. Six previously wrong drafts disappeared, ten persisted exactly and zero new incorrect drafts appeared. These are results on correlated synthetic cases with one local model configuration. [Independent paired scores](independent-480.json) · [Frozen protocol](DESIGN.md)

## Reproduce the diagnosis

From this directory, run `python3 -B price-diagnosis.py --verify` to recalculate every price classification from the saved local model replies. Run `python3 -B independent-score-480.py . outcomes.ndjson --output /tmp/intentforge-independent-480.json` and `cmp independent-480.json /tmp/intentforge-independent-480.json` to reproduce the second casewise and paired scores. Both commands run offline.
