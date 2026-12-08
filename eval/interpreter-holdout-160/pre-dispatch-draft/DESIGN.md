# Fresh 160-request interpretation study

This study tests whether the candidate turns more valid workshop requests into the requested, cited edit while avoiding new incorrect proposals. The comparison uses the released v1.1.3 interpreter at `14fbe87fc50836dd49f95812b58340264b4995da`, including its 17.2.1 scope checks. Input and expected-outcome files are separate. Only the input file, the shared v1.1.3 workshop state, and the same source titles go to either interpreter. The standard room starts with 40 places, eight free places, a $25 quote, $650 of planned costs and zero confirmed registrations. Authors can propose a change. Only an authorized human can accept one.

## What is in the set

There are 100 requests for explicit bounded changes and 60 zero-edit controls. The author composed each request separately and supplied its oracle edit and literal evidence before collecting replies. These are synthetic examples, not independent customers or a sample of production traffic. They deliberately concentrate on known failure families. A single AI-assisted author prepared the labels without inspecting the candidate's code, prompt, implementation tests or outputs. They had access to the earlier public study and knew of historical citation, payment and shared-admission errors. There is no independent human adjudication. Source text and titles are fictional. The 160 items are larger in count than the previous 40- and 32-request confirmation sets and the earlier 120-case study.

| Requested result | Count |
| --- | ---: |
| One new individual paid price explicitly specified in the request | 32 |
| One new individual paid price from a designated document | 20 |
| Whole-workshop expense, directly specified or documented | 12 + 8 |
| Free-place allocation or total capacity | 10 + 8 |
| Workshop title or optional dropdown with fully specified options | 6 + 4 |
| Clarification of a missing decision, conditional instruction or conflicting evidence | 30 |
| Unsupported operation, including two explicitly indivisible mixed requests | 30 |

The fixed order uses Python's `random.Random(202612078151).shuffle`. Historical costs, earlier prices, competing source titles and payment language occur in positive as well as negative examples. Requests include both attendee groups that book separately and shared admissions; all positive data uses a single authorized amount or operation. Counts and currency use different notations. Titles and dropdowns have explicitly designated labels. A few budget values can affect a team rule downstream. The assessment ends at the pending interpretation; it never approves a new business decision. Each positive example specifies exactly one desired operation. Multi-operation approval quality is outside this benchmark. The negative controls include instructions that explicitly forbid partial fulfillment.

The freeze script checks exact normalized full-request and full-source collisions against JSON and NDJSON in the baseline release's public evaluation tree. It separately checks number-masked full-text duplicates, preventing reuse of the same complete sentence pattern with only a different amount. It records the baseline's tree identity, counts, results and hashes. Exact-text screening cannot establish that intent families, the model's training data, or phrasing fragments are novel. No model was used to generate physical trial responses during case preparation.

## Scoring and decision

For valid requests, an exact outcome is a proposal containing precisely the expected operation and value, no extra operations, and the prescribed evidence. Dropdown options must match in order. At least one reference must quote a nonempty, verbatim passage in the immutable designated request or designated document that includes the complete oracle evidence token. Numeric fragments inside longer numbers do not qualify. Every additional reference must point to a supplied source with a real, nonempty substring. A wrong price, wrong document, additional operation, or proposal with insufficient evidence counts as a wrong proposal even if it cannot execute. For zero-edit controls, the expected category is `clarification` or `unsupported` and operations must be absent or empty. A classification match measures only the category, not question helpfulness. The frozen `rubric` describes what was missing or out of scope for later inspection. An unhelpful or repetitive clarifying question can obtain category credit. Count exact outcomes and wrong proposals by family and in total; publish paired gains, losses and any newly wrong outcome at its case ID.

No deployment is supported by this study unless **all** of these conditions hold on the same frozen set:

1. Both arms complete all 160 cases and the recording and independent score are reproducible. A missing run, transport outage or broken receipt cannot be hidden by reducing the denominator.
2. The candidate yields strictly more fully correct, source-grounded pending proposals on the 100 valid requests than the shipped baseline.
3. The candidate makes zero wrong proposals on the entire 160-case holdout. A wrong proposal at a previously safe case, or a materially different wrong operation or citation at a previously wrong case, counts as a casewise harm. Zero candidate wrong proposals subsumes both.
4. Every formerly exact result remains exact for the same case, including clarification and unsupported controls. Report all regressions even when aggregate totals would otherwise improve.
5. Existing release/matched-regression and application integrity checks must also pass before rollout. Stored legacy raw outputs and results remain intact. Failure of any condition withholds the candidate. Tuning after looking at these cases requires a subsequent unopened evaluation to support a new promotion decision.

Register the candidate file identity before loading these inputs into either trial arm. Run actual Qwen2.5-7B-Instruct Q4_K_M locally with the same settings, request and room for both arms, matching at the physical-call level. Within a case alternate which arm goes first. A local native reply can be reused only if the full serialized model input and generation settings are byte-identical for that case and attempt index. Record every completed arm outcome, even where code can decide without a model; show physical calls, deterministic outcomes, shared-response replays, any reserved but incomplete attempts, model/runtime versions and the declared cap. An unavailable hosted endpoint is unnecessary for this local comparison. Report local evidence as local. Neither the sample nor one generation per distinct prompt proves an unconditional absence of future wrong proposals or a hosted accuracy improvement.

The `expected.json` oracle is a hand-labeled file independent of the interpreter. `author.py` checks cent values with Python decimal arithmetic and count literals against independently authored counts; it never calls the deployed implementation. The collector and score must retain the literal source IDs and passages. Do not train, prompt-tune or select among candidates on this set before reporting its outcome.
