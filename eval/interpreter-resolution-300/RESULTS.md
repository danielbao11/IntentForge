# Resolving grounded workshop requests

On 300 fresh synthetic requests, interpreter 19 produced **12/180** exact actionable proposals, compared with **15/180** from the shipped 18.1 interpreter. The net change was **-3**. There were **0** newly incorrect proposals and **3** previously exact results lost. The preregistered release gate **failed**.

| Measure | Baseline 18.1 | Candidate 19 |
| --- | ---: | ---: |
| Exact valid edits, including source | 15/180 | 12/180 |
| Exact direct ticket-price requests | 2/80 | 2/80 |
| Exact controls, including response category | 63/120 | 71/120 |
| Exact across all cases | 78/300 | 83/300 |
| Wrong proposals / proposals emitted | 3/18 | 2/14 |
| Proposals on unresolved capacity ranges | 1/24 | 0/24 |

The earlier 240-case investigation found 32 valid price requests where the native reply already contained the correct amount but lacked a usable citation. A citation-only correction improved none of the 240 final outputs. Candidate 19 recognizes a limited set of affirmative ticket-rate instructions directly from the original request, converts the stated USD amount to integer cents and attaches its literal source. It also checks the scope of a proposed fare and tests whether the contributor actually chose an endpoint from a capacity range. Every result still passes through the normal proposal and approval workflow. [Earlier failure trace](../interpreter-citation-240/abstention-trace.json) · [Frozen candidate changes](candidate.patch)

A valid edit earns credit only when the complete operation matches and the cited original request or authorized document literally contains the complete supporting value. A control must produce its expected clarification or unsupported category with zero operations. The study grades draft proposals, which still require human review. [Scoring code](grade.py) · [Oracle](expected.json)

The release required at least five additional exact valid edits, no lost baseline-exact response, no newly wrong proposal and zero proposals on the predefined unresolved capacity ranges. An incorrect edit on a previously wrong case still counts as a new error if its operations or source quotations changed. Every scheduled observation had to complete. [Frozen design](DESIGN.md) · [Casewise score](score.json)

## Where behavior changed

0 newly exact valid cases span 0 of 150 construction frames. The two subvariants in each frame use related wording. The candidate retained 2 identical incorrect proposals across all 300 cases. [Paired changes by frame](frame-results.json) · [Inspect the specific cases, citations and outputs](case-evidence.json)

| Family | Requests | Baseline exact | Candidate exact |
| --- | ---: | ---: | ---: |
| capacity | 16 | 3 | 0 |
| clarification | 60 | 40 | 48 |
| direct expense | 18 | 0 | 0 |
| direct price | 80 | 2 | 2 |
| document expense | 10 | 0 | 0 |
| document price | 24 | 5 | 5 |
| free allocation | 16 | 0 | 0 |
| optional field | 8 | 0 | 0 |
| title | 8 | 5 | 5 |
| unsupported | 60 | 23 | 23 |

168/180 valid requests still missed, including 97/104 requests requiring a paid-ticket price. Candidate response codes on those valid misses were 103 `invalid_model_output`, 50 `clarification`, 8 `capacity_decision_pending`, 4 `unsupported`, 2 `proposal`, 1 `money_clarification`.

## Inspect a specific request

**Inherited wrong proposal · `studio300-056`**. “The studio coordinator approved this extra registration dropdown: give it ID grain, label Grain direction, options Vertical, Horizontal, Diagonal in that order, and make the answer optional.” The frozen oracle requires the interpreter to add the specified optional field. Baseline returned `proposal` (wrong operation). Candidate returned `proposal` (wrong operation).

**Remaining valid miss · `studio300-004`**. “Please replace our planned cost with USD 670.76. The booking volunteer has summed the room and all the materials.” The frozen oracle requires the interpreter to set `expenseCents` to `67076`. Baseline returned `invalid_model_output` (no proposal). Candidate returned `invalid_model_output` (no proposal).

## Collection and reproducibility

All 600/600 scheduled outcomes completed. The run recorded 298 physical local calls, 280 exact cross-arm prompt matches and 22 zero-attempt outcomes. On 0 cases each arm made its own physical call. There were 0 unresolved physical reservations and 0 responses with invalid JSON syntax. The process ran from 2026-12-08T03:18:26.709Z to 2026-12-08T03:24:25.142Z. [Run summary](run.json) · [All physical inputs and replies](physical-responses.ndjson)

Of the exact valid edits, 0 baseline and 0 candidate results came before model dispatch. The remaining 15 and 12 followed a model reply. Median physical call latency was 1,142.4 ms. The run consumed 150,729 prompt tokens and 6,559 completion tokens on the local machine. Shared responses count once. [Resource accounting](resources.json) · [All typed outcomes](outcomes.ndjson)

The comparator was `80f7b4c9d5c2de252a8a9c48d0fbdeb5c356e76a`. Candidate 19 was fixed at `713e50fcfdb76ef66a27b0df02f23187615ec5ca` before the run. Both arms use Qwen2.5-7B-Instruct Q4_K_M, llama.cpp b13043, seed 2026120703, temperature zero, the same room and the same source versions. Collection accepts only the loopback model server. Replies are shared only when serialized body, model settings, case and attempt index match exactly. Changed prompts receive separate calls. No hosted inference or payment service participated. [Frozen identity](identity.json) · [Reproduction commands](REPRODUCE.md) · [Preregistration commit](https://github.com/danielbao11/IntentForge/commit/886e533c12a2159be4ba651bd9a64f6ec3ef1fa4)

Use the following commands from a full repository checkout to verify every raw reply, every score and the published tables.

```sh
node eval/interpreter-resolution-300/replay.mjs
python3 -B eval/interpreter-resolution-300/report.py --verify
```

## Disclosed regressions

The 600 earlier development cases, 732 older archived cases and controlled reviewer probes are reported separately. They reuse known requests, fixed replies or prior observations. One historical strict-equality assertion can fail when a new deterministic route intentionally changes the outcome; its original exit status and a separate source-based grade are preserved. [Regression results, failures and reproduction](regressions/README.md)

## Limits

These are synthetic English workshop requests. Recurrent writing patterns and a fixed initial workshop limit transfer to ordinary user traffic. The corpus was screened against prior test material, but a paraphrase can share the same intent or wording. Temperature-zero measurements on one pinned, quantized local model do not establish results for the hosted model or other domains. Category scores do not measure how well a clarification helps someone finish their task. The results do not measure collaboration quality, demand or approval rates.
