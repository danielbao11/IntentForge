# Can a first-time visitor explain the conflict?

These captures document the [earlier first-visit release](https://github.com/danielbao11/IntentForge/tree/0c9da285b9e12cd2402877d43896cf74e0ba1e2e). The [subsequent visual review](../decision-sheet/) shows the current design.

Two teammates ask for different changes to the same app. Each request works alone. Together they would break a prior agreement. The visitor plays the organizer who decides what to change.

This **scripted usability and heuristic assessment** began at the [public home page](https://intentforge.danielb292749.workers.dev/) on December 8, 2026. Separate desktop and phone browser contexts had no account, cookies, saved room or tour progress. The first pass used the interface before inspecting the implementation. The earlier public build was [c86b3a3](https://github.com/danielbao11/IntentForge/commit/c86b3a38ced15eb0610beef959141448e9b7c256). This review involved no human research participants.

## Where the first visit lost its thread

| What the previous screen left unclear | Change and recheck |
| --- | --- |
| On a phone the opening showed two positive amounts before the combined consequence came into view. Why try it? | The opening names the shared-app problem. Beside the primary action it explains the organizer’s decision and the shortfall even if all seats fill. The visitor can start without reading a document or creating an account. [Phone opening](introduction-390.png) |
| The comparison showed three outcomes. A reader had to reconstruct the original plan, and the funding agreement appeared below the financial result. | Meet Maya and Leo first. Read the agreement and original $150 surplus before comparing. The comparison labels the original plan, both individual requests and their combined outcome. Every balance comes from the preview. [Previous comparison](before-compare-1440.png) · [Revised comparison](compare-1280.png) |
| Selecting **Compare** also created Jo’s example registration. A visitor could reasonably infer that previewing changes edits the app. | An explicitly guided room starts with Jo’s free booking saved at the original revision. Ordinary rooms still start empty. Comparing sends a preview request. The test checks that both the original registration and the room’s data version are unchanged. |
| “Which promise” and “Explore the tradeoffs” asked the visitor to translate the interface into a decision. Approval was visible before a choice. | **See ways to cover the shortfall** leads to three choices. Each explains who gives something up and the financial result. Selecting one reveals a preview. Approval appears after selection, and the registration app still has its original settings until the visitor approves. [Available choices](options-1280.png) · [Selected choice on phone](decision-390.png) |
| After approval the phone showed a summary and the top of the app. Confirming an old quote or trying the new ticket required finding the right control farther down. | The first action opens the working form. The receipt pairs old and new terms and links directly to Jo’s saved row. A regression check applies a record filter, follows the shortcut, verifies keyboard focus, and returns to a partly filled form with the name intact. [Previous phone result](before-updated-390.png) · [Revised result](applied-390.png) |
| The full workspace used labels such as “Planning proof” and “Field lineage.” The separate calculator displayed a correction far from the invalid input on mobile. | Workspace labels now distinguish the current app, previews, the team’s agreement and why a field changed. The calculator explains its balance in words, associates the field error with its input and provides navigation between requests and results on a phone. [Field error](calculator-input-390.png) |

## The final journey

The central decision takes **five selections from the home page**. Reading the original brief, trying another option and checking the saved records are optional. The guide uses a real room with prepared example requests and makes zero interpreter calls.

| Action | What the visitor can establish | Desktop | Phone |
| --- | --- | --- | --- |
| Open the home page | Why independent edits to a shared AI-assisted app can conflict, and which example to try. | [Opening](introduction-1280.png) | [Opening](introduction-390.png) |
| 1. Try the interactive demo | Maya wants more free places. Leo expects a higher bill. The team agreed that ticket sales must cover costs at full capacity. Jo already has a free booking. | [Requests](requests-1280.png) | [Requests](requests-390.png) |
| 2. Compare their requests | The original plan has **$150 to spare**. Maya alone and Leo alone each leave **$50 to spare**. Together they leave **$50 short**. Fewer paid tickets must cover a higher bill. The figures are forecasts. The workshop brief is available here. | [Comparison](compare-1280.png) | [Comparison](compare-390.png) |
| 3. See ways to cover the shortfall | A higher ticket price keeps all 12 free places and the $750 budget. The two other choices reduce the cost or the free allocation. No option is preselected. | [Choices](options-1280.png) | [Choices](options-390.png) |
| 4. Raise the ticket to $27 | The preview shows 12 free places, $27 paid tickets, $750 in costs and **$6 to spare** at full capacity. The current app still uses $25. | [Preview](decision-1280.png) | [Preview](decision-390.png) |
| 5. Approve and update the app | The registration form now uses the chosen terms. The receipt shows which earlier decisions changed. A person chose how to reconcile the requests. | [Updated app](applied-1280.png) | [Updated app](applied-390.png) |
| Inspect the effect | **View Jo Park’s booking** reaches the existing $0 record. **Try the updated form** accepts a fictional paid registration at $27. Both quotes remain in the same room. | [Jo’s booking](booking-1280.png) · [Both records](registered-1280.png) | [Jo’s booking](booking-390.png) · [Both records](registered-390.png) |

## Checks and limits

- Chromium 151.0.7922.34 rendered eight states at 1440 × 900, 1280 × 800, 768 × 1024 and 390 × 844. All 32 fit the viewport width. Axe-core 4.11.4 reported zero violations in the selected WCAG 2/2.1 A and AA rules. The screenshots show the production bundle with a local SQLite room. [Per-view results and button positions](checks.json)
- Inspection of the first phone revision showed repeated progress text and the result of approval above a distant form. After revision, the opening action, comparison action, move to choices and updated-form shortcut all fit within the initial 844-pixel-high phone viewport for their respective stages. Selecting an option brings the terms into focus. The source and history remain available on demand.
- Browser regressions exercised **all three resolutions**, preserved old quotes, reloaded the same room and tested an interrupted creation and apply. Four $25 bookings arriving during the $27 review invalidated the old approval. Rechecking displayed **$2 short** and a revised option. Additional workspace checks exercised field changes, restoration, independent sessions and quota refusal. [First-visit regression](../../../../tests/browser-first-use.mjs) · [Recovery regression](../../../../tests/browser-tour-recovery.mjs)
- The separate calculator and workspace were inspected at 1280 × 800 and 390 × 844. Nine states per size included empty records, comparison, agreement, history, request entry, a field error and four older quotes. The exported calculator also produced the $2 shortfall in a fresh offline browser.
- The prototype supports a bounded workshop application. The prepared tour establishes no accuracy claim about the natural-language interpreter. Manual screen-reader use, physical phones, other browser engines, individual reading speeds and how quickly a person understands the broader idea remain unmeasured.

To reproduce the screenshots, install the lockfile with Node 24 and `npm ci`, install Chromium with `npx playwright install chromium`, then run `npm run build` and `npm start`. In a second terminal from the repository root, run the following commands. They use disposable local rooms and need no API credentials.

```sh
node scripts/review-first-use.mjs http://127.0.0.1:8787 ./test-results/comprehension
npm run test:browser
```

The ten-second comprehension target needs a separate human check. Show the home page to an unfamiliar person, hide it after ten seconds and ask “What decision does this tool help a team make?” Then reopen it and ask the person to resolve the example without directions. Record their words and where they needed help.
