# Engineering log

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
