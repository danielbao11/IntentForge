# Implementation status

The [README](README.md) introduces the shared-decision problem, links the film and interactive example, and shows the four computed forecasts. The [engineering notes](docs/ENGINEERING_NOTES.md) lead from the offline replay to the room transaction and browser tests. The [evaluation](eval/RELEASE.md) presents the deterministic comparison and stale approvals before the language studies.

The overview lets readers include either request in the forecast before opening a room. The guided comparison, changing approval evidence, working form and scoped workspace were inspected at four viewport sizes. [Visual decisions and regression evidence](docs/design/review/visual-identity/)

The signed-out reviewer pass corrected the links from the saved decision, concurrent booking desk and form exercise to the corresponding architecture steps. The landing page names the workshop as the working example and the organizer as the decision maker. [Release checks](docs/RELEASE.md#reviewer-paths-before-recording)

## Demonstration film

The current [overview](https://intentforge.danielb292749.workers.dev/) leads to the film, an organizer-led tour and six directly accessible capabilities. The [engineering view](https://intentforge.danielb292749.workers.dev/under-the-hood) traces one request from its original wording through a committed decision. The [two-session room](https://intentforge.danielb292749.workers.dev/collaboration) lets a second actor register four attendees during an approval. The [form example](https://intentforge.danielb292749.workers.dev/form-evolution) saves an experience-level answer and carries it across a configuration restore. [Browser checks and current screenshots](docs/design/review/reviewer-experience/)

The two-minute product and engineering film follows the organizer from two prepared requests through a $50 shortfall and an approved $27 price, then shows a saved form answer, an obsolete approval in a separate room, and the decision history. The footage uses the [frozen application](https://github.com/danielbao11/IntentForge/tree/1f39e3dde93de13d2d308a1a3ecda704fdc19a47) in disposable local rooms. The booking desk uses a second authenticated session. The English narrator was generated locally with Kokoro. [Watch with captions or read the transcript](https://intentforge.danielb292749.workers.dev/demo.html) · [Narration model and license](https://huggingface.co/hexgrad/Kokoro-82M)

## Visual review of the decision workflow

The opening now links the two proposed edits to the combined outcome. The guide lets a reviewer trace each forecast to an attributed request, inspect the calculation, choose a resolution and compare the approval with the working form. [Rendered screens, before-and-after observations and checks](docs/design/review/decision-sheet/)

## First-visit comprehension audit

Fresh desktop and phone walkthroughs exposed a missing original forecast and a comparison action that also created a booking. The revised guide introduces the team’s agreement and original $150 cushion first, keeps comparison read-only, and leads directly from approval to the changed app and preserved quote. [Scripted review, screenshots and limitations](docs/design/review/comprehension/)

## First visit and interactive decision

The home page introduces the shared-decision problem before opening a room. The walkthrough uses two attributed example proposals, the room’s current calculations and normal approval endpoint. The full workspace continues the same accepted app, records and history. Earlier evidence remains pinned to its original release. [Guided walkthrough](https://intentforge.danielb292749.workers.dev/tour) · [First-use checks and screenshots](docs/design/review/first-use/README.md)

## Confirmation on 300 unfamiliar requests

On 180 valid requests in a fresh 300-case local-model study, released 18.1 produced 11 exact drafts with the right source. Research revisions 23.1 and 23.2 each produced 12. Revision 23.2 drafted five changes on requests that needed clarification or were outside scope. The public app continues to use 18.1. [Full results](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/source-intent-300/RESULTS.md) · [Reproduce the comparison](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/source-intent-300/REPRODUCTION.md)

The model had the right field and value on 94 of the 168 valid misses. In 66 it gave no citation. When the contributor explicitly supplied the field, value and evidence, the corrected research editor saved all 168 edits and preserved earlier registration data after reopening. The original editor saved 81 because it rejected multiline source documents. [Inspect the actual replies](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/source-intent-300/supplemental/README.md) · [Before-and-after room records](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/structured-recovery-300/README.md)

Revision 23.3.1 corrected all five wrong drafts on replay and retained every previously exact result from 23.2 across 5,736 disclosed cases. A separate 64-case diagnostic found seven more out-of-scope drafts and verified their correction. [Case-by-case repairs](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/interpreter-followup-23-3/README.md) · [Room diagnostic](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/workshop-scope-probe/retrospective-23-3-1/README.md) · [Printable engineering report](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/docs/evidence/IntentForge-Interpretation-and-Recovery.pdf)

### Using the exact storage key on a registration question

If the agreed field is called “Pen repair level” and the source assigns the key `pen-repair`, deriving `pen-repair-level` from the label changes its identity. The opt-in reader can now preserve the literal key, label, ordered choices and source version. It saved all 10 previously missed valid definitions in one disclosed study and held all 10 protected requests. [Run a source-defined example](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/docs/reviewer-request.md#try-a-signed-off-registration-question) · [Reproduce the original and repaired rooms](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-20/retrospective-23-4-1/README.md)

On 40 new synthetic requests with the model disabled, neither 23.4 nor 23.4.1 automatically saved an exact field on the 20 valid requests. Both produced zero incorrect drafts on 20 controls. When given the contributor’s field and selected source, the structured editor saved all 20 valid changes on both versions. The organizer approved each change, a new attendee submitted an answer, and earlier quotes and answers survived reopening. These runs used synthetic contributor selections. [Independent comparison](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-40/README.md) · [Contributor-selected fields](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-40/supplemental/structured/README.md) · [Complete workshop review](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/docs/evidence/IntentForge-Workshop-Final-Review.pdf)

Enabling the local Qwen model on those same 40 requests yielded zero exact proposals on the 19 previously provider-dependent valid cases. Each model reply was valid JSON. Four included the correct key, label and ordered options, but none supplied the complete operation with the required citation. The run used 26 physical local calls. [Actual model replies and recorded replay](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-40/local-inference/README.md)

## Confirmation on 240 new requests

On 144 supported edits in 240 new synthetic requests, interpreter 18.1 produced 5 exact, cited drafts, revision 23 produced 5, and revision 23.1 produced 5. Across 96 protected inputs, 23.1 proposed 2 edits. Its total number of incorrect proposals across all 240 inputs was 3. Revision 23.1 missed a release condition. The public workshop continues to use interpreter 18.1. [All trial results](https://github.com/danielbao11/IntentForge/blob/9a06124892b2c90f1eca403538f02bd2580f1100/eval/source-intent-240/RESULTS.md) · [Reproduce the evaluation](https://github.com/danielbao11/IntentForge/blob/9a06124892b2c90f1eca403538f02bd2580f1100/eval/source-intent-240/REPRODUCTION.md)

## The 840-request replication

On 504 supported edits in 840 fresh synthetic requests, the shipped interpreter 18.1 produced 36 exact proposals with the authorized source. Research revision 22.2 produced 36. Wrong drafts across all 840 requests went from 9 to 5. It gained 1 correct valid edit and lost 1 previously exact response. It introduced 0 new or changed wrong drafts. It proposed edits on 4 of 336 protected controls. Revision 22.2 missed the preregistered release conditions. The public workshop continues to use v1.1.4 with interpreter 18.1. [Paired results](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-transfer-840/RESULTS.md) · [Inspect the misses](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-transfer-840/DIAGNOSIS.md) · [Replay the observations](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-transfer-840/REPRODUCE.md)

A later opt-in repair recovered the standing $74.61 price and the exact optional-field key, and removed four drafts on requests that needed a question or an unsupported response. On the same disclosed cases, it produced 38/504 exact valid drafts and zero wrong proposals, leaving 466 valid edits unresolved. The repair has no fresh accuracy estimate. [Six-case correction and reproduction](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-remediation-22-3/README.md) · [Original observations](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-transfer-840/RESULTS.md)

## The 720-request transfer study

On 720 new synthetic requests, interpreter 18.1 produced 58/432 valid changes with the right operation and source. Candidate 22.1 produced 54/432. It gained 0 valid results, lost 4 previously exact responses, and introduced 0 new or changed wrong drafts. It drafted an edit on 20/183 protected controls. It missed the prespecified conditions for promotion. The public workshop continues to use 18.1. [720-case comparison and decision](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/eval/interpreter-transfer-720/RESULTS.md) · [Case-level trace diagnosis](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/eval/interpreter-transfer-720/DIAGNOSIS.md) · [Independent research PDF](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/docs/evidence/IntentForge-Research-22-1-720.pdf) · [Contributor-selected citation audit](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/eval/structured-recovery-378/README.md)

## Interpreter 21.2 release decision

On 600 new synthetic workshop requests with a local model, released interpreter 18.1 completed 33/360 valid changes with the expected operation and source. Candidate 21.2 completed 39/360. Wrong drafts across all cases went from 19 to 13. The candidate introduced 0 new or changed wrong drafts and lost 5 earlier exact outcomes. It missed the registered release conditions. The public app stays on v1.1.4. [600-case results](https://github.com/danielbao11/IntentForge/blob/c389d7aec9bc81b0ada10a6722ac88578f679e75/eval/interpreter-confirmation-600/RESULTS.md)

In the separate explicit-selection workflow, a contributor supplied the intended source and amount. The research chooser saved all 135/135 intended pending prices, up from 109/135. The accepted ticket stayed at $25. This measures what a knowledgeable contributor can select. [135-case human-selection audit](https://github.com/danielbao11/IntentForge/blob/c389d7aec9bc81b0ada10a6722ac88578f679e75/eval/price-choice-recovery/FRESH-METHOD.md)

After disclosure, revision 21.3 restored five valid capacity decisions and two explicitly named form fields on the same 600 requests. Incorrect drafts fell from 13 to zero, with no previously exact result lost. It produced an exact, sourced edit on 46/360 valid requests. This is a retrospective fix. Production remains on 18.1. [Correction, case traces and replay](https://github.com/danielbao11/IntentForge/tree/d58dc0b5ad09831a5e36a453306911dd85b9098a/eval/interpreter-remediation-21-3)

## Interpreter 21 verification

On 480 synthetic workshop requests, interpreter 21 produced the exact edit and a valid citation for 23/288 valid requests, compared with 20/288 for released interpreter 18.1. The candidate lost 2 previously correct responses and produced 0 newly wrong proposals. Across all 480 requests the two versions produced 16 and 10 incorrect proposals. The release criteria were not met. Version 18.1 remains deployed. [480-case paired study](eval/interpreter-resolution-480/RESULTS.md) · [Casewise miss diagnosis](eval/interpreter-resolution-480/valid-miss-diagnosis.json) · [420-case interrupted collection and repeat](eval/interpreter-resolution-420/recovery/RESULTS.md) · [360-case study](eval/interpreter-resolution-360/RESULTS.md) · [300-case study](eval/interpreter-resolution-300/RESULTS.md)

## Missing ticket-price citations · December 7, 2026

On 240 fresh synthetic requests, the released 18.1 interpreter returned the exact edit and citation on 27/144 valid requests. The 18.2 candidate returned 27/144. Both versions made the same incorrect proposal on one case. The candidate introduced zero new wrong proposals and preserved every previously correct outcome. The candidate missed the preregistered release criteria. Version 18.1 remains the production interpreter. [240-request comparison, failures and replay](eval/interpreter-citation-240/RESULTS.md)

## Interpreter release v1.1.4 · December 7, 2026

On 200 fresh synthetic workshop requests (120 valid, 80 controls), interpreter 18.1 produced the exact requested change with the right citation on 14/120 valid requests, compared with 13/120 for the released 17.2.1 interpreter. It retained 1 identical incorrect proposal from the prior version. No newly wrong proposals appeared, and it retained every previously exact result. The model fallback used local Qwen. These rates apply to this set and model. [Preregistered confirmation](eval/interpreter-confirmation-200/RESULTS.md) · [Retained unsuccessful experiment](eval/interpreter-holdout-160/RESULTS.md)

## Reviewer release v1.1.3 · December 7, 2026

The working app and source-confirmation UI retain human approval and preserve prior quotes. Version 17.2.1 adds deterministic scope checks for payment collection, multiple-person admission and a standalone request for an already accepted free-place count. The v17.3 and v17.4 candidate prompts were withheld after the local confirmation studies. Their receipts and failed cases remain reproducible. The captioned film was captured in v1.1.2. Public release links point to the v1.1.3 package. [Release verification](docs/RELEASE.md#reviewer-release-v113) · [Current evaluation](eval/RELEASE.md) · [Frozen follow-up studies](eval/citation-followup/REPORT.md)

## Reviewer release v1.1.2 · December 7, 2026

The release packages the workshop, its newly recorded 93-second walkthrough, the portable proof sheet and a release-specific evaluation. The public demo links directly to the experiment and the reviewer can rerun both the original and changed-booking witnesses. The shipping interpreter is 17.2. Two operational calls to the native provider returned unusable replies and zero edits. Guided examples and human-authored proposals remain available. [Release verification](docs/RELEASE.md#reviewer-release-v112) · [v1.1.2 evaluation](https://github.com/danielbao11/IntentForge/blob/v1.1.2/eval/RELEASE.md) · [Hosted observations](docs/evidence/v1.1.2-reviewer-check.json)

## Reviewer walkthrough and witness replay · December 7, 2026

The deployed walkthrough links to a four-booking challenge and the engineering report. The npm replay entry point verifies a supplied witness, including its expected balance, and fails on a missing or inconsistent file. The current price study documents which response categories received credit and gives examples of unhelpful questions and refusals. [Release record](docs/RELEASE.md) · [Holdout report](eval/price-transport-17-2/REPORT.md)

## Released interpreter v17.2 · December 6, 2026 (Pacific)

Cloudflare routed 100% of the existing Workers Free service to source `ac6213e` at 07:25:47 UTC on December 7. The hosted room applied a human-confirmed $39.06 price at configuration revision 6 and retained all five preceding quotes. It declined two shared-ticket requests and a tiered rate before dispatch. The release checks made zero hosted model calls. Revisions 17 and 17.1 were evaluated locally. [Hosted receipt](docs/evidence/v17-2-hosted.json)

On 64 separately frozen synthetic requests, the new interpreter matched 16/64 expected outcomes versus 12/64 for 17.1 on the same local Qwen responses. It recovered three correctly cited document prices and one ambiguity. Neither revision produced an incorrect proposal. The new release still missed all 20 prices stated directly and 17 of 20 document prices. The hosted model condition remains unmeasured for this comparison. [Fresh study and reproduction](eval/price-transport-17-2/REPORT.md) · [Earlier 120-request experiment](eval/price-transfer-17/REPORT.md)

Revision 17.2 preserved all 476 earlier outcomes and passed 30 neighboring pricing cases and 156 generated transformations. The release also passed 240 automated tests, 30 Chromium workflows, the local Worker and SQLite integration, demo verification, type checks, formatting and production build. [Archived results](eval/price-grounding-reserve/results/post-study-17.2.json) · [Release evidence](docs/RELEASE.md#released-interpreter-v172)

## Released interpreter v16.2 · December 6, 2026 (Pacific)

Cloudflare routed 100% of the public workshop to source `9af912c`. The hosted room refused the $72.31 shared admission before inference, with zero model calls and zero proposed operations. A separate request for an individual $32.74 ticket received HTTP 429 from the provider after one attempt. Configuration remained at revision 5 with all five quoted prices intact. Verification passed 218 automated tests and 30 browser workflows, plus the Worker integration, demo, build, type and format checks. [Production observations](docs/evidence/v16-2-hosted.json) · [Release record](docs/RELEASE.md#released-interpreter-v162)

Revision 16.2 retained 428/428 correct historical outcomes and scored 28/48 on the previously seen reserve inputs. The 48 fresh provider calls belong to the earlier locked v16 experiment. [16.2 offline replay](eval/price-grounding-reserve/results/post-study-16.2.json)

## Revision 16 and the 16.1 repair

The 48-request reserve study found one additional correctly sourced price. Revision 16 scored 27/48 overall and 16/32 on actionable prices. Revision 15 scored 26/48 and 15/32 on the same replies. Both versions returned an incorrect draft for case `gr028`, which quotes $72.31 for an entire team. The experiment saved the draft for scoring and left application records untouched. [Fresh study](eval/price-grounding-reserve/REPORT.md) · [Case-level scores](eval/price-grounding-reserve/results/scores.json)

The 16.1 follow-up correctly classified the team price as unsupported. On the 48 saved replies its score rose to 28/48, with no incorrect proposals. It still withheld 16 of the 32 actionable prices. The same follow-up retained all 428 earlier correct outcomes and passed the 30 neighboring scenarios and 156 generated transformations. [Post-study replay](eval/price-grounding-reserve/results/post-study.json)

In the public 16.1 smoke checks, the provider returned errors for both the $24.18 ticket request and the $72.31 group request. Neither model attempt produced a price proposal. For the individual rate, the contributor selected the original $24.18 passage and submitted a linked human proposal. Approval and registration preserved all four earlier quotes. [Hosted 16.1 observations](docs/evidence/v16-1-hosted.json)

Locked source `866f54a` reproduced all 428 previously disclosed expected outcomes using archived provider replies. That includes all 42 misses in revision 15's last study. Two of its replies had copied $25 from the accepted-price brief. Revision 16 independently found a single complete tariff in the requested document, cited that document in the review draft, and explained the correction. [Source-scope tests](tests/server-price-scope.test.ts) · [Original failures](eval/price-grounding/REPORT.md)

## Released interpreter v15 · December 6, 2026 (Pacific)

Cloudflare routed the existing Workers Free service to revision 15 at 02:24 UTC on December 7. After deployment, the existing fictional room reported interpreter 15 and configuration revision 3. Its three stored ticket quotes still read $25.00, $32.08 and $22.66. [Public workshop](https://intentforge.danielb292749.workers.dev/) · [Release record](docs/RELEASE.md)

The hosted interpreter produced a pending $32.74 price proposal in one live attempt. After review and approval, configuration revision 4 quoted $32.74 to a new attendee. The three earlier quotes survived. The signed-out workshop, demo, repository and evaluation returned HTTP 200. [Hosted observations](docs/evidence/v15-hosted.json)

All 120 frozen pricing requests received a fresh Workers Free model response. On the same replies, revision 15 matched 78/120 expected outcomes, up from 55/120 for revision 14. The count of correct, cited ticket prices rose from 27/80 to 47/80. The 42 misses include 33 actionable prices, two ambiguities and seven unsupported operations. Neither revision produced an incorrect proposal on these cases. [Fresh results](eval/price-grounding/REPORT.md) · [Independent scoring check](eval/price-grounding/results/audit.json)

Local verification passed 198 automated tests and 30 Chromium workflows. The SQLite Worker test reproduced the $50 shortfall and rejected the obsolete approval after four $25 bookings changed the candidate surplus from $6 to a $2 shortfall. Replaying 308 archived replies recovered all 71 earlier misses, including all 47 actionable price misses from the previous study. [Case-level replay](eval/price-grounding/results/regression.json) · [Independent synthetic study](eval/price-grounding-metamorphic/REPORT.md)

## Released interpreter v14 · December 6, 2026

Revision 14 recovered all twelve previously missed prices with their required quotations. In the larger fresh test, it produced 25/72 correct, cited price proposals. Revision 13 produced 17/72 on the same replies. The paired comparison records every gained and lost case. [108-request pricing study](eval/price-expansion/REPORT.md) The regression replay matched 183/200 disclosed requests, up from 170/200, with 0 previously correct tasks lost. [Release verification](docs/RELEASE.md)

## Released interpreter v13 · December 6, 2026

Revision 13 produced the exact price and a supporting quotation for 36/48 new actionable pricing requests, up from 3/48 for revision 11. It still requested clarification on twelve, including one previously successful handout lookup. On 128 previously disclosed requests it retained every revision 11 success and recovered the five original pricing misses. The first repair tied the original decoder at 2/36 in its own fresh study. Both studies and the original observations replay offline. [72-request confirmation](eval/price-confirmation/REPORT.md) · [First repair](eval/pricing/REPORT.md)

Cloudflare served revision 13 on the existing Workers Free deployment. A fictional attendee kept a $25 quote through the rollout and a subsequent booking received the approved $32.08 price. The public inference guard refused the post-deployment request before dispatch. The 132 real study responses came through the separate free research path. [Release checks](docs/RELEASE.md)

## Released interpreter v11 · December 6, 2026

All three disclosed misses are fixed on replay of their original replies. On 40 new requests v11 matched 24, up from 21 for v10 using the same real responses. Both missed 16, including every actionable prospective-price request. All prior observations still reproduce. The public Worker served revision 11 and retained the existing test room's quoted prices and saved form answer. [Study and reproduction](eval/generalization/REPORT.md) · [Release record](docs/RELEASE.md)

## Released interpreter v10 · December 6, 2026

All 36 live confirmation slots completed on Workers Free. Revision 10 matched 9/12 unseen tasks. Its predecessor matched 7/12 and the original research interpreter matched 6/12 on the same cases. That release missed an explicit dropdown, one prospective price phrasing and an unsupported field rename. Offline reproduction checks all three studies and the matched-response analysis. [Final report](eval/transfer/REPORT.md) · [Release record](docs/RELEASE.md)

## Interpreter repair and fresh comparison · December 6, 2026

Revision 9 grounds typed changes in versioned source passages. All 16 fresh requests ran under three interpreter versions with 48 real responses on Workers Free. The offline experiment reconstructs all physical prompts and decodes the saved responses. The repaired interpreter scored 10/16, the previous production version 0/16 and the original study version 9/16. [Results, costs and remaining failures](eval/fresh/REPORT.md)

## Completed language comparison · December 6, 2026

Every scheduled request now has an observed response from both conditions. The 56 physical attempts yielded 31 schema-valid outputs and 15 task matches. The final collection used 18 calls after explicit authorization for a one-day private evaluator allowance of 49 attempts and 9,800 estimated neurons. The daily ledger spent 48 reservations totaling 9,600 estimated neurons. Independent replay checks all 56 unique slots, messages, scores and receipt totals. [Final report](eval/experiment/LANGUAGE-RESULTS-2026-12-06.md) · [Recorded trial data](eval/results/hosted-language-2026-12-06-completion.ndjson) · [Independent audit](eval/results/language-audit-2026-12-06.json)

## Extended language comparison · December 6, 2026

The private evaluator collected 26 additional observations under the existing global limit. Combined coverage reached 38/56 slots across 19 paired requests. Eighteen responses passed validation, nine matched the task, and 7/28 expected proposals had the required source reference. After 30 physical reservations in the UTC day, the authority refused the next slot before dispatch. The other 18 slots were outstanding at that checkpoint. The offline reproduction checks the original cohort, the cumulative scores and the dated supplement. [Language supplement](eval/experiment/LANGUAGE-SUPPLEMENT-2026-12-06.md) · [Collection receipt](eval/results/hosted-language-2026-12-06-extension-run.json)

## Original engineering experiment · December 6, 2026

A clean Node 24 checkout reproduced the 506-case ledger and offline scores for all 12 observed language trials. The local review also ran 99 unit and integration tests, 29 Chromium workflows and the Worker lifecycle checks. At the time of that report, the frozen language protocol had 44 unrun slots. Synthetic cases and automated sessions provide the evidence for this report. [Research report](eval/experiment/REPORT.md) · [Machine-readable measurements](eval/results/interaction-summary.json) · [Frozen language record](eval/LIVE.md)

## Release 1.1.1

The signed-out review found that the hosted film restarted when a visitor sought ahead. The updated player uses one download of the 3 MB film for native playback and seeking. The evaluation has a stable direct PDF link. [Walkthrough](https://intentforge.danielb292749.workers.dev/demo.html) · [Archived evaluation](https://intentforge.danielb292749.workers.dev/evaluation.pdf)

The reviewed workshop was deployed to the existing Workers Free service on December 5. An existing room kept its original $25 registration through the rollout. [Deployment record](docs/HOSTED_VERIFICATION.md#reviewed-workshop-release-110)

The working form, request rail, consequence witness and recovery dialogs now share the actual proposal fields and quoted amounts. The reviewed build passed 94 engine and service tests and 29 Chromium workflows locally. Four viewport sizes, both main workflows, real stale registrations and synthetic provider failures were checked. The 93-second recording uses the reviewed frontend and a disposable SQLite room. [Watch the release walkthrough](https://intentforge.danielb292749.workers.dev/demo.html#recording) · [Screenshots, measurements and reproduction](docs/design/review/README.md)

## Engineering reviews included in 1.1.0

The second review corrected selection and export races, price-decision provenance, monetary interpretation, concurrent startup, event paging and Worker expiry. That review covered interpreter v8. Its validation and error handling were exercised with synthetic inputs. [Second review and reproduction](docs/SECOND_ENGINEERING_REVIEW.md)

The first review fixed booking retries across price changes, evidence attribution, restore comparisons and interrupted interpretations. The published v1.0.2 artifacts describe the earlier implementation. [Evidence and reproduction commands](docs/PRINCIPAL_ENGINEERING_REVIEW.md)

## Earlier release evidence

Release 1.0.2 ran on Workers Free. The public v7 interpreter preserved a two-way seat choice and cited the contributor’s actual reply. Public sessions recovered lost bootstrap responses, retained drafts across source changes and exercised both required workshop demonstrations. A clean application checkout passed 72 deterministic tests, 12 Chromium workflows and all 426 synthetic consistency cases per comparison arm. The remaining personal owner exercise and independent human usability check require human participation. [Release 1.0.2 evidence](docs/HOSTED_VERIFICATION.md#release-102-verification)

On December 2, 2026, the account showed Workers Free and two independent editor sessions produced correct source-linked live proposals in one hosted room. A simulated organizer approved and applied the $27 resolution. Hosted SQLite storage and desktop/mobile browser rechecks passed on the same deployed build. [Public workshop](https://intentforge.danielb292749.workers.dev) · [Hosted evidence](docs/HOSTED_VERIFICATION.md)

On December 4, a clean checkout of patch source `e83e758` passed 60 deterministic tests and eight Chromium workflows. The public workshop passed the stale-quote, optional-field and accepted-decision source checks. The full frozen evaluator can now resume all 56 trials across UTC resets. Eight have live observations, including four newly measured validation failures. [December 4 verification](docs/HOSTED_VERIFICATION.md#december-4-patch-verification) · [Frozen scores](eval/LIVE.md)

The original release candidate includes the offline proof sheet, captioned recording and measured evaluation. The evaluation identifies application revision `2348cfc0c407e2a9a0713eeeac865cd6d4e95a7b`. The original `v1.0.0-rc.1` evidence package was recorded at `22d1bf13815b23c1d9f19a6c9ac4c958862b9e38`. [Release assets](https://github.com/danielbao11/IntentForge/releases/tag/v1.0.0-rc.1)

| Gate | Outcome and evidence |
| --- | --- |
| G0 environment | Passed locally and on the selected Workers Free account. The two-phase deployment verified a remote SQLite write/read and one reserved live structured response. |
| G1 kernel | Passed. Frozen fixtures, independent oracle, same-base checks, disjoint composition, typed rule results, alternative search and replayable redacted JSON. |
| G2 runtime | Passed locally. A hosted registration also preserved its original $25 quote through an idempotent retry. Paid/free allocation, per-tier waitlist, immutable quotes, optional field proposal, old/new registration answers and restore verified. |
| G3 authority | Local checks cover scoped sessions, atomic acceptance, stale approvals, idempotent retry and ordered replay. Later regressions verified that superseded replies remain historical, and changed sources require a new review. Hosted checks observed one row after retry, ordered replay and invalidation of a stale approval. |
| G4 collaboration and AI | Verified on hosted v6. Each editor submitted a separate request on revision 1. Both live responses matched the requested change and cited source. Their individual $50 surpluses became a $50 shortfall together. Both were applied in one approved revision with a $27 ticket and a $6 surplus. Earlier v2–v5 failures remain documented. [Application observations](docs/HOSTED_VERIFICATION.md#final-v6-verification) |
| G5 interface | The design audit covers four widths, two composition studies, error states and keyboard navigation. A local injected-provider browser workflow also verified historical source quotations, an editable clarification reply and focus on mobile. [Visual evidence](docs/design/audit.md#live-interpretation-controls) |
| G6 evidence | The original benchmark records 33 unit/integration tests, six browser workflows, 426 inputs per structural comparison arm, eight changed-record approvals, four schedules across eight reopened rooms, and eight synthetic interpretation checks. A December 2 supplement covers 4/56 live arm–case trials, with 3/4 valid outputs and 2/4 matching the expected task outcome. [Paired trial results](eval/LIVE.md) |
| G7 release | Public workshop, captioned video, evidence PDF and offline archive available. The hosted browser checks passed. The private owner learning exercise and independent human usability review remain pending. |

## Reproduction evidence

The original release check cloned the private GitHub repository into an empty directory, installed from the lockfile using the local npm cache, and ran lint, strict TypeScript, production build, all tests, fixture replay, evaluation, six Chromium 151.0.7922.34 browser workflows and a Wrangler dry-run. This reproduction used local services and consumed zero provider quota.

A clean checkout of deployed source `ecdcb98aab3a524f891d112ee102e75e1df43df5` passed 58 of 58 deterministic tests, all seven browser workflows and a Wrangler deployment dry run. Chromium reported zero uncaught page exceptions. The deployed source also passed its original CI run, now retained in the private development history. The refreshed 93-second recording shows the curated workshop through a new $27 registration and decision-history inspection. [Current public verification workflow](https://github.com/danielbao11/IntentForge/actions/workflows/check.yml) · [Walkthrough](docs/demo/IntentForge-workshop.mp4)

## Current boundaries

The app assembles one supported fictional workshop from seeded knowledge. Generic application synthesis, arbitrary business rules and enterprise identity are outside the implemented scope. A room snapshot preserves discussions and sources. Event projection reconstructs accepted configuration, decisions and registration quotes. The current browser recovers lost room creation and invitation responses using the pending tab’s random bootstrap key. Older API clients can opt into that behavior. Authenticated room commands retain scoped, payload-bound retries. The local default omits the AI binding. The hosted configuration supports a fixed-model binding after account verification. The completed context comparison covers 28 synthetic requests in two input conditions. Later studies separately measure how the released interpreter handles pricing and other workshop requests. Accuracy on naturally occurring team requests, sustained load and independent human usability remain unmeasured. [Language study](eval/experiment/LANGUAGE-RESULTS-2026-12-06.md) · [Latest pricing evidence](eval/price-transfer-17/REPORT.md)
