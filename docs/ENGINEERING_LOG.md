# Engineering log

## Preserving the destination of a change

The earlier interpreter promoted a single booking price to a standing rate, interpreted complimentary supplies as seats, and changed a title when asked to edit a booking question. Revision 23.2 checks the proposed destination against the request. A room integration test reuses the two original incorrect model nominations with two distinct editor sessions. It verifies the refusal and unmodified accepted state. The signed source for a registration question now produces the requested optional dropdown.

On 180 valid requests, the released interpreter returned 11 exact drafts with the right source. Research revisions 23.1 and 23.2 each returned 12. The new version produced 5 wrong drafts in 300 cases, including 5 drafts on the 120 requests that needed clarification or exceeded the workshop’s scope. Revision 23.2 missed the predeclared release conditions. The public workshop continues to use interpreter 18.1. [Casewise comparison](../eval/source-intent-300/RESULTS.md) · [Offline reproduction](../eval/source-intent-300/REPRODUCTION.md) · [Printable evaluation](../docs/evidence/IntentForge-Workshop-Interpretation-23-2.pdf)

After that experiment, revision 23.3.1 stopped all five incorrect drafts when replayed against the original model replies. Across 5,736 disclosed cases it retained every previously exact result from 23.2. In a separate 64-case room diagnostic it kept all 13 previously exact valid drafts and stopped seven incorrect ones. These repairs use disclosed cases. The original fresh score still determines the release decision. [Historical replay](../eval/interpreter-followup-23-3/README.md) · [Room diagnostic](../eval/workshop-scope-probe/retrospective-23-3-1/README.md) · [Interpretation and recovery report](../docs/evidence/IntentForge-Interpretation-and-Recovery.pdf)

### Using the exact storage key on a registration question

If the agreed field is called “Pen repair level” and the source assigns the key `pen-repair`, deriving `pen-repair-level` from the label changes its identity. The opt-in reader can now preserve the literal key, label, ordered choices and source version. It saved all 10 previously missed valid definitions in one disclosed study and held all 10 protected requests. [Run a source-defined example](../docs/reviewer-request.md#try-a-signed-off-registration-question) · [Reproduce the original and repaired rooms](../eval/named-dropdown-20/retrospective-23-4-1/README.md)

On 40 new synthetic requests with the model disabled, neither 23.4 nor 23.4.1 automatically saved an exact field on the 20 valid requests. Both produced zero incorrect drafts on 20 controls. When given the contributor’s field and selected source, the structured editor saved all 20 valid changes on both versions. The organizer approved each change, a new attendee submitted an answer, and earlier quotes and answers survived reopening. These runs used synthetic contributor selections. [Independent comparison](../eval/named-dropdown-40/README.md) · [Contributor-selected fields](../eval/named-dropdown-40/supplemental/structured/README.md) · [Complete workshop review](../docs/evidence/IntentForge-Workshop-Final-Review.pdf)

Enabling the local Qwen model on those same 40 requests yielded zero exact proposals on the 19 previously provider-dependent valid cases. Each model reply was valid JSON. Four included the correct key, label and ordered options, but none supplied the complete operation with the required citation. The run used 26 physical local calls. [Actual model replies and recorded replay](../eval/named-dropdown-40/local-inference/README.md)

## Conditional capacity and contributor-sourced edits

The 144-request comparison showed a 52-person capacity draft even though its second operator was unconfirmed. In the next research revision, an unresolved staffing dependency leads to a clarification. A source can supply a value only for the workshop setting the contributor requested. A standalone attendee price or another workshop’s budget cannot establish a standing change here. Separately, the review thread was showing a price-recovery action for a free-seat count. A phone and desktop browser regression now exercise the corrected recovery actions.

On 144 supported edits in 240 new synthetic requests, interpreter 18.1 produced 5 exact, cited drafts, revision 23 produced 5, and revision 23.1 produced 5. Across 96 protected inputs, 23.1 proposed 2 edits. Its total number of incorrect proposals across all 240 inputs was 3. Revision 23.1 missed a release condition. The public workshop continues to use interpreter 18.1. [Original failure](../eval/source-intent-144/supplemental/MISS-ANALYSIS.md) · [Confirmation](../eval/source-intent-240/RESULTS.md) · [Screenshots](visual-qa/source-review/README.md)

## Retrospective repair after the 840-request comparison

After disclosure, the opt-in 22.3 interpreter recovered the standing $74.61 price and the exact `handle` dropdown key. It also stopped four edits to the wrong workshop setting. On the same 840 requests, exact supported drafts rose from 36 to 38 of 504 and wrong drafts fell from five to zero. Another 466 valid edits lacked an exact proposal. These cases informed the repair. Its performance on new requests has not been measured. The default automatic interpreter in this research checkout remains 22.2, and the public Worker runs 18.1. [Reproduce the correction](../eval/interpreter-remediation-22-3/README.md) · [Reopened price records](../eval/price-chooser-840-followup/README.md)

## The 840-request replication

On the earlier 720 disclosed requests, the same repair recovered four lost capacity decisions and removed the 34 incorrect drafts made by revision 22.1. It produced 65/432 exact valid edits there. Those cases informed the repair. On 504 supported edits in 840 fresh synthetic requests, the shipped interpreter 18.1 produced 36 exact proposals with the authorized source. Research revision 22.2 produced 36. Wrong drafts across all 840 requests went from 9 to 5. It gained 1 correct valid edit and lost 1 previously exact response. It introduced 0 new or changed wrong drafts. It proposed edits on 4 of 336 protected controls. Revision 22.2 missed the preregistered release conditions. The public workshop continues to use v1.1.4 with interpreter 18.1. [Paired results](../eval/interpreter-transfer-840/RESULTS.md) · [Inspect the misses](../eval/interpreter-transfer-840/DIAGNOSIS.md) · [Replay the observations](../eval/interpreter-transfer-840/REPRODUCE.md)

## A failed cost request and a time-limited ticket price

A contributor had a $683.42 expense update in a named document. After an invalid model response, the earlier interface offered another attempt or a ticket-price action. The browser regression reproduced the missing field-and-value action. The revised discussion opens a structured edit with the original request and document in view. The contributor enters the value and selects a complete passage. The room validates that quotation against the reviewed source version. In the browser test, the draft projected $116.58 to spare and the accepted expense stayed at $650. [Authority test](../tests/server-contributor-citation.test.ts) · [Visual review at four sizes](visual-qa/structured-recovery) · [SQLite verification](../eval/structured-recovery-314)

A separate check found that the proposed interpreter stored “$37 on Mondays” as the standing price. Revision 22 did the same for all three time-limited requests in the diagnostic. We withdrew it before collecting the prospective cases. Revision 22.1 checks when a setting applies, including in named documents. It declined all three time-limited settings and retained both standing changes in the ordinary room. The original 22 source, controls and zero-collection record remain in the study. [Amendment](../eval/interpreter-transfer-720/AMENDMENT.md) · [Runtime controls and archived results](../eval/interpreter-remediation-22-1)

## Correcting proposal scope and identity after the 600-case study

An issued capacity decision could be discarded as tentative. A nominated dropdown could use a derived key even when the contributor specified its storage key. An unquoted workshop title could absorb the venue. Other wrong drafts had the right literal but would edit a different destination, such as this room instead of a partner’s form. Revision 21.3 checks the requested destination, respects issued capacity evidence and explicit field identity, and asks about an ambiguous title boundary. Replay with the saved responses recovered seven exact supported edits and eliminated all 13 incorrect drafts. [Corrections and offline verification](../eval/interpreter-remediation-21-3) · [Original study](../eval/interpreter-confirmation-600/RESULTS.md)

## Fresh 600-case confirmation

All 1,200 outcomes were collected and replayed. The candidate gained 11 valid prices, lost five previously exact capacity decisions and retained ten wrong drafts on protected controls. The net gain was six valid proposals. Two independent grading programs agreed on withholding the release. [Full results](../eval/interpreter-confirmation-600/RESULTS.md) · [Release decision](../eval/interpreter-confirmation-600/release-decision.json) · [Human price confirmation](../eval/price-choice-recovery/FRESH-METHOD.md)

## Research revision 21.2

The combined research build uses content from commit `147ea69defffa7fcd4edef3c3c9d9bf0a32164ac`. It repaired the five incorrect drafts observed in the separate 24-case SQLite scope test. The old outcomes remain available. The same test still produced six exact results from twelve valid requests after correction. [Original diagnostic](../eval/interpreter-scope-24) · [Corrected replay](../eval/interpreter-remediation-21-2)

## Research revision 21.1

The public application still runs v1.1.4. This checkout includes a post-study interpreter correction, explicit price selection and proposal revision fixes. The 480-case corrective replay uses disclosed inputs. A smaller independent diagnostic uses supplied nominations. Both approaches leave hosted generalization unmeasured. [Corrective replay](../eval/interpreter-remediation-21-1) · [Explicit-price results](../eval/price-choice-recovery)

## Interpreter 21 verification

On 480 synthetic workshop requests, interpreter 21 produced the exact edit and a valid citation for 23/288 valid requests, compared with 20/288 for released interpreter 18.1. The candidate lost 2 previously correct responses and produced 0 newly wrong proposals. Across all 480 requests the two versions produced 16 and 10 incorrect proposals. The release criteria were not met. Version 18.1 remains deployed. [480-case paired study](../eval/interpreter-resolution-480/RESULTS.md) · [Casewise miss diagnosis](../eval/interpreter-resolution-480/valid-miss-diagnosis.json) · [420-case interrupted collection and repeat](../eval/interpreter-resolution-420/recovery/RESULTS.md) · [360-case study](../eval/interpreter-resolution-360/RESULTS.md) · [300-case study](../eval/interpreter-resolution-300/RESULTS.md)

## Missing ticket-price citations · December 7, 2026

On 240 fresh synthetic requests, the released 18.1 interpreter returned the exact edit and citation on 27/144 valid requests. The 18.2 candidate returned 27/144. Both versions made the same incorrect proposal on one case. The candidate introduced zero new wrong proposals and preserved every previously correct outcome. The candidate missed the preregistered release criteria. Version 18.1 remains the production interpreter. [240-request comparison, failures and replay](../eval/interpreter-citation-240/RESULTS.md)

## Interpreter release v1.1.4 · December 7, 2026

On 200 fresh synthetic workshop requests (120 valid, 80 controls), interpreter 18.1 produced the exact requested change with the right citation on 14/120 valid requests, compared with 13/120 for the released 17.2.1 interpreter. It retained 1 identical incorrect proposal from the prior version. No newly wrong proposals appeared, and it retained every previously exact result. The model fallback used local Qwen. These rates apply to this set and model. [Preregistered confirmation](../eval/interpreter-confirmation-200/RESULTS.md) · [Retained unsuccessful experiment](../eval/interpreter-holdout-160/RESULTS.md)

### December 7 · Guarding the unit of admission

On separately frozen sets, two candidate interpreters returned more correctly grounded changes and also introduced wrong proposals. Their patches and local Qwen replies are retained for replay. A synthetic, well-formed legacy reply also exposed an existing scope-check defect. The 17.2.1 guard checks recognized payment-collection and companion-ticket requests before inference. A separate preflight preserves one already-accepted allocation request with its author and rule context, returning the current count with no proposed edit. [Both comparisons](../eval/citation-followup/REPORT.md) · [Guard regressions](../tests/server-cent-transport.test.ts)

A contributor entering a new request in the available live composer previously needed a model attempt or a switch to the structured editor to reach the manual price chooser. The composer now exposes the original currency passages before inference for a directly quoted ticket request. A fresh browser regression tried two amounts, verified neither was selected, amended the draft, returned to the request and submitted one pending human proposal. The accepted state and reservations stayed unchanged. The published recording retains its v1.1.2 capture, while the fallback download, evaluation, PDF and offline package use v1.1.3 release URLs. [Browser checks](../tests/browser-price-confirmation.mjs) · [Release package](RELEASE.md#reviewer-release-v113)

### December 7 · Final reviewer release

The public PDF entry point and the demo download led to earlier releases. The production build now serves the release evaluation, and the film, caption track, evidence link and fallback download all name the same release. A fourth seek in the playback test checks the final evidence cue. The dependency audit identified seven affected development tools or transitive packages. After updating the build tool and Cloudflare CLI, the Worker integration harness needed the emulator’s official v4-options adapter. Its transaction, replay and lifecycle assertions still run. [Release checklist](RELEASE.md#reviewer-release-v112)

### December 7 · Verifying the witness a reviewer actually selected

The npm script passed the flagship path before the caller’s arguments. A request for the four-booking fixture printed the flagship’s −$50, even when the caller supplied a nonexistent file. Moving the default into the CLI and validating its arguments made the same command compute −$2 and made missing or inconsistent files fail. The original Node entry point already handled a supplied path. Two npm-level tests exercise the handoff an engineer actually uses. [Implementation](../eval/replay.mjs) · [Tests](../eval/replay.test.mjs)

### December 7 UTC · When the model has the right number

All 16 actionable misses from the previous 48-request reserve had the expected individual price in the saved model reply. The application still asked the contributor to supply a price. The common failure was deciding whether the quoted amount really governed a future registration. A general heading, an earlier rate or money paid for supplies could obscure the instruction and the named document. Revision 17 checks which request clause changes a future registration, resolves the designated source, and requires a matching amount and individual-admission unit. Tests cover a continuing registration price next to an old price, a competing amount, a wrong authority, ambiguous sources and a whole-party tariff. [Pricing tests](../tests/server-price-language.test.ts) · [Scope tests](../tests/server-price-scope.test.ts)

Four more reserve misses involved checkout capabilities outside the single-ticket model. Revision 17 recognizes those requests before reserving a model call. Offline replay across eight earlier studies recovered all twenty misses, preserved the other 456 exact outcomes, and passed 30 adjacent controls and 156 generated transformations. The setup uses saved Cloudflare replies for historical examples and simulated replies for the controls. [Archived replay](../eval/price-grounding-reserve/results/post-study-17.json) · [Checkout tests](../tests/server-checkout-scope.test.ts)

The public binding had also returned HTTP 429 for an individual price even though the UTC-day dashboard meter was below the daily allowance. Read-only analytics identified three nearby code-4006 events. Revision 17 can preserve a recognized numeric error code and give the contributor a more precise recovery message. The wider window, exact observed counts and limits of the diagnosis are published separately. [Provider investigation](WORKERS_AI_429.md) · [Failure handling](../tests/server-binding-reply.test.ts)

### December 7 UTC · A correct amount can have the wrong unit

On the 120 newly frozen requests, the revision 17 decoder scored 55/120 under the simulated responses, two better than the previous release. It turned a shared household ticket and a whole-team total into individual ticket-price proposals. The citations contained the actual amounts. The fault lay in treating a shared entitlement as a price for one registration. The separate native local-model comparison produced 21/120 exact outcomes in both versions. All 120 calls completed. Neither decoder produced a correct, cited proposal on the 80 actionable requests in that condition. [Transfer report](../eval/price-transfer-17/REPORT.md) · [Local model receipts](../eval/price-transfer-17/results/local-receipts.ndjson)

Revision 17.1 checks the unit of sale at proposal interpretation and source confirmation. It asks how many people the rate covers when the wording is ambiguous and declines an explicit shared price. A contributor may still propose a separate amount as the new price for one person. The two incorrect fixture proposals disappeared on replay. The resulting scores were 57/120 on the fixture and 23/120 on saved local replies. The other 476 archived cases and 186 synthetic controls also passed. These gains describe a repair tested on known inputs. [Unit tests](../tests/server-ticket-unit.test.ts) · [Controlled replay](../eval/price-transfer-17/results/post-study-17.1-controlled.json) · [Historical controls](../eval/price-grounding-reserve/results/post-study-17.1.json)

### December 7 UTC · An integer can be a correctly cited ticket price

The local model often returned an integer value under the workshop setting name, for example `["priceCents",5773,"P3"]`. The passage protocol expected a copied dollar literal. Revision 17.2 accepts this form only when one edit cites a single passage with one complete, matching USD amount and that source establishes the intended charge for one future registration. A wrong source, a partial amount, ambiguous units or an unrelated operation still prevents a proposal. The revision also distinguishes “whether the attendee is a member of a team or works solo” from uncertainty over whether a ticket admits one person or a team. [Adapter](../server/cited-cent-edit.ts) · [Qualification and refusal tests](../tests/server-cent-transport.test.ts)

Replaying the already-seen 120 Qwen replies raised the score from 23 to 32 and correctly cited prices from zero to nine out of 80. On a separately frozen set of 64 new requests the gain was smaller, from 12 to 16 exact outcomes. Revision 17.2 recovered three document prices out of 20 and one clarification, and still missed every price stated directly. Both versions avoided incorrect proposals on that set. Replaying the eight older studies found identical outcomes on all 476 requests. [Post-hoc local comparison](../eval/price-transfer-17/results/post-study-17.2-local.json) · [Fresh 64-request study](../eval/price-transport-17-2/REPORT.md) · [Archived comparison](../eval/price-grounding-reserve/results/post-study-17.2.json)

The existing public room rejected a ninth unarchived document with HTTP 429 `room_full`. That response came from the room's document limit. Updating the existing workshop listing preserved its old version and allowed a contributor to select $39.06 from the amended text. After approval the next attendee received that price and the five earlier quotes survived. This hosted confirmation and the three scope refusals used zero model attempts. [Hosted 17.2 observations](evidence/v17-2-hosted.json)

### December 6 · A model reply repeats the old ticket price

A contributor asked for the ticket price on a printed workshop listing. The listing said $24.18 per visitor, materials included. The model returned the existing $25 ticket from the workshop brief. The same thing happened with an $11.67 admission rate on a narrow paper strip. Revision 16 can correct this specific mistake when the request designates one source and the entire source consists of an explicit individual rate and an optional heading. The resulting draft explains that the model repeated the old price and shows the passage that supplied the replacement. A staff restriction, another tariff, or an unrecognized sentence prevents automatic recovery. [Recorded replies](../eval/price-grounding/results/receipts.ndjson) · [Regression tests](../tests/server-price-scope.test.ts)

Another failure appeared when an amount in cents was followed by “for one.” A check for multi-ticket offers read the end of “$39.22 for one paid reservation” as a count. The parser now verifies the complete currency token before evaluating group size. It also checks the old accepted price when a contributor asks for a replacement. These fixes, together with explicit handling of deferred and unsupported transactions, brought replay of revision 15's original 120 replies from 78 to 120 exact outcomes. [Price parsing](../server/price-assignment.ts) · [Request boundaries](../tests/server-price-boundary.test.ts)

In the subsequent 48-request reserve, revision 16 gained one case by finding the approved entry-stamp amount. Both revisions still mishandled the same team price. Correctly recognizing the currency and citation left the crucial unit unresolved. Both would have sent a $72.31 individual-ticket draft to review even though the source described the whole team. The research runner did not approve or apply that proposal. When revision 16.1 processed the same reply, it returned an unsupported result without a ticket-price operation. The change corrected that single case and left 16 actionable requests awaiting clarification. [Fresh reserve and counterexample](../eval/price-grounding-reserve/REPORT.md)

The public 16.1 Worker contacted the provider before checking that it could only sell tickets one person at a time. When the binding failed, even the explicit group request returned a provider error. Both smoke attempts retained their failure classification and produced zero model-generated price edits. The human quotation workflow still applied the individual $24.18 price and preserved the four older ticket quotes. [16.1 hosted observations](evidence/v16-1-hosted.json)

Revision 16.2 checks this explicit group sale before reserving inference. When production received the same request, the room recorded `unsupported_scope`, zero model attempts and no ticket-price operation. An ordinary individual-ticket request did reach the provider and returned HTTP 429. The improved failure diagnostic recorded `rate_limited` and kept the room at revision 5. [16.2 hosted observations](evidence/v16-2-hosted.json)

### December 6 · Charging the rate from the sign

The last price study often returned the requested amount from the model, then lost it during server validation. The $22.66 ticket handout and the supply invoice are a reproducible example. Revision 15 checks which source the instruction designates, what the figure buys and whether it applies to one new registration. It also handles provider encodings of a complete optional dropdown and an approved expense from a named receipt. Historical references remain pinned to their original versions. [Archived comparisons](../eval/price-grounding/REPORT.md) · [Field and expense regressions](../tests/server-workshop-fields.test.ts)

When a request hit the quota, the server saved its proposal but the client discarded its ID. The contributor can now pick an exact quoted USD amount and passage, revisit a source changed during review, and create a linked human proposal. In Chromium the new workflow retried a lost reply, accepted the new price and registered a $32.74 ticket alongside the original $25 quote. [Mobile review](design/screens/manual-price-confirmation-mobile.png) · [Browser test](../tests/browser-price-confirmation.mjs)

In the new 120-request study, the model included the expected price in 78/80 actionable responses. Revision 15 turned 47 into correctly cited proposals and withheld 31 despite the amount being present. It also handled 18/20 ambiguous requests and 13/20 unsupported operations, for 78/120 exact outcomes overall. Publishing those 42 misses preserves the distinction between choosing the right amount, validating its meaning and giving a useful refusal. The separate production smoke test followed a $32.74 source-linked draft through approval and registration at the new quote. [Fresh study](../eval/price-grounding/REPORT.md) · [Failure ledger](../eval/price-grounding/results/diagnosis.json) · [Hosted release](RELEASE.md#released-interpreter-v15)

### December 6 · Which document sets the admission price?

The $22.66 handout and $154 supplies invoice exposed two different decisions. A reference to the invoice explained a cost. The request selected the handout to price future tickets. The previous server treated both references as possible instructions. The revised server follows the operative request, resolves the chosen versioned document and checks the cited monetary token. A room-level test uses opaque document IDs, approves the resulting proposal, changes the handout and verifies that applying the old approval returns HTTP 409. [Room tests](../tests/server-ai.test.ts)

The first candidate recovered all twelve observed price misses. Before any fresh calls, separate synthetic checks found two inherited wrong proposals. A rate for a pair of attendees was interpreted as a single-ticket rate. A missing signed note was silently replaced with a background handout. Both are now covered by executable examples. The larger frozen study and the replay of 200 previously disclosed requests use separate denominators. [108-request pricing study](../eval/price-expansion/REPORT.md) · [Additional development checks](../eval/price-expansion/adjacent.mjs)

### December 6 · Why the interpreter asked for a price it already had

The original five failures contained the correct price in the model response. The server could reject the number when a request mentioned a past quote or an invoice, or when the quoted instruction and amount came from different sources. A first repair recovered all five examples, then tied the prior decoder at 2/36 actionable prices in a new test. Both the gain and the loss from that repair are archived. [First study](../eval/pricing/REPORT.md)

Revision 13 checks the role of the amount in its cited passage and whether the request actually asks to change the future paid ticket price. On another 72 frozen cases the model supplied the exact amount for all 48 actionable requests. The revised server produced 36 correct, cited proposals. Its predecessor produced three from the same replies. The $22.66 handout case regressed when the organizer also mentioned a $154 supplies invoice. All 12 actionable misses and seven missed unsupported classifications remain in the public ledger. [Confirmation](../eval/price-confirmation/REPORT.md)

### December 6 · Price grounding, dropdowns and existing controls

Revision 10 missed three known requests despite returning the right prospective price and dropdown choices in two raw replies. Revision 11 recovered all three on the original bytes. The separate 40-request test exposed the limit of that repair. The decoder accepted the new Press size dropdown and correctly explained two unsupported form changes, yet it missed the exact $7.50 on a new booking request. Both versions scored 13/16 on the broader workflow cases. The study records every failed output and keeps the earlier measurements intact. [Cases, changes and evidence](../eval/generalization/REPORT.md)

The December 5 local design review reproduced and corrected the missing request-to-setting link, the phone comparison path, retained quota errors and unclear source/revision recovery. It also caught an expense that wrapped mid-number despite a passing page-width check. [Before and after evidence](design/review/README.md)

This log describes the original development and validation runs, including work before the first public release snapshot. The original development history and its workflow runs are private. [Measured source and data](SOURCE_REVISIONS.md)

| Stage | Observation | Change and recheck |
| --- | --- | --- |
| Environment | The project started in an empty workspace. Node 24, npm, Chromium and ffmpeg were available. Wrangler reported no authenticated account. | Confirmed the documented Free service path, then used SQLite locally. Ran the actual Worker adapter in local workerd with storage, an authenticated socket notification, and replay. Remote storage and model attempts remained at zero. |
| Evaluation freeze | A budget example alone would measure only the favorable demonstration. | Added 26 authored cases, four fixed generated seeds and the development/holdout interpretation manifest in the original development history before the engine implementation. |
| Engine | A consumer could mutate a returned witness expression and affect a subsequent evaluation. | Detached diagnostic expression data and froze returned evidence. Added a regression test that mutates one result before checking another. |
| Authority | A syntactically valid proposal result could arrive after the editor's invitation-derived session had been revoked. | Rechecked authority and versions on completion. The draft retains provenance and cannot be treated as current work. |
| Interpretation | The validator accepted script-shaped text in a display label. | Tightened bounded text validation and tested the model ingress. React renders source text as text. |
| Canonicalization | Three selected requests could produce a different resolution digest when clicked in reverse order. | Sorted IDs before combining the alternative operation. Both permutations now return the same candidate and evidence digests. |
| Browser | Earlier browser acceptance checks read a field immediately after initiating an asynchronous preview. | Waited for the real field and server response, then checked the submitted value after a reload. |
| Browser durability | A post-commit 500 could discard the client's retry key. A form restoration also hid an answer retained by the database. | Persisted scoped pending key bindings in session storage and retained them through ambiguous responses. Rendered historical field labels using the record's creation revision. End-to-end checks exercise both cases. |
| Visual review | The tablet proof trigger fell below the form, and the request thread repeated clarification text. | Moved the trigger and clarified the thread. Reviewed responsive screenshots and the walkthrough after the edits. |

The frozen benchmark was developed in the same project as the implementation it tests. Independent user validation remains pending. The dated entries identify which checks exercised live inference and public hosting.

## Final verification

A fresh private GitHub clone at `2348cfc` passed the full deterministic and browser runs using pinned dependencies. The final model adapter sends a bounded malformed candidate as untrusted repair data and rejects a semantic change in the repair. Invalid citations and rejected authority fields stop after one injected attempt. The interpretation regression tests consumed zero live calls.

The first recorded walkthrough established pacing. A second capture ran the final application revision. ffprobe measured 93.000 seconds and one H.264 video stream. Captions occupy a separate band below the captured browser viewport. The private walkthrough and standalone HTML proof sheet were checked from disk with no HTTP requests.

## Hosted release on December 2, 2026

After the local benchmark was archived, the owner authorized publication. The release audit covered all 14 commits through the candidate tag, its media and the GitHub artifact inventory. The public release includes the PDF, MP4 and offline proof sheet.

Cloudflare identified Workers Free as the selected account's current plan. The first deployment verified public room creation, one persisted registration after retry and ordered event replay. The second enabled the fixed Workers AI model. A single physical attempt yielded a valid source-linked proposal in 2,035 ms and preserved the accepted head. The hosted browser check then reproduced the $2 stale shortfall in separate sessions without consuming inference quota. [Hosted verification](HOSTED_VERIFICATION.md)

Source revision `4f3671c` added a private service binding for the two preselected frozen holdout cases. All four scheduled attempts for that day's fixed evaluator ran. The ambiguous allocation prompted clarification in both arms. On the expense case the shared-brief response failed field validation, while the request-only arm asked for the missing estimate. The archived responses support offline rescoring of the two matched outcomes and two misses. [Trial records and failure analysis](../eval/LIVE.md)

## Independent live requests and exact amounts

Two fictional editors used separate sessions to submit new live requests on the same accepted revision. Under the v2 prompt, Maya’s operation and citation matched. Leo’s citation matched the $750 expense source, but the operation failed the expected target-and-value check. The check stopped before any comparison or acceptance. Its historical receipt records the discrepancy without the actual erroneous operation. [Hosted observations](HOSTED_VERIFICATION.md)

Production prompt v3 lets the model copy a complete dollar literal from a cited source. The server converts its digits to integer cents, checks each explicit target and amount in the request, and sends a mismatch back for clarification. One injected-provider regression returned 750 cents for a $750 request. The stored clarification had no executable operations. The editor then expressly revised the request, the corrected proposal carried 75,000 cents, and combining it with another editor’s proposal produced the $50 shortfall. That regression uses synthetic responses. The archived v2 prompt, trial rows and evaluation PDFs retain their original evidence. [Money interpretation contract](../server/api.md#dollar-amounts-in-live-requests)

The hosted v3 repeat produced the correct 75,000-cent proposal from Leo’s session. Maya’s submission failed model-output validation. The operator preserved both results and stopped before comparing or accepting them. The earlier v2 allocation success took place in a different room.

The v4 attempt requested provider-side schema enforcement and returned a provider error on the first request. V5 restored JSON-object mode, the 200-estimated-neuron reservation and server-side operation validation. The provider returned both responses in a fresh room. The field validator rejected the access request response, and the executable-markup check rejected the expense response. Neither produced an executable proposal. That run stopped before comparing or accepting a pair. The frozen v2 trial scores are unchanged. [Versioned application results](HOSTED_VERIFICATION.md#two-editors-submitting-live-application-requests)

For v6, the server prepares a bounded interpretation for an explicit supported numeric request when the selected source contains a matching passage. The live model chooses an interpretation identifier, asks for clarification or declines. The server checks the selection before creating a pending proposal. In production, two independent editors received grounded proposals against revision 1 with one attempt each. The pair produced a $50 shortfall, and a simulated organizer explicitly approved the $27 alternative. Revision 2 incorporated both original live proposals and preserved the earlier price decision. One clean checkout of the deployed commit passed all 58 deterministic tests, seven browser workflows and a Wrangler dry run. [Final hosted check](HOSTED_VERIFICATION.md#final-v6-verification) · [Current public verification workflow](https://github.com/danielbao11/IntentForge/actions/workflows/check.yml)

The browser now opens the exact quoted passage at its cited version. Suggested replies open an editable draft, where an explicit submission creates the revision. A keyboard check initially placed focus on the close button. The corrected flow focuses the editable reply and exposes a source label. If a cited source has changed, the thread directs the reviewer to read its current wording in a new proposal. [Rendered desktop and mobile checks](design/audit.md#live-interpretation-controls)

When two revisions of a request were in flight, a late interpretation could remain eligible for review after a sibling had replaced it. The room now records the winning successor, closes competing branches and preserves a late reply and its citations in history. Tests held two provider replies open, completed them in reverse order and verified that preview and refresh rejected the closed branch. Additional checks covered a rejected parent, acceptance while inference was running, changed discussion or registration evidence, and ambiguous branches persisted by an older version. Refreshing an unchanged live interpretation creates a human-authored structured proposal. Changing its cited source requires an explicit revision. The checked server revision `3e8d910` passed 46 of 46 deterministic tests. Seven local browser workflows passed with zero page errors.

The refreshed walkthrough follows the curated requests through the $50 shortfall, the organizer’s explicit $27 replacement, a registration at that quote and the decision history. Its captions identify the source of the requests. The H.264 recording measures 93.000 seconds at 1440 × 994 including the caption area. [Recording](demo/IntentForge-workshop.mp4) · [Captions](demo/workshop.vtt)

The optional experience question now has its own history. A reviewer can follow the request that introduced the field and the restoration that later removed it, starting from an attendee’s historical answer. A local Chromium run retained the recorded **Advanced** answer after removal. Visual review found the two links looked like one action, so they now occupy separate lines. [Field history capture](design/screens/experience-field-history.png)

The release verification passed and GitHub flagged two action definitions for a deprecated JavaScript runtime. The workflow now pins the official Node 24 checkout and setup actions by commit. It skips package caching and requires only repository read access.

## December 4 recheck

A reviewer could edit the brief and then see newer wording when inspecting a previously accepted decision. The source panel now resolves the document version at adoption. Replacement decisions keep their own rationale. The regression includes a later revision, reload and a legacy-room read. The public browser check passed.

At the 1200-pixel desktop breakpoint the side rails were too narrow. The revised layout gives the source list 248 pixels and the review pane 300 pixels at that width. Seven viewport checks exercised source inspection and authorized approval. [Screens and geometry](design/audit.md)

The original live comparison could collect four specific cases-and-conditions combinations. The operator can now collect all 56 in frozen order under the original daily cap. The coordinator stores durable receipts and recovers the four historical observations. A new operator session attempted the first two development requests in both conditions. All four failed validation. [Measured failures](../eval/LIVE.md)

## Release 1.0.2

The v6 interpreter could fall back to an unrestricted numeric proposal when only one of two mentioned values appeared in an independent note. Paired regressions cover ambiguity, the wrong quantity, a missing named citation, a truncated numeric quote and a contributor choosing an offered value. Production now preserves the choice and distinguishes the contributor's own request from independent evidence.

A delayed editor could submit a draft against a more recent source without noticing. The UI now keeps the original draft and shows the current text before resubmission. The room validates the pinned basis before storing the request or reserving inference. The first hosted network assertion flagged concurrent read-only preview conflicts. The trace and repeat are recorded with the original run.

The browser previously lost a bootstrap response after the room or invitation exchange committed. Durable admission and the original tab’s scoped recovery secret now recover the active session after reload. Consumed invitations remain one-time for other visitors, and revocation still applies.

The offline proof sheet previously validated a hidden price after switching modes. A redacted fixture with ten fields could reorder the ninth and tenth questions. A modified source-version input also passed the old replay scope. The regression suite covers all three fixes and still replays the published v1 fixtures. The frozen language scorer now rejects a claimed successful output with zero physical attempts. The measured provider files passed the stricter check with identical aggregate scores. [Technical verification](HOSTED_VERIFICATION.md#release-102-verification)

## Review of the v1.0.2 implementation

The review reproduced duplicate bookings, incorrect decision evidence and lost acknowledgements. The audit records each reproduction, its cause, the regression check and release limitations. [Evidence and reproduction commands](PRINCIPAL_ENGINEERING_REVIEW.md)

## Second review of the local implementation

The released comparison and the previously reviewed checkout had distinct failure modes. The follow-up records the observed failures at 1420791 and the corrected outcomes. [Findings and verification](SECOND_ENGINEERING_REVIEW.md)
