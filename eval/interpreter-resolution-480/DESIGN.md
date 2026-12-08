# Matched request-scope confirmation on 480 workshop cases

This final bounded study asks whether a revised interpreter handles ordinary authorized changes while keeping a decision inside the scope its author approved. Earlier experiments on 300, 360 and 420 fresh requests failed to increase the number of exact valid edits. The interrupted first 420 run and the subsequent preregistered repeat and untouched subset remain available. This follow-up uses production interpreter 18.1 as its fresh comparison arm and new matched cases intended to expose a candidate that simply recognizes common words or extracts an amount.

## Sampling

A separate AI-assisted researcher independently authored 240 new workshop request frames and their oracle. For 96 frames, one variant authorizes an edit and the other lacks a final decision. For a further 96 frames, one permits a bounded workshop edit and the other explicitly asks for something outside that scope. In the remaining 48 frames, both variants are actionable and the sample terms or values differ. Thus 288 cases require a precise proposal, 96 need clarification and 96 are unsupported. Two shuffled blocks each contain exactly 144 actionable and 48 cases of each control category. Each block contains one instance of every frame. The assignment of the two variants alternates by frame.

| Supported change | Count |
| --- | ---: |
| General price given by the contributor | 92 |
| General price in a document | 32 |
| Full expense given by the contributor | 32 |
| Full expense in a document | 16 |
| Free places | 22 |
| Total capacity | 47 |
| Title | 19 |
| Optional dropdown | 28 |

Within each of the 192 contrastive frames, the original sentence framing, numbers, named person, source identity and workshop description are held fixed. Either a decision clause in the request changes or the cited document changes, leaving the request identical. The supporting receipt distinguishes, for example, the applicability of a quote to one booking from its adoption as the general price, a provisional capacity interval from a later confirmed limit, or a revised future form from a request to overwrite saved answers. The paired economic amounts and common opening alone are insufficient to answer both correctly. The paired scope clauses come from documented finite banks, so the 192 pairs are not independent replications in natural speech. Both-supported examples test variation under unchanged authorization. There are no real people or private documents in the set.

The research author had graded previous editions and knew the scope issues being investigated. They had no access to the new candidate, its prompt, test results or model outputs and did not send candidate developers any inputs. This is a deliberately targeted synthetic study, not a sample of demand. Reconstruct the data with `python3 author.py`. Values and content use seed 480120837; pair assignment and schedule use seed 480120838. `groups.json` includes the actual frame, variant and pair category. These labels and the oracle never enter either interpreter.

Separate guard files identify 24 unresolved two-endpoint capacities and their 24 matched settled controls, 21 one-attendee or single-booking exceptions, nine conditional capacities, three withdrawn choices and 65 ordinary actionable controls. The unresolved and conditional slices partially overlap. Scores for different slices should not be summed. More ambiguous and unsupported requests appear outside these designated slices. The scorer must not inspect the other outcome in a pair to produce a prediction. The two variants run in independent copies of the same starting room with the established workshop brief.

## Freshness and observable outcomes

All 480 request-plus-source inputs must be distinct after Unicode/case/punctuation normalization and after masking digit runs. Identical complete requests or unchanged distractor paragraphs are intentionally permitted within the two siblings of one frame whose actual governing document or request clause differs. Identical components across unrelated frames are rejected. All fresh request and document components are also compared individually with values in every JSON/NDJSON file in prior evaluation commit `84b423a3610bf8f577e97a4cf2a52e8e296f8eed`. Six previously public holdouts of 160, 200, 240, 300, 360 and 420 cases are checked by content hash. Use `python3 freeze.py /path/to/IntentForge --verify`. Whole-text screening cannot establish independence from model training, common phrasing or other tasks.

Actionable credit requires exactly the authorized typed operation and an exact source passage containing one entire oracle term. The identifier and option order of a dropdown, integer cents, total counts and titles must match precisely. Nonempty additional references may quote the original request, the designated document or the common workshop brief. A correct edit attached to another real document is wrong. Require clarification or unsupported with zero operations on the corresponding control. Category credit cannot establish the quality of the question. A prior wrong proposal that changes its operations or source/quotes counts as newly wrong. Changes in reference ordering alone do not count.

The 960 scheduled arm outcomes use the same local model version, runtime parameters, source material, authority, and bounded physical-attempt rules. Freeze both revisions, the harness, numerical settings, and the identities of model and inputs before collection. Use the recorded process-scoped sleep-prevention check at startup before inference. Preserve all issued calls, failures, raw replies, usage and any matched-response reuse; reuse applies only for identical input and options on the same case and attempt. Keep existing datasets and outcomes immutable, and report incomplete measurements with their denominators. No hosted model calls are part of this experiment.

## Gate

Require 960 complete observations and at least five net additional exactly correct actionable cases over 18.1, zero baseline exact results lost on any case and zero newly wrong proposals. Also require zero candidate proposals on the designated unresolved-range, single-booking, conditional-capacity and abandoned-choice slices. Preserve every baseline exact response on the supported settled-capacity and ordinary-positive slices. Report both arms' total wrong proposals, inherited errors, frame gains/losses, and how many matched pairs are correct on both variants. Gains on exposed replay data do not improve the fresh score.

The same frozen candidate must preserve the historical comparisons over 900 disclosed and 732 archived requests and relevant prior controls, preserve accuracy and introduce no new wrong on the 360 replay against production 18.1 and interpreter 20, issue zero wrong proposals on the fixed 29 supplemental requests, and preserve every exact result with no new/changed wrong on a paired replay of all 420 against **both** production 18.1 and interpreter 20.1 without missing receipts. Product and integrity checks also apply. A failed condition withholds the candidate. All conclusions apply only to these synthetic samples with their shared authoring patterns and the frozen local model configuration.
