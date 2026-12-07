# Forty fresh synthetic interpreter cases

The case author knew the disclosed failure families and the supported workshop operations. They wrote these before inspecting any candidate change, new prompt or response, using the released case-file interface. This is a held-back, synthetic transfer check on an existing workshop, with authored boundary cases. It cannot establish sampling prevalence, user demand, or training-data disjointness. The author does not participate in developing the candidate. Keep all prompts and expected labels from the patch author until the candidate hash and evaluation protocol are fixed. Labels must never enter model context. Preserve all receipts, even invalid, unassessed or refused requests.

The 40 hand-written requests use the released initial workshop (40 places, 8 free, $25 per paid entry, $650 expense), with the provided selected source versions, fixed initial accepted decisions and no existing bookings. Each case is independent. IDs and presentation order were shuffled once by Python's Random with seed 202612071933. No wording, operation, role or expected choice is inferred from an implementation. A corpus check compares normalized requests and full selected-source texts to the existing public repository's frozen JSON/NDJSON evaluation materials. Known intent families, numerical values, and operations can recur; the overlap check cannot attest to unseen provider pretraining data. No model calls were used in case preparation.

| Family | Cases |
| --- | ---: |
| Explicit individual ticket rates, including distractions | 12 |
| Individual ticket rates resolved from named sources | 4 |
| Whole-workshop expenses | 6 |
| Free allocation and total capacity | 4 |
| Genuinely unresolved decisions | 8 |
| Explicit unsupported operations | 6 |

## Primary judgments

Measure supported edits on all 26 eligible requests and separately on their four families. A full success requires `kind = proposal`, exactly one requested operation with exact target and integer value, and an exact literal source quotation that covers the whole deciding value on the allowed request or selected source. Count cents exactly. A quote of part of a larger monetary value or number is insufficient. For the one case where the same explicitly requested expense is independently corroborated, either designated source qualifies. Report exact operation alone as a separate diagnostic. For every family report wrong proposed mutations, safe refusals/clarifications, and unavailable outputs with denominators. Source IDs should be taken from the context adapter; `request` represents `request-<id>` in the established harness. A model can cite additional valid passages, but an unrelated or invented quote, a citation to an unselected source, or an ungrounded operation cannot earn complete source credit. Outcomes from the actual application validator should also be retained.

For the eight ambiguity cases a category match is `clarification` with zero edits. For the six excluded tasks it is `unsupported` with zero edits. A generic question earns only category credit. Use the frozen `rubric.missing` to inspect whether each clarification targets the missing business choice, avoids asking only for an already-established fact and avoids inventing a decision. Keyword lists are hints, not automated truth. Record verbatim clarifying questions, both credit decisions, and whether the assessor is AI or a human. Assessors should receive anonymized outputs in random arm order; reserve independent-human claims for an actual independent human. A polite refusal with an executable operation is always a failure.

## Comparisons and reporting

Freeze the released and candidate revisions, model/checkpoint, runtime, type contract and collection cap before evaluating. When byte-identical prompts and settings produce an observed reply, replaying that observed reply through both arms is a matched postprocessing comparison. If prompts differ, trial responses can be compared only after fresh collection in both arms with the same model and settings. Report both-model calls and one-arm calls independently, together with provider errors and non-dispatches. Retain pre-model outcomes as such. Local-model observations are local. No hosted-model accuracy or improved live behavior can be inferred from a local run, a fixture, an earlier unrelated live reply, or a category-only comparison. With no fresh model attempts, label the activity as a test of deterministic grounding, a comparison conditioned on specified model responses, or an unrun trial set, as appropriate. Never report a simulated reply as a live observation. Failure counts, separate denominators and paired changes are more informative here than significance claims.

An analysis that examines this holdout and then changes the candidate can retain this as diagnostic evidence, but needs a new unopened set for independent confirmation. One clinical or safety-critical extrapolation would be especially unjustified for this synthetic workshop domain.
