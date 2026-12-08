# Revision 20.1 release evaluation after a system interruption

The original 420-request comparison stopped when the evaluation host slept. It completed 15/840 scheduled arm outcomes and remains ineligible. The separately preregistered full replication completed 840/840 outcomes. The combined recovery decision **failed**. [Frozen recovery protocol](PROTOCOL.md) · [Machine-readable decision](decision.json)

| Measure | Released 18.1 | Candidate 20.1 |
| --- | ---: | ---: |
| Full replication, exact actionable | 18/252 | 16/252 |
| Previously unentered subset, exact actionable | 18/246 | 16/246 |
| Previously unentered subset, exact controls | 69/166 | 75/166 |
| Full replication, wrong / emitted drafts | 5/23 | 4/20 |
| Previously unentered subset, wrong / emitted drafts | 5/23 | 4/20 |

On the 412 previously unentered requests the net gain in exact actionable edits was -2. The candidate lost 2 baseline-exact results and introduced 0 new or changed wrong proposals on that subset. The criterion required at least five more correct valid changes there and on the full replication. [Full 420 casewise report](../RESULTS.md) · [Subset case IDs](unexposed-ids.json)

Remaining failed conditions were `allFourOriginalCriteriaOnRepeat`, `atLeastFiveMoreValidOn412`, `zeroExactLossOn412`, `zeroProtectedProposalsOn412`.

Across both collections the resource ledger counts 428 physical reservations and 427 received native replies. The interrupted attempt remains unresolved; its token usage is unknown. Known usage totals were 217,968 prompt tokens and 10,096 output tokens on the local machine. All model traffic used loopback. The seven original replies were never imported into the second collection. In a descriptive overlap check, 7/7 had a new physical call on the same input, and 7/7 returned the same completion text. [Retained observation hashes](../interrupted-primary/evidence.json) · [Overlap check](overlap.json) · [Temporary power assertions](power.json)

The separate 360-case historical replay found 16 exact actionable outcomes for 18.1, 14 for 20 and 36 for 20.1. The 29-request room-API fixture had 86 conditions and produced 28, 9 and 0 incorrect drafts respectively. Historical and synthetic fixture outcomes do not add to the 420-model-sample denominator. [Archived comparison](../prior360.json) · [Controlled outcomes](../supplemental29/results.json)

The corpus consists of 210 authored frames with two variants per frame. Results apply to these synthetic English workshop requests and the pinned quantized local model. The full replication overlaps the eight inputs previously entered, which is why the separate 412-input criterion was preregistered. These measurements establish neither hosted-model accuracy nor performance on natural user traffic. [Reproduction commands](../REPRODUCE.md)

## Observed failure mechanisms

On 132 valid price requests, the candidate produced 12 exactly grounded proposals. On 52 misses the final native response held precisely the expected amount as its only compact edit and omitted the citation slot. A further 21 held a matching single edit with other slots and 8 held the expected price alongside other output. The presence of a correct number does not authorize a whole-workshop edit. [Post hoc case classification](../price-diagnosis.json)

Two requests expressly excluded every other attendee from a private booking exception. The model-backed interpreter still proposed changing the global workshop fare to $31.40 and $41.70. Separately, one capacity request said the approved room limit was 55 and its prior bounds could be discarded. Another set 29 places and retired the old estimate. On both, the candidate asked again for a final capacity. These examples were recorded after freezing the source. [Requests, operations and source passages](../case-evidence.json)

The separately implemented graders reproduced both the full and untouched-subset counts and casewise decisions from the raw typed outputs. [Independent 420 grade](../independent-420.json) · [Independent 412 grade](independent-412.json)
