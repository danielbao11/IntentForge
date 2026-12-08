# Release checklist

## Interpreting a contributor’s workshop request

On 180 valid requests, the released interpreter returned 11 exact drafts with the right source. Research revisions 23.1 and 23.2 each returned 12. The new version produced 5 wrong drafts in 300 cases, including 5 drafts on the 120 requests that needed clarification or exceeded the workshop’s scope. Revision 23.2 missed the predeclared release conditions. The public workshop continues to use interpreter 18.1. [Casewise comparison](../eval/source-intent-300/RESULTS.md) · [Offline reproduction](../eval/source-intent-300/REPRODUCTION.md) · [Printable evaluation](../docs/evidence/IntentForge-Workshop-Interpretation-23-2.pdf)

After that experiment, revision 23.3.1 stopped all five incorrect drafts when replayed against the original model replies. Across 5,736 disclosed cases it retained every previously exact result from 23.2. In a separate 64-case room diagnostic it kept all 13 previously exact valid drafts and stopped seven incorrect ones. These repairs use disclosed cases. The original fresh score still determines the release decision. [Historical replay](../eval/interpreter-followup-23-3/README.md) · [Room diagnostic](../eval/workshop-scope-probe/retrospective-23-3-1/README.md) · [Interpretation and recovery report](../docs/evidence/IntentForge-Interpretation-and-Recovery.pdf)

### Using the exact storage key on a registration question

If the agreed field is called “Pen repair level” and the source assigns the key `pen-repair`, deriving `pen-repair-level` from the label changes its identity. The opt-in reader can now preserve the literal key, label, ordered choices and source version. It saved all 10 previously missed valid definitions in one disclosed study and held all 10 protected requests. [Run a source-defined example](../docs/reviewer-request.md#try-a-signed-off-registration-question) · [Reproduce the original and repaired rooms](../eval/named-dropdown-20/retrospective-23-4-1/README.md)

On 40 new synthetic requests with the model disabled, neither 23.4 nor 23.4.1 automatically saved an exact field on the 20 valid requests. Both produced zero incorrect drafts on 20 controls. When given the contributor’s field and selected source, the structured editor saved all 20 valid changes on both versions. The organizer approved each change, a new attendee submitted an answer, and earlier quotes and answers survived reopening. These runs used synthetic contributor selections. [Independent comparison](../eval/named-dropdown-40/README.md) · [Contributor-selected fields](../eval/named-dropdown-40/supplemental/structured/README.md) · [Complete workshop review](../docs/evidence/IntentForge-Workshop-Final-Review.pdf)

Enabling the local Qwen model on those same 40 requests yielded zero exact proposals on the 19 previously provider-dependent valid cases. Each model reply was valid JSON. Four included the correct key, label and ordered options, but none supplied the complete operation with the required citation. The run used 26 physical local calls. [Actual model replies and recorded replay](../eval/named-dropdown-40/local-inference/README.md)

## Final workshop-language comparison

On 144 supported edits in 240 new synthetic requests, interpreter 18.1 produced 5 exact, cited drafts, revision 23 produced 5, and revision 23.1 produced 5. Across 96 protected inputs, 23.1 proposed 2 edits. Its total number of incorrect proposals across all 240 inputs was 3. Revision 23.1 missed a release condition. The public workshop continues to use interpreter 18.1. [Casewise results](../eval/source-intent-240/RESULTS.md) · [Offline reproduction](../eval/source-intent-240/REPRODUCTION.md)

## Source-grounded workshop requests

On 96 supported edits among 144 new synthetic requests, the released interpreter produced 7 exact cited drafts, the previous research interpreter produced 7, and revision 23 produced 7. Revision 23 produced one incorrect draft across 144 requests and proposed changes on 1 of 48 protected controls. The fresh local model comparison missed the promotion thresholds. The public workshop continues to run v1.1.4 with interpreter 18.1. [Measured results](../eval/source-intent-144/RESULTS.md) · [Replay all three versions](../eval/source-intent-144/REPRODUCTION.md)

## Retrospective repair after the 840-request comparison

After disclosure, the opt-in 22.3 interpreter recovered the standing $74.61 price and the exact `handle` dropdown key. It also stopped four edits to the wrong workshop setting. On the same 840 requests, exact supported drafts rose from 36 to 38 of 504 and wrong drafts fell from five to zero. Another 466 valid edits lacked an exact proposal. These cases informed the repair. Its performance on new requests has not been measured. The default automatic interpreter in this research checkout remains 22.2, and the public Worker runs 18.1. [Reproduce the correction](../eval/interpreter-remediation-22-3/README.md) · [Reopened price records](../eval/price-chooser-840-followup/README.md)

## The 840-request replication

Revision 22.2 missed the preregistered release conditions. The public workshop continues to use v1.1.4 with interpreter 18.1. The two independent scorers agreed on all reported counts and the release decision. All 1,680 scheduled results replay from the saved local model replies. The 840 inputs represent 140 authored situations with six related variants each. [Paired results](../eval/interpreter-transfer-840/RESULTS.md) · [Inspect the misses](../eval/interpreter-transfer-840/DIAGNOSIS.md) · [Replay the observations](../eval/interpreter-transfer-840/REPRODUCE.md)

## The 720-request transfer study

On 720 new synthetic requests, interpreter 18.1 produced 58/432 valid changes with the right operation and source. Candidate 22.1 produced 54/432. It gained 0 valid results, lost 4 previously exact responses, and introduced 0 new or changed wrong drafts. It drafted an edit on 20/183 protected controls. It missed the prespecified conditions for promotion. The public workshop continues to use 18.1. [Machine-readable release decision](../eval/interpreter-transfer-720/release-decision.json)

The two public snapshots can be checked with `python3 -B eval/interpreter-transfer-720/verify-lock.py`. The offline replay, independent grading, and SQLite regressions run in CI. [Reproduction](../eval/interpreter-transfer-720/REPRODUCE.md) · [Archived controls](../eval/interpreter-remediation-22-1)

## Research checkout 21.3

The deployed release remains v1.1.4. The 600-case prospective comparison withheld 21.2. Its follow-up correction uses disclosed inputs. Verify that both original arms reproduce and inspect the development results with `python3 -B eval/interpreter-remediation-21-3/check.py` from a full checkout with Node 24. [Original release decision](../eval/interpreter-confirmation-600/release-decision.json) · [Correction evidence](../eval/interpreter-remediation-21-3)

## Fresh 600-case confirmation

All 1,200 outcomes were collected and replayed. The candidate gained 11 valid prices, lost five previously exact capacity decisions and retained ten wrong drafts on protected controls. The net gain was six valid proposals. Two independent grading programs agreed on withholding the release. [Full results](../eval/interpreter-confirmation-600/RESULTS.md) · [Release decision](../eval/interpreter-confirmation-600/release-decision.json) · [Human price confirmation](../eval/price-choice-recovery/FRESH-METHOD.md)

## Research revision 21.2

The combined research build uses content from commit `147ea69defffa7fcd4edef3c3c9d9bf0a32164ac`. It repaired the five incorrect drafts observed in the separate 24-case SQLite scope test. The old outcomes remain available. The same test still produced six exact results from twelve valid requests after correction. [Original diagnostic](../eval/interpreter-scope-24) · [Corrected replay](../eval/interpreter-remediation-21-2)

## Research revision 21.1

The public application still runs v1.1.4. This checkout includes a post-study interpreter correction, explicit price selection and proposal revision fixes. The 480-case corrective replay uses disclosed inputs. A smaller independent diagnostic uses supplied nominations. Both approaches leave hosted generalization unmeasured. [Corrective replay](../eval/interpreter-remediation-21-1) · [Explicit-price results](../eval/price-choice-recovery)

## Interpreter release v1.1.4 · December 7, 2026

On 200 fresh synthetic workshop requests (120 valid, 80 controls), interpreter 18.1 produced the exact requested change with the right citation on 14/120 valid requests, compared with 13/120 for the released 17.2.1 interpreter. It retained 1 identical incorrect proposal from the prior version. No newly wrong proposals appeared, and it retained every previously exact result. The model fallback used local Qwen. These rates apply to this set and model. [Preregistered confirmation](../eval/interpreter-confirmation-200/RESULTS.md) · [Retained unsuccessful experiment](../eval/interpreter-holdout-160/RESULTS.md)

## Reviewer release v1.1.3

The workshop retains the native 17.2 prompt and model transport. Guard revision 17.2.1 checks payment collection and multi-person ticket entitlement before dispatch. A new standalone request that specifies the accepted free-place count records an attributed clarification and consumes zero attempts. A contributor with a directly quoted ticket price can now choose a passage before inference. That selection creates a pending human proposal and preserves the original request. [API and guard contract](../server/api.md) · [Price selection in the browser](../tests/browser-price-confirmation.mjs)

Neither experimental interpreter met the release criterion on its freshly frozen synthetic set. Candidate 17.3 matched 21/40 compared with 6/40 for 17.2, with two additional wrong proposals. Candidate 17.4 matched 11/32 compared with 6/32, with one additional wrong proposal. The offline replay checks 144 outcomes and accounts for 118 physical local calls across both studies. [Evaluation](../eval/RELEASE.md) · [Case-level evidence and reproduction](../eval/citation-followup/REPORT.md)

The tagged release distributes the current PDF, standalone proof sheet, captions and MP4. The 93-second film and its 15 captions were captured from v1.1.2 and are mirrored unchanged. The live demo page links to the v1.1.3 evaluation. [Release assets](https://github.com/danielbao11/IntentForge/releases/tag/v1.1.3) · [Evaluation PDF](evidence/IntentForge-Evaluation-v1.1.3.pdf) · [CI workflow](https://github.com/danielbao11/IntentForge/actions/workflows/check.yml)

## Reviewer release v1.1.2

The signed-out workshop opens a fictional example with two attributed requests. Two isolated browser profiles exercised approval, live collaboration, a new form field, and persisted registrations. On a separate run four registrations at the old price invalidated the organizer’s approval and moved the candidate from +$6 to −$2. These checks used the same room and interpreter code as this package. The recording used a disposable local SQLite room and the real application. Captions identify the curated requests. The 93-second film ends on the link to the reproducible experiment. [Observed behavior](evidence/v1.1.2-reviewer-check.json) · [Walkthrough](https://intentforge.danielb292749.workers.dev/demo.html) · [v1.1.2 evaluation](https://github.com/danielbao11/IntentForge/blob/v1.1.2/eval/RELEASE.md)

The account dashboard showed Workers Free as the current $0 plan. Its rounded account-wide AI meter moved from 2.91k to 2.94k of 10k during the checks. Two separate requests reached the live provider and both replies failed schema or evidence validation. Neither created an edit. The guided workshop, source selection, human proposals and offline benchmark can all run without inference. [Cost and attempt evidence](evidence/v1.1.2-reviewer-check.json) · [Provider pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

The clean-checkout review found seven advisories in the previous development dependency tree. Updating the locked build and Worker test tools cleared the full audit. The deterministic suite passed 242 tests and the browser suite passed 30 workflows. The repository CI runs the type, formatting, build, SQLite Worker, browser and independent evaluation checks. The downloadable film, caption file, PDF and self-contained proof sheet are attached to the tagged release. [Release and artifact checksums](https://github.com/danielbao11/IntentForge/releases/tag/v1.1.2) · [CI for the tag](https://github.com/danielbao11/IntentForge/actions?query=branch%3Av1.1.2)

## Walkthrough and replay update · December 7, 2026

At 08:43 UTC Workers Free routed all traffic to version `2ea9db70-5168-4e71-a602-0679b8cf13ba` from source `73ce97c`. The captioned film now links to an interactive four-booking challenge and its engineering evidence. The workshop uses interpreter 17.2. The repository's replay command now checks the file supplied by the caller. Two new regression tests cover routing and error handling. The local suite passed 242/242. [Walkthrough](https://intentforge.danielb292749.workers.dev/demo.html) · [Witness CLI regressions](../eval/replay.test.mjs) · [Clarification scoring limits](../eval/price-transport-17-2/REPORT.md)

## Released interpreter v17.2

Cloudflare routed the existing Workers Free service to version `ea9f2d51-476f-4a10-a0ed-aeb2f66f6f2f` at 07:25:47 UTC on December 7, 2026. Source `ac6213e` passed 240 automated tests, 30 browser workflows, the emulated Worker and SQLite checks, demo playback, formatting, strict TypeScript and the production build. Revisions 17 and 17.1 were evaluated locally. The public deployment moved from 16.2 directly to 17.2. [Public workshop](https://intentforge.danielb292749.workers.dev/) · [Production receipt](evidence/v17-2-hosted.json) · [Signed-out app, proof sheet and demo](evidence/v17-2-signed-out.json)

The hosted room had reached its eight-document limit. A ninth source returned the application's HTTP 429 `room_full` without contacting the model. Updating the existing listing produced source version 2 and preserved version 1. The contributor selected “Paid place $39.06.” beside an unrelated $69 amount, and the organizer approved and applied the replacement price at configuration revision 6. The five preceding quotes remained $25, $32.08, $22.66, $32.74 and $24.18. The next registration received $39.06. Two previously disclosed shared-admission requests and a tiered-price request were rejected before inference. The binding remained configured and these hosted checks made zero model calls. [Hosted observations](evidence/v17-2-hosted.json)

A signed-out Chromium session reproduced the two individual $50 surpluses and the combined $50 gap. The captioned 93-second demo played and the standalone proof sheet changed a $6 surplus to a $2 shortfall after four earlier $25 bookings. [Public workshop](https://intentforge.danielb292749.workers.dev/) · [Walkthrough](https://intentforge.danielb292749.workers.dev/demo.html) · [Proof sheet](https://intentforge.danielb292749.workers.dev/guided.html)

A preregistered study of 64 new synthetic requests used 64 Qwen calls on the local machine. Revision 17.2 matched 16/64 expected outcomes and 3/40 actionable prices with the required quotation. Revision 17.1 matched 12/64 and 0/40 on the same responses. Neither generated an incorrect proposal. The 17.2 interpreter missed all 20 direct prices. On the earlier, already-disclosed 120 Qwen replies, the corresponding scores were 32/120 and 23/120, with nine and zero exact, cited prices among 80. The separate simulated-reply condition rose from 57/120 to 59/120 on that same historical set. [New 64-request comparison](../eval/price-transport-17-2/REPORT.md) · [Original 120-request results and follow-ups](../eval/price-transfer-17/REPORT.md)

All 476 archived requests returned identical interpretations under 17.1 and 17.2. The release also passed all 30 neighboring cases and 156 generated transformations. The 120-request Cloudflare condition made zero of 120 planned calls after read-only analytics showed earlier account-level allocation refusals. The account evidence does not establish a reset time. [Historical verification](../eval/price-grounding-reserve/results/post-study-17.2.json) · [429 investigation](WORKERS_AI_429.md)

## Released interpreter v16.2

Cloudflare routed 100% of the existing Workers Free service to version `33ee327c-5e69-484b-93b3-45d7ee353167` at 05:04:54 UTC on December 7, 2026 (December 6 Pacific). The deployed source was `9af912c`. The account meter showed 2.91k/10,000 neurons and the conservative upper-bound estimate before the checks was 3,574. [Hosted receipt](evidence/v16-2-hosted.json)

The public room recognized the $72.31 shared-admission request as outside its single-ticket pricing capability. It returned `unsupported_scope` from the deterministic scope check, with zero model attempts and zero proposed operations. A separate supported request for a $32.74 individual ticket made one physical attempt. The provider returned HTTP 429, recorded as `rate_limited`, and the app stored an error with no operations. The room stayed at configuration revision 5 with $25.00, $32.08, $22.66, $32.74 and $24.18 quotes. The 48 successful research calls described below ran separately on the frozen revision 16 study. [Production check](evidence/v16-2-hosted.json) · [Research receipts](../eval/price-grounding-reserve/results/receipts.ndjson)

The local release passed 218 automated tests, 30 browser workflows, the Worker integration tests, demo checks, formatting, strict TypeScript and the production build. Offline replay retained 428/428 correct outcomes on the earlier studies and 28/48 on the disclosed reserve, with zero incorrect proposals. [Post-study release replay](../eval/price-grounding-reserve/results/post-study-16.2.json)

## Released interpreter v16.1

At 04:59:51 UTC on December 7, 2026, Cloudflare routed all public traffic to version `132f3a7d-ba26-4069-8dc9-21c5837c1033`. Source `00e3238` corrected the shared-admission error found during the reserve study. On the same 48 saved provider replies, the score rose from 27/48 to 28/48 and the number of incorrect proposals fell from one to zero. The 16 withheld individual prices still required clarification. This replay consumed zero model calls. [Post-study results](../eval/price-grounding-reserve/results/post-study.json)

The hosted individual-price request returned `provider_error` after one model attempt. The contributor then selected the $24.18 rate from the workshop listing and submitted a human proposal. The organizer approved and applied it at configuration revision 5. A new attendee received $24.18, and the earlier quotes remained $25.00, $32.08, $22.66 and $32.74. A second hosted attempt, for the shared $72.31 group rate, also returned `provider_error` and zero operations. That observation could not establish whether the hosted interpreter would recognize the group rate. [Hosted observations](evidence/v16-1-hosted.json)

## Revision 16 reserve study

The independently frozen reserve contained 48 synthetic requests, including 16 direct prices, 16 document-backed prices, eight unresolved requests and eight unsupported operations. Revision 16 matched 27/48 expected outcomes. Revision 15 matched 26/48 on the same 48 physical model replies. The difference was one document-backed price. Both matched 8/16 direct prices and all eight unresolved requests. Document-backed prices rose from 7/16 to 8/16. Both correctly classified 3/8 unsupported operations. In `gr028`, both produced an incorrect individual ticket price from a $72.31 shared team admission. [Report and counterexample](../eval/price-grounding-reserve/REPORT.md) · [Saved scores](../eval/price-grounding-reserve/results/scores.json)

The 48 model calls used the capped research runner on Workers Free. Median provider latency was 1,132.5 ms, with zero repairs or provider errors. The token-based study estimate was 849 neurons. The separate archived replay at locked source `866f54a` matched 428/428 expected outcomes with zero model calls. [Reservation record](../eval/price-grounding-reserve/results/budget-audit.json) · [Archived comparison](../eval/price-grounding-reserve/results/regression.json)

## Released interpreter v15

Cloudflare routed 100% of the existing public Worker to version `5a4225a9-dbe0-47a9-a0c9-e625f0115127` at 02:24:22 UTC on December 7, 2026 (December 6 Pacific). The account dashboard showed Workers Free and an initial account-wide Workers AI meter of 0/10,000 neurons. Reading the existing fictional room after deployment returned interpreter revision 15, configuration revision 3 and the same $25.00, $32.08 and $22.66 ticket quotes. [Public workshop](https://intentforge.danielb292749.workers.dev/)

At 02:29:43 UTC, the hosted interpreter returned a pending $32.74 admission-price proposal with the blue sign as its source. A separate supplies slip quoted $43.25. One physical model call produced the draft. The organizer approved the replacement ticket-price decision and applied it at configuration revision 4. A new registration received the $32.74 quote alongside the three preserved earlier prices. [Redacted hosted observations](evidence/v15-hosted.json)

The public workshop, demo, repository and evaluation each returned HTTP 200 without authentication. The anonymous Chromium check played and sought through the 93-second demo, checked captions and verified the linked evaluation PDF. The proof sheet reproduced the combined $50 shortfall, the $6 surplus at $27 and the $2 shortfall after four bookings at $25. [Watch the demo](https://intentforge.danielb292749.workers.dev/demo.html) · [Open the evaluation PDF](https://intentforge.danielb292749.workers.dev/evaluation.pdf)

The separately capped research runner completed 120 fresh requests with 120 reserved physical calls, zero retries and zero provider errors. Revision 14 initiated 60 calls and revision 15 initiated 60. Both versions processed the same response for every request. Revision 15 matched 78/120 expected outcomes, including 47/80 correct prices with their required source quotation. Revision 14 matched 55/120, including 27/80 correct, cited prices. The run estimated 2,125 neurons from the reported tokens. All six pre-batch account checks showed Workers Free. After the 120 study calls and one separate hosted smoke call, the authenticated dashboard still displayed 0/10,000 neurons. The meter had yet to post the observed usage. [Study and limitations](../eval/price-grounding/REPORT.md) · [Reservation audit](../eval/price-grounding/results/budget-audit.json)

Source revision `12f70a9` passed type and formatting checks, the production build, 198 automated tests, 30 Chromium workflows, the local SQLite Worker tests and a hosted-bundle dry run. The served demo MP4 also matched the repository recording byte for byte in preflight. [Historical replay](../eval/price-grounding/results/regression.json) · [Synthetic study](../eval/price-grounding-metamorphic/REPORT.md)

## Released interpreter v14

Cloudflare routed 100% of the existing Workers Free service to version `30855be7-5e35-47b9-818c-5f7925d5d2e4` on 2026-12-06 at 13:25 UTC. A read of the older head-2 room confirmed its two original $25 quotes and persisted “Advanced” form answer. In a second workshop, the $22.66 handout and $154 supply invoice were present before deployment. The public inference route returned `quota_exhausted` with 0 physical attempts. A structured handout proposal then exercised preview, explicit approval and application. The next booking was quoted $22.66. The two earlier registrations kept their $25 and $32.08 quotes. [Public workshop](https://intentforge.danielb292749.workers.dev/) · [108-request pricing study](../eval/price-expansion/REPORT.md)

All 108 fresh requests went through the separately capped Workers Free research runner. Public limits remained in force. Additional cost was $0. Verification passed 183 automated tests, 29 Chromium workflows and local SQLite Worker integration checks. An anonymous visitor can replay the complete published response set with `npm run experiment`. [Study receipts](../eval/price-expansion/results/receipts.ndjson)

## Released interpreter v13

At 12:55 UTC on December 6, 2026, Cloudflare routed 100% of the existing public Worker to version `76119b2a-bf39-40dc-9b63-29ae387caf64`. The Workers Free deployment retained its existing SQLite objects, native AI binding and ordinary workshop budget. An existing room kept both $25 registration quotes and the optional answer “Advanced” at revision 2. [Public workshop](https://intentforge.danielb292749.workers.dev/)

A separate fictional workshop contained a $25 registration created before deployment. A structured $32.08 proposal went through preview, explicit replacement of the earlier price decision, approval and apply. Its next registration received $32.08 and the earlier quote remained $25. The first inference check supplied an empty source selection and received HTTP 422 before dispatch. With the workshop brief selected, the public route returned HTTP 429 `quota_exhausted` and recorded zero physical attempts. The 60 first-study and 72 confirmation responses were collected on the same verified Free account through a separately capped research runner. Additional cost was $0. [First study](../eval/pricing/REPORT.md) · [Confirmation](../eval/price-confirmation/REPORT.md)

Local verification passed 171 tests and 29 Chromium workflows. The SQLite Worker test reproduced the combined $50 shortfall and rejected the stale approval after four $25 registrations changed a modeled $6 surplus to a $2 shortfall. The offline command reproduces both price studies alongside all earlier evaluations. [Traceability](TRACEABILITY.md)

## Released interpreter v11

At 11:31 UTC on December 6, 2026, Cloudflare routed 100% of the public Worker to version `3a8a7290-b2dc-47d6-8bb8-6b94a201c2a5`. A read of an existing room confirmed interpreter revision 11, head 2, two original $25 quotes, and the saved optional answer “Advanced”. The release used the ordinary public AI limits and the existing SQLite Durable Objects. A separate private study used 40 calls on the verified Workers Free account. The deployment and checks incurred zero additional cost. [Public workshop](https://intentforge.danielb292749.workers.dev) · [Research results](../eval/generalization/REPORT.md)

Type checks, formatting, production build, 148 automated tests and 29 Chromium workflows passed locally. The emulated Worker rejected an approval whose $6 surplus became a $2 gap after four registrations and returned HTTP 409. The offline experiment replays all four language studies with no model access. [Traceability](TRACEABILITY.md)

## Released interpreter v10

On December 6 at 10:55 UTC, the existing Workers Free endpoint served version `ca717826-8025-4590-af56-7d96bd35bb76` at 100%. The deployed bundle used the ordinary public AI limits and existing SQLite Durable Objects. The continuity read returned the same two $25 registration quotes and the optional experience answer at revision 2. Local verification passed 136 tests and 29 Chromium workflows. The Worker integration suite also reproduced the $50 shortfall and invalidation of a $6 surplus after four earlier bookings. The private study invoked the real model through an operator binding. The post-deployment room read consumed no inference. [Evidence and limitations](../eval/transfer/REPORT.md)

## Completed frozen language schedule

The final collection recorded the last 18 slots under the separately authorized private evaluator policy. All 28 cases now have a receipt in each condition. Ordinary workshop limits remained 30 attempts and 6,000 estimated neurons per UTC day. The reproducibility command checks the original and intermediate cohorts before regenerating the final report and audit. [Final language results](../eval/experiment/LANGUAGE-RESULTS-2026-12-06.md) · [Final collection receipt](../eval/results/hosted-language-2026-12-06-completion-run.json)


## December 6 language collection

The time-limited private evaluator consumed 26 additional reservations. All 38 archived observations can be rescored offline, including invalid outputs and task mismatches. The next slot was refused before dispatch at the daily ceiling. Reproduce the case ledger, both language summaries and the dated supplement with `npm run experiment`. [Report supplement](../eval/experiment/LANGUAGE-SUPPLEMENT-2026-12-06.md) · [Quota controls](../tests/server-frozen-budget.test.ts) · [Durable stop receipt](../eval/results/hosted-language-2026-12-06-extension-run.json)


Daniel Bao set the product direction and constraints.

The release candidate is published as `v1.0.0-rc.1`. Its evaluation predates the hosted trials. The public tag includes edited release documentation. Download the [release-candidate program and evaluation data](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-22d1bf13815b.zip) to inspect the program and data selected from the original revision. The benchmark records its underlying application SHA separately. The stable release collects the updated report, 93-second MP4 and offline proof sheet. [Stable release](https://github.com/danielbao11/IntentForge/releases/tag/v1.0.0) · [Archived prerelease](https://github.com/danielbao11/IntentForge/releases/tag/v1.0.0-rc.1) · [Measured source and data](SOURCE_REVISIONS.md)

- [x] Freeze the case manifests before implementing the engine. Verify their hashes on every run.
- [x] Clone the private GitHub repository into a new directory. Install the lockfile, lint, typecheck, build, test, replay, run the benchmark and exercise six browser workflows.
- [x] Verify a transaction and a post-commit retry, separate capability sessions, historical terms after restore, and the stale four-quote case.
- [x] Verify the Worker bundle by dry-run and execute the SQLite/notification/replay smoke in local workerd.
- [x] Review screenshots and the corrected states at desktop, tablet and mobile dimensions. Inspect actual walkthrough frames and captions. Inspect the four archived evaluation pages and the added hosted results pages.
- [x] Check tracked paths, Git history and media for sensitive material. Include open-font licenses and document project contributions. Keep private interview preparation outside the repository.
- [x] Obtain the owner's authorization for public GitHub and Cloudflare publication. Audit the public Git history and media and publish the GitHub release.
- [x] Verify the prospective deployment account is on Workers Free.
- [x] Verify public assets, hosted room creation, durable registration, retry and ordered replay.
- [x] Verify Workers Free on the selected account and exercise one separately reserved real structured response from the fixed model. Record its source match, pending proposal, latency and provider-reported tokens.
- [x] Run the two selected holdout cases under both input conditions, preserve all four results including validation failure, and rescore the archived file offline. [December 2 supplement](../eval/LIVE.md)
- [x] Exercise the public app in desktop and narrow mobile browser views with a separate editor session, including the stale $27 approval. [Hosted verification](HOSTED_VERIFICATION.md)
- [x] Rebuild the deployed application revision from a clean checkout. Pass all 58 deterministic tests and seven browser workflows, re-score the frozen model results, run the offline benchmark, and dry-bundle the Worker. [Download measured program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-ecdcb98aab3a.zip)
- [x] In the same hosted room, verify independent editor sessions, two real source-backed interpretations on the same base, the combined shortfall and an explicitly approved $27 price decision. Both proposals applied together in the simulated organizer session. [Operational evidence](HOSTED_VERIFICATION.md)
- [ ] Complete the private owner walkthrough, run the benchmark, explain a failure, and make a tested change before claiming individual familiarity.

If the dynamic service is unavailable, the static proof sheet still evaluates its inputs. The reviewer package includes a self-contained HTML derivative; it can be regenerated with `node scripts/export-guided.mjs /path/to/proof.html` and opened directly from disk. The public workshop supplies the room service for registration, collaboration and budgeted interpretation. [Current status](../IMPLEMENTATION_STATUS.md)

## Patch 1.0.1

The application source passed a new lockfile installation, formatting, strict type checks, production build, 60 deterministic tests, eight Chromium workflows, counterexample replay, the 426-case structural comparison and an emulated Durable Object storage/socket replay. The designated account showed Workers Free. Public browsers then exercised the two flagship workflows and the new historical-source regression. The operator's four-attempt allowance produced four new measured failures. [Hosted verification](HOSTED_VERIFICATION.md#december-4-patch-verification) · [Frozen results](../eval/LIVE.md)

The new captioned recording was captured from the patch build. The updated report opens with current results before presenting the six archived pages. Regenerating the self-contained proof sheet from the patch produced byte-identical HTML to the licensed offline archive.

## Patch 1.0.2

A clean checkout of the deployed code passed formatting, type checks, build, all 72 deterministic tests, all 12 Chromium workflows, fixture replay, 426 synthetic comparisons per arm and a Worker dry build. Local workerd verified SQLite storage, ordered replay and socket notification. Independent Chromium sessions also verified post-commit response loss on both Node SQLite and workerd.

On the public service the v7 two-step clarification used two first attempts. All required workshop demonstrations passed. The first concurrent-draft run recorded and retained a background preview race. The repeat passed. The offline ZIP can be generated from the lockfile checkout with `python3 scripts/package-offline.py /tmp/IntentForge-Offline-Demo.zip`. The report has a credential-free build command. [Current verification](evidence/v1.0.2-verification.json) · [Report reproduction](../eval/publication/README.md)

## Engineering review following 1.0.2

The first review reproduced and fixed failures in booking retries, witness attribution, restore comparisons and interrupted interpretations. The 1.0.x release artifacts retain their original measurements. [Evidence and reproduction commands](PRINCIPAL_ENGINEERING_REVIEW.md)

## Release 1.1.0

For the standalone player regression, build the client, install Google Chrome and run `npm run test:demo`. A disposable HTTP server returns the full MP4 for every request. The check exercises native playback, seeks to three captioned decisions on desktop and phone layouts, counts downloads and verifies recovery after a failed media request.

The revised interface passed the four-viewport screen check, both main workflows and the difficult-state review. The walkthrough was captured from this release’s reviewed application in a disposable local room. Independent physical-device and screen-reader checks remain open. [Watch the walkthrough](https://intentforge.danielb292749.workers.dev/demo.html) · [Recording in the repository](design/review/video/IntentForge-workshop.mp4) · [Captions](design/review/video/workshop.vtt) · [Visual release evidence](design/review/README.md)

Local verification covered 94 engine and service tests, 29 Chromium workflows, 426 synthetic cases per comparison arm, and workerd checks for storage, alarms, replay, expiry and revocation. The reviewed interpreter is v8. The archived language trials and evaluation PDF retain their original versions, sample sizes and conclusions. [Findings and verification](SECOND_ENGINEERING_REVIEW.md) · [Frozen language results](../eval/LIVE.md) · [Evaluation PDF from v1.0.2](evidence/IntentForge-Evaluation-v1.0.2.pdf)


## December 6 private evaluation allowance

- [x] Confirm the existing Workers Free plan, model eligibility and remaining account allowance before dispatch.
- [x] Verify that the private collector and server agree on the authorized UTC day and debit every physical attempt against the existing 30-attempt and 6,000-estimated-neuron global counters.
- [x] Exercise expiry, competing reservations and workshop fallback at the exhausted budget. The automated workflow preserved an old $25 record and accepted a new experience-level answer after the refusal.
- [x] Verify storage continuity on rollout. The disposable hosted room retained its original $25 registration at revision 1. [Implementation and trial receipts](../eval/LIVE.md)

The completion run consumed 18 additional single attempts on Workers Free. All 56 scheduled observations are archived. The operator removed the dated election, verified the ordinary private plan, and read back the 18 new receipts from the restored deployment. [Final study](../eval/experiment/LANGUAGE-RESULTS-2026-12-06.md) · [Hosted verification](HOSTED_VERIFICATION.md#frozen-study-completion-and-restored-limits)

### Source-grounded interpreter verification

Revision 9 passed 126 deterministic checks, 29 Chromium workflows, the local Worker integration suite and independent replay of 48 fresh responses and the 56 original observations. On December 6 at 10:48 UTC the existing Workers Free deployment served version `4bfa39b5-100d-476a-9b2b-cd56b187c832` at 100%. The previously verified room still had its two original $25 quotes and the stored experience answer at revision 2. The public inference limits stayed at their ordinary values. [Fresh comparison](../eval/fresh/REPORT.md)
