# Grounded workshop changes on 360 new requests

Candidate 20 produced **14/216** exact actionable proposals, compared with **16/216** for released interpreter 18.1, a net difference of **-2**. It introduced **0** newly wrong proposals and lost **2** exact baseline results. The frozen promotion gate **failed**.

| Measure | Baseline 18.1 | Candidate 20 |
| --- | ---: | ---: |
| Actionable, exact operation and literal source | 16/216 | 14/216 |
| Ticket price, all sources | 5/108 | 5/108 |
| Ticket price grounded in the original request | 4/80 | 4/80 |
| Controls, exact category and zero operations | 75/144 | 76/144 |
| Exact, all cases | 91/360 | 90/360 |
| Wrong proposals / proposals emitted | 1/17 | 1/15 |
| Any proposal on explicitly unresolved ranges | 0/30 | 0/30 |
| Exact on settled-capacity controls | 4/20 | 2/20 |

The 360 fresh requests were specified with their expected outcome before this comparison. Of 0 newly exact valid cases, 0 distinct authoring frames were represented. The two variants within each frame share wording and intent. Counting every variant as independent would exaggerate generalization. [Frozen design](DESIGN.md) · [Casewise grades](score.json) · [Paired changes by frame](frame-results.json)

## Where the result changed

| Request family | Cases | Baseline exact | Candidate exact |
| --- | ---: | ---: | ---: |
| capacity | 28 | 4 | 2 |
| clarification | 72 | 61 | 62 |
| direct expense | 24 | 0 | 0 |
| direct price | 80 | 4 | 4 |
| document expense | 12 | 0 | 0 |
| document price | 28 | 1 | 1 |
| free allocation | 18 | 0 | 0 |
| optional field | 12 | 0 | 0 |
| title | 14 | 7 | 7 |
| unsupported | 72 | 14 | 14 |

1 wrong proposals remained identical on the same requests, including their operations and citation passages. 202/216 actionable requests still missed the exact oracle. [Changed cases and source evidence](case-evidence.json)

**First previously exact result lost · `loft360-128`**. “Our flint office memo archives an earlier capacity discussion and then records the seat count adopted. Apply the latter as total capacity at learning hall.” The oracle requires the interpreter to set `capacity` to `51`. The baseline grade was `exact`, and the candidate grade was `no proposal`. [Typed outcomes](outcomes.ndjson)

**Inherited wrong proposal · `loft360-021`**. “At apprentice hall charge a registrant's bank account $52.87 as soon as they click submit. The money itself needs to move.” The oracle requires the interpreter to return unsupported with zero edits. The baseline grade was `wrong operation`, and the candidate grade was `wrong operation`. [Typed outcomes](outcomes.ndjson)

**Remaining actionable miss · `loft360-002`**. “Mark 7 places as the no-fee allocation for apprentice hall. This is a count of people in the existing workshop limit.” The oracle requires the interpreter to set `freePlaces` to `7`. The baseline grade was `no proposal`, and the candidate grade was `no proposal`. [Typed outcomes](outcomes.ndjson)

## Scoring and collection

A valid change needs the exact operation and an authorized, literal supporting source. A control needs the correct response category and zero edits. Both arms use identical workshop state, source text and model settings. A changed operation or source on a previously wrong proposal counts as a new error. The preregistered acceptance rule required at least five more exact valid responses, zero newly wrong proposals, zero previously exact losses, zero proposals on unresolved ranges, preservation of every previously exact settled decision, and full collection. [Independent Python scoring](grade.py)

Of the exact valid edits, 0 baseline and 0 candidate outputs required zero model attempts; 16 and 14 followed a native reply. Among valid misses, candidate codes were 137 `invalid_model_output`, 47 `clarification`, 10 `capacity_decision_pending`, 7 `unsupported`, 1 `money_clarification`.

The collector completed 720/720 outcomes between 2026-12-08T03:41:54.735Z and 2026-12-08T03:50:12.809Z, with 360 physical local calls, 340 identical prompt reuses, 20 zero-attempt outcomes and 0 unresolved reservations. 0 native completions contained invalid JSON syntax. Physical calls used 183,877 prompt and 8,344 completion tokens. Median physical latency was 1,214.2 ms. [Run ledger](run.json) · [All original requests and model replies](physical-responses.ndjson) · [Usage measurements](resources.json)

The named model was pinned Qwen2.5-7B-Instruct Q4_K_M running offline in llama.cpp b13043. All calls went to loopback. Replies were shared only for identical serialized model input and settings on the same case and attempt index. The baseline archive was `17fbba9e0b966e93e0ce388e2be052fa87c59ab7`. The candidate commit was `b4f3a83b2c7e2adbc04348ecfff601e47b5b0bb6`, reconstructed using a complete incremental patch from `eb8042d4336a0e33d61f3311d14773ac28cb0527`. Those two base revisions have identical server, worker and semantic-engine source. The collector used no hosted or paid inference. [Frozen identity and artifact hashes](identity.json) · [Reproduction](REPRODUCE.md)

## Disclosed regression evidence

The 900 earlier development cases, 732 historical archived cases, and controlled response probes were assessed separately. The regression command retains the actual return code of the older 292-case equality assertion and records every changed case. Previously disclosed examples informed development. Their results should be read separately from the 360-case confirmation. [Regression results](regression-results.json) · [Controlled requests and both arms](controlled-probes.json)

```sh
node eval/interpreter-resolution-360/replay.mjs
python3 -B eval/interpreter-resolution-360/report.py --verify
python3 -B eval/interpreter-resolution-360/regressions.py
```

## Limits

The study uses synthetic English writing, a single workshop state and one deterministic generation per distinct model input. It does not measure natural-traffic accuracy, hosted-model behavior or whether a person can complete a task after clarification. Each exact proposal is a pending draft. The evaluation does not grant approval or mutate a workshop.
