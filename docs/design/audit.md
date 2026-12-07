# Workshop interface review

This is the release-era visual record. The local follow-up contains the revised allocation, consequence witness, four-viewport gallery and measured accessibility checks. [Current visual QA log](review/README.md)

The registration ticket carries the allocation itself. The blue area shows one mark per place for allocations through 80 places and a labeled proportional view for larger workshops. Two short labels give the exact free and paid counts. A dotted tear line separates the workshop title from the allocation. The form is a real registration surface. The review pane derives its ledger from the checked candidate and stored ticket quotes.

## Composition studies

Both HTML studies used the same 12-free-place request, $750 cost, $25 quote, registration form and $50 shortfall. Both were rendered in Chrome at 1440 × 900 and inspected at native size and side by side at one-third scale.

* [Study A](studies/study-a.webp) keeps the requests, preview and proof aligned across a single row. The reviewer can look from each author to the changed allocation and then to the arithmetic.
* [Study B](studies/study-b.webp) gives the ticket the opening position and moves the authors below the proof. At thumbnail size the causal relationship disappears. Study A became the implementation.

The art direction comes from admission tickets and an organizer’s running budget. The reference design contract sets the visual hierarchy, with IBM Plex Sans and self-hosted Plex Mono, neutral stock, navy actions and right-aligned amounts. Font licenses ship with the static assets.

## Browser inspection

The captured screens use the production build, a disposable local SQLite room and Chrome 158.0.8127.89 on macOS. Names, comments and registrations are fictional. The visual review compared screenshots from automated browser checks at the listed viewport sizes. Independent usability testing remains pending.

| Screen | Inspected behavior |
| --- | --- |
| [Accepted desktop](screens/accepted-1440x900.png) and [combined conflict](screens/conflict-1440x900.png) | The running form remains central. Separate $50 surpluses and the combined $50 gap appear together. |
| [1280 × 800](screens/workshop-1280x800.png), [768 × 1024](screens/workshop-768x1024.png), [390 × 844](screens/workshop-390x844.png) | Desktop proof pane becomes a tablet dialog and mobile App, Requests and Review views. |
| [Tablet proof sheet](screens/review-sheet-768.png), [mobile proof](screens/review-390x844.png), [mobile requests](screens/requests-390x844.png) | The chosen alternative, its rationale and the source requests remain accessible without squeezing the form. |
| [Empty records](screens/empty-records.png), [accepted revision](screens/accepted-revision.png), [optional dropdown](screens/compatible-dropdown.png), [stored registration](screens/persisted-record.png) | A form submission persists the supplied answer and the original quote. The long fictional attendee name wraps. |
| [Clarification](screens/clarification.png), [inference unavailable](screens/unavailable-inference.png), [quota exhausted](screens/quota-exhausted-test.png) | The last screen uses 30 synthetic reservations in a local test database and the real budget checker. A subsequent structured edit succeeded. No model ran. |
| [Stale evidence](screens/stale-evidence.png), [rechecked shortfall](screens/rechecked-shortfall.png) | Four registrations made the reviewed $27 terms stale. Rechecking the pinned price shows the $2 shortfall. |
| [Invalid edit](screens/invalid-allocation.png), [rejected request](screens/rejected-request.png), [unsupported request](screens/unsupported-request.png) | An invalid free allocation is refused, a human rejection retains its reason, and the explicitly curated payment example has no executable edit. |
| [Expired room](screens/expired-room-test.png) | The local test deliberately expired its disposable database row, then verified that opening a new workshop restored a working form. |
| [Disconnected](screens/disconnected.png) | Chrome went offline with the room open. The room displayed reconnection controls and recovered on the browser’s online event. |
| [200% text on mobile](screens/large-text-390.png) | Root text was enlarged from 14 to 28 CSS pixels. All three views fit the 390-pixel viewport width and the source dialog retained its controls. |

## December 4 breakpoint check

The v1.0.0 breakpoint extended the compact rails through 1249 CSS pixels. At 1200 the requests and proof measured 232 and 272 pixels wide. The page title also scaled to 28.8 pixels at 1440. The revised stylesheet uses the standard rails from 1200 upward and sets the page title to 24 pixels with 30-pixel leading at the default text size. [Revised 1200 × 800 comparison](screens/compare-1200x800.png)

Chromium 151.0.7922.34 opened a fresh local SQLite workshop at each width and measured the actual requests, application, and proof columns. The 1199-pixel viewport used 232 / 639 / 272 pixels, the 1200-pixel viewport used 248 / 596 / 300, and the 1249-pixel viewport used 248 / 645 / 300. At 1280 × 800 the columns measured 248 / 628 / 300 (rounded), and at 1440 × 900 they measured 272 / 735 / 321. The working form remained the widest desktop column.

The 768 × 1024 view opened the review in a dialog. The 390 × 844 view kept App, Requests and Review in that order. At all seven widths, the check opened the $50 shortfall, inspected the accepted source with the keyboard, and explicitly approved the $27 candidate showing a $6 surplus. Comparison used emulated taps at both narrow widths. Document width matched each viewport, and the inspected form, ledger and action controls had no horizontal clipping. The run observed zero page errors and used zero model calls.

## Observed corrections

| Issue | Impact | Correction and recheck |
| --- | --- | --- |
| The tablet proof control followed the entire form | A reviewer had to scroll to open the ledger | Moved the control before the application and shortened the compare button padding. Rechecked the 768-pixel layout and opened and dismissed the proof sheet. |
| Doubling type put the registration title into the ticket allocation | The title overlapped the tear line | Made type root-relative and reflowed the ticket stub below the title in a narrow container. Rechecked the 390-pixel screen at 200%. |
| Field outlines measured 2.94:1 and 2.24:1 on white | The input affordance could disappear at low contrast | Updated the field and tier outline to #788A98. Its contrast on white is 3.57:1. |
| Clarification text appeared twice and the unresolved request appeared selected | An open discussion looked executable | Labeled the state, retained the original wording and question, and restricted comparisons to pending executable candidates. Rechecked the real clarification flow. |
| Existing form totals could recalculate underneath an out-of-date preview | The proof and preview could reflect different registration snapshots | An open preview now uses its immutable witness. Rechecking updates both surfaces. Replayed four stored quotes and inspected the stale and recalculated screens. |

The main text on white measures 15.78:1. Secondary text measures 6.38:1 on white and 5.85:1 on the workbench. White on the action blue measures 8.50:1. Positive, failed and decision text on white measure 7.02:1, 6.83:1 and 6.30:1 respectively. The keyboard focus outline measures 4.57:1 on white. Text and arithmetic identify outcomes independently of color.

Keyboard checks opened the comparison using Enter, verified focus arrived at the proof pane, opened the source dialog and verified Escape restored focus to its trigger. Native form radios, selects and dialogs retain browser keyboard semantics. Browser captures used reduced motion. At the required widths the document's measured scroll width matched the viewport. No full WCAG conformance or physical-device testing claim is made.

## Reference use

The final specification and the everyday organizer’s workflow guided the form. The lead outside reference was [GOV.UK question pages](https://design-system.service.gov.uk/patterns/question-pages/), especially the persistent label and one-question grouping. The cost proof takes the form of a ledger. The supporting UI sources informed concrete decisions:

* [Charles Design Tips](https://github.com/LemonFace0309/charles-skills/tree/main/skills/drops/charles-design-tips) and [Charles Unslop](https://github.com/LemonFace0309/charles-skills/tree/main/skills/design/charles-unslop) informed baseline alignment, grouping and the rendered critique. The Unslop reference credits Damir Sokolovsky. No third-party skill code was imported.
* [Murphmaxxing](https://www.murphmaxxing.com/vault/9-moves-claude-slop-to-real-website), [Anthropic](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md), [Interface Design](https://github.com/Dammyjay93/interface-design/blob/main/.claude/skills/interface-design/SKILL.md), [Taste Skill](https://github.com/Leonxlnx/taste-skill/blob/main/skills/taste-skill/SKILL.md) and [Impeccable](https://github.com/pbakaus/impeccable) informed the emphasis on a real, project-specific object. Both original before-and-after images were inspected in the public article. Replacing the fictional metric chart with a view of what the device observes informed our choice to show the actual seat allocation.
* [Emil Kowalski](https://github.com/emilkowalski/skills/blob/main/skills/emil-design-eng/SKILL.md), [Better UI](https://github.com/jakubkrehel/skills/blob/main/skills/better-ui/SKILL.md) and [Vercel interface guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md) informed short transitions, control shapes and focus.
* [Every Layout](https://every-layout.dev/layouts/sidebar/), [Carbon dashboards](https://www.carbondesignsystem.com/building-blocks/data-visualization/dashboards), [Spectrum onboarding](https://spectrum.adobe.com/page/writing-for-onboarding/), [WAI-ARIA patterns](https://www.w3.org/WAI/ARIA/apg/patterns/), [Apple interface tips](https://developer.apple.com/design/tips/) and [Defensive CSS](https://defensivecss.dev/tips/) informed reflow, meaningful empty states and input behavior. The [ten website effects](https://docs.google.com/document/d/1Plbpy8BlrgAiNByBabKQbW2_U_DYg2YrPfX0yCYExfg/edit) were read through the anonymous text export. The collection emphasizes mouse, scroll and 3D interactions. The workshop uses native controls for touch and keyboard.


## Additional release repairs

The **Experience level** history now follows the named question from preview to its requesting thread and source, then through acceptance and restoration. A historical answer links back to the field even after it leaves the form. In the first 1440 × 900 capture the request link and restoration link appeared to form a single action. Separating them onto two lines clarified their targets. Chromium 151 repeated the workflow with the corrected layout and retained the recorded **Advanced** answer. [Revised field history](screens/experience-field-history.png)

A stored answer used to disappear from the records view when a restored configuration omitted its question. The renderer now reads the labels at each attendee’s creation revision and also shows current optional questions, using “Not provided” for absent answers.

The client originally held retry keys in memory and discarded them after a 500 response. A tab now persists its opaque request key under a scoped payload digest before submitting. A lost response or readback failure retains that binding across reload. The key is cleared after authoritative readback, definitive rejection or room reset. These two edge cases have corresponding workflows in the repository browser suite.

A second browser run used the production assets against a loopback Wrangler runtime with emulated SQLite Durable Objects. A separate editor session registered a fictional attendee. The organizer received socket notifications and saw the stored record through ordered replay. The organizer made zero replay requests during a subsequent 2.8-second idle observation. This check did not access a hosted account.

The stale-review recovery also exercised a fresh alternative after four earlier bookings. The original $27 terms now yielded a $2 gap. Selecting the displayed $28 price produced a $22 surplus. Other priorities can be reconsidered from the original pair, so one replacement cannot disappear underneath another.

The [supporting reference index](supporting-references.md) records the rest of the supplied library. The static proof sheet also passed a file-based browser check with zero network requests and reproduced the −$2 changed-quote result.

## Live interpretation controls

A local Chrome 151 browser run used injected synthetic provider outputs with the production client and a disposable SQLite room. These images document UI behavior. The provider made zero network calls.

* The [cited passage at 1440 × 900](screens/fixture-citation-desktop.png) links to version 1 of an allocation note while the shared source has reached version 2. The test opened the earlier text and checked that the original request could not be edited.
* The [clarification at 390 × 844](screens/fixture-clarification-mobile.png) exposes two suggested replies. Pressing Enter on a choice opened an [editable revision](screens/fixture-reply-mobile.png), with the original request, question and linked source. Editing the reply sent zero commands. Only explicit submission reached the intercepted inference route, which received the edited text and the parent proposal ID.
* The first keyboard check found focus on the dialog close control. Placing focus after the modal opens now puts the caret in the draft. The rerun also verified the source selector’s accessible name and checked for horizontal overflow. Visual inspection exposed a preview action on a stale cited proposal, so the thread now directs that state to refresh or revision.

## Reviewing an edit that changed in another session

The revised form keeps the contributor’s typed request visible when its source changes. The dialog shows the new version and quoted wording, and the editor explicitly adopts it before resubmitting. An organizer with an unsaved source edit can inspect a later version in the same dialog while retaining the draft. The final hosted check exercised both behaviors in separate browser sessions. [Proposal draft](screens/v102-proposal-conflict.png) · [Concurrent source edit](screens/v102-source-conflict.png) · [Hosted observation](../evidence/v1.0.2-room-drafts-hosted.json)

## Source-linked ticket confirmation

At 390 × 844, the first keyboard pass showed a tall focus outline around the small radio control. The revised outline encloses the full price and passage. The label keeps a touch target at least 44 pixels tall. The source version, quoted amount, earlier ticket price and proposal action fit within the dialog. [Reviewed mobile screenshot](screens/manual-price-confirmation-mobile.png)

The browser test injects a quota refusal before any provider call. It changes the selected source during review, checks that the old selection is disabled, and selects the new price with the keyboard. It then drops the successful proposal reply, retries, accepts the decision and registers a later attendee. The SQLite authority retains both ticket quotes and one human-authored proposal for the retry. To capture the same view, set `INTENTFORGE_CONFIRMATION_SCREEN` to a PNG output path when running `npm run test:browser` after `npm run build`. [Reproduction](../../tests/browser-price-confirmation.mjs)
