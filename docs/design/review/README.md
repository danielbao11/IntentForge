# Workshop and consequence witness

Reviewed December 5, 2026 against sections 23–24 of the final build specification. The comparison starts with commit `72465ac`. The revised screens show the production frontend bundle running against disposable local SQLite rooms. Names, requests and registrations in these captures are fictional.

The 93-second recording was captured in v1.1.2 and is mirrored unchanged for v1.1.3. It follows the two attributed requests through discussion, the budget conflict, a replacement price, acceptance, registration and field history. [Watch the local build](video/IntentForge-workshop.mp4) · [WebVTT captions](video/workshop.vtt)

The recording preserves the full 1440 × 900 browser view and puts the captions in a separate strip below it. The final H.264 file has 2,325 frames at 25 fps. Fifteen caption cues cover the sequence.

![Original and revised desktop witnesses at the same scale](comparison.webp)

## Release reviewer checks

At 390 × 844 the direct price chooser shows the original request, both quoted amounts, their source text and the disabled submit control. Neither amount is preselected. The local browser regression excluded expense-only, refund, household and foreign-currency examples, preserved an edited request on Back and persisted only the contributor-selected passage. [Browser regression](../../../tests/browser-price-confirmation.mjs)

A targeted recheck of the v1.1.2 release revisited all 11 text targets across five of 14 views where axe reported incomplete contrast results. Chromium rendered each element with and without its text. Comparing the foreground to the background pixels beneath its glyphs gave minimum ratios from 6.38:1 to 15.78:1 across the 11 targets. These measurements cover those sampled text runs. [Per-target contrast receipts and method](measurements/reviewer-text-contrast.json)

## Four native viewports

| Viewport | Original conflict | Revised workshop | Revised conflict |
| --- | --- | --- | --- |
| 1440 × 900 | [Before](before/witness-1440x900.png) | [Register](workflows/workshop-1440x900.png) | [Three alternatives visible](workflows/witness-1440x900.png) |
| 1280 × 800 | [Before](before/witness-1280x800.png) | [Register](workflows/workshop-1280x800.png) | [Two contributors and their results](workflows/witness-1280x800.png) |
| 768 × 1024 | [Before](before/witness-768x1024.png) | [Form and requests](workflows/workshop-768x1024.png) | [Review dialog](workflows/witness-768x1024.png) |
| 390 × 844 | [Before](before/witness-390x844.png) | [One-tap comparison](workflows/workshop-390x844.png) | [Phone witness](workflows/witness-390x844.png) |

## What changed in use

| Impact | Observation | Correction and recheck |
| --- | --- | --- |
| High | The $50 gap was separated from its authors, requirement and possible decisions by a long balance sheet. | The witness shows 40 − 12 = 28 paid seats, $700 of revenue and $750 of cost. Maya and Leo each have a source-linked +$50 row. All three alternatives fit in the 1440 × 900 view. An organizer opened the accepted requirement, reviewed $27, recorded a reason and accepted revision 2. [Rule](workflows/source-1440x900.png) · [Price decision](workflows/decision-1440x900.png) · [Accepted workshop](workflows/accepted-1440x900.png) |
| High | The ticket illustration showed seats but offered no corresponding setting for the expense request. The accepted form and the preview looked similar. | Selecting Leo points to the actual accepted $650 figure. His individual preview shows $750 and a $50 surplus. Old and proposed figures share a baseline, and submission is visibly disabled until acceptance. Returning to the accepted app restores $650. [Selected setting](states/related-setting.png) · [Combined preview](workflows/witness-1440x900.png) |
| High | Showing a previous approval after new registrations could make an obsolete surplus look actionable. | Four confirmed $25 tickets invalidated the reviewed +$6 candidate. The stale view labels the previously reviewed amount and offers a recheck. The new witness shows $100 in existing quotes plus 24 × $27 = $648, less $750, leaving a $2 gap. [Stale](workflows/stale.png) · [Rechecked](workflows/rechecked.png) |
| High | A quota refusal persisted after changing modes. A request about free places could land on the default experience-question edit. | A transient failure offers retry. Quota exhaustion offers a structured edit. Recovery retains the request text and source and asks for a field. A keyboard user submitted ten free places, which the authority saved. [Before](before/quota-recovery.png) · [Failure](states/model-failure.png) · [Quota](states/quota.png) · [Recovery](states/quota-recovery.png) |
| Medium | A phone user had to discover the requests tab before they could compare. In the first revision the toolbar wrapped and displaced the form. | The initial App view now opens comparison with one tap. The compact toolbar fits on one row at 390px. Switching away from the full app exits full view. The skip link makes the actual app visible and moves keyboard focus into it. [Original phone](before/workshop-390x844.png) · [Revised phone](workflows/workshop-390x844.png) · [Requests](workflows/requests-390x844.png) |
| Medium | A compatible question received the same budget-first treatment as a financial conflict. A record’s quote and answers were hard to distinguish. | The review names the optional question and all three choices. The form highlights where it will appear. After revision 3 the reviewer submitted “Advanced” and reopened the record. A separate restoration preserved a prior answer and the original ticket price. [Question](workflows/field-1440x900.png) · [New record](workflows/record-1440x900.png) · [Restored records](states/restored-records.png) |
| Medium | The clarification action was below the discussion editor. A changed source still appeared pending, and some dialog controls measured only 30–36px on small screens. | The reply action precedes discussion. The source displays its pinned version and points to recovery. Tablet and phone proposal controls measured at least 44px high. Tab stayed in the dialog and Escape restored the opener. [Before](before/clarification.png) · [Clarification](states/clarification.png) · [Stale source](states/stale-source.png) · [Fresh touch session](states/touch-proposal.png) |
| Medium | A large expense split the last digit onto a new line even though the page passed the overflow test. | A real workshop with 10,000 places and a long title kept $189,347.21 together on a 390px screen. At 200% text the proof and records reflow vertically. The phone witness requires scrolling for the last alternative. [Large amount](states/long-capacity-form.png) · [Enlarged proof](states/double-text-proof.png) |

## Difficult states

Two proposals prescribing different values for the same field produced a refusal. Deselecting one let the organizer preview the other. An invalid free-place count retained the entered value after validation. A long saved objection wrapped inside the discussion, a rejected request retained its reason, and a first-time organizer could open registration from the empty records view. [Overlapping requests](states/overlapping.png) · [Invalid allocation](states/invalid-allocation-phone.png) · [Objection](states/long-objection-phone.png) · [Rejection](states/recorded-rejection.png) · [Empty records](states/empty-records.png)

The loading capture delayed and then released the room-create response. Failure and quota captures injected HTTP 503 and 429. The connection test interrupted event reads and restored them. The expiry test moved a disposable SQLite room past its deadline and opened a fresh room. The unsupported guided request is a labeled fixture. These checks used zero live inference calls. [Loading](states/loading.png) · [Disconnected](states/connection-lost.png) · [Expired room](states/expired.png) · [Unsupported request](states/unsupported.png)

## Accessibility and responsiveness

Chromium 151.0.7922.34 captured 14 workflow views. Chrome 158.0.8127.108 exercised eight additional state audits. Axe-core 4.11.4 reported zero violations under the WCAG 2 A/AA and 2.1 A/AA rule tags in both runs. Some color-contrast results needed inspection. Against their actual surfaces the failed amount measured 6.83:1, an individual surplus 7.02:1, prior figures 6.38:1, the warning 7.89:1 and the input border 3.57:1. Two ambiguous ARIA labels found during the first pass now have named region and group semantics. [Workflow results](measurements/screen-checks.json) · [State results](measurements/difficult-states.json) · [Contrast samples](measurements/contrast.json)

The 390px dialog retained a visible 3px keyboard outline. The tested dialog fit at 320px and with root text enlarged from 14px to 28px. Touch emulation submitted a proposal. Reduced-motion emulation showed zero running animations at the sampled state. Screen readers, physical devices, Safari, Firefox and independent human usability remain unverified. [Enlarged dialog](states/double-text.png)

One local comparison per viewport took 23, 23, 38 and 24ms respectively, measured from click capture to the animation frame after the visible witness showed the $50 gap. Seven local dialog openings had a median of 61.9ms to the second frame, with a 60.1–64.9ms range. Hardware, network and browser scheduling affect these observations. These samples do not estimate hosted latency.

## Reproduce

Use Node 24. Install Chromium once if it is missing. In one terminal run the local build and server from the repository root.

```sh
npm ci
npx playwright install chromium
npm run build
INTENTFORGE_DB=:memory: npm start
```

In a second terminal run the screen checks against that server. The command creates disposable rooms, traverses both main workflows, writes full-resolution PNGs and a JSON report, and fails on a detected axe violation or horizontal page overflow. The browser regression suite also exercises separate sessions, stale approvals and fault recovery.

```sh
npm run design:check -- http://127.0.0.1:8787 /tmp/intentforge-screens
npm run test:browser
```

The final verification passed 29 browser workflows with zero uncaught page exceptions, 94 automated engine and service tests, strict TypeScript, formatting, the credential-free evaluation and the local Worker runtime checks. The recording can be regenerated with `node scripts/record-demo.mjs /tmp/intentforge-film` after building. It requires an FFmpeg installation with H.264 encoding.

## Design references

The admission ticket and the organizer’s budget supplied the organizing principle. The working allocation uses the same field names and amounts as the proof. The Murphmaxxing before-and-after informed the decision to give the functioning product visual priority. The Charles guides informed screen inspection, alignment and labeling. The effects collection was read for its examples of direct manipulation. In this workflow a field highlight, focus transfer and value change communicate the transition. [Murphmaxxing](https://www.murphmaxxing.com/vault/9-moves-claude-slop-to-real-website) · [Charles Design Tips](https://github.com/LemonFace0309/charles-skills/tree/main/skills/drops/charles-design-tips) · [Charles Unslop](https://github.com/LemonFace0309/charles-skills/tree/main/skills/design/charles-unslop) · [Ten website effects](https://docs.google.com/document/d/1Plbpy8BlrgAiNByBabKQbW2_U_DYg2YrPfX0yCYExfg/edit)
