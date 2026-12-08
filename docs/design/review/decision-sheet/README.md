# Follow a request into the numbers

The first screen poses a collaboration problem. The workshop underneath gives the visitor a way to see it happen. Maya’s request exchanges four paid tickets for four free places. Leo’s raises the planned cost. Both requests draw on the same $150 cushion. Each leaves $50 on its own. Together they leave the workshop $50 short.

Open a contributor’s row in the comparison. Their words appear next to the field edit. The same financial amount is marked in the individual forecast and the combined one. The original source and the calculation are available right there. Only the organizer’s separate approval changes the app. [Try the live walkthrough](https://intentforge.danielb292749.workers.dev/tour)

![Maya’s request for twelve free places, its original source, and the matching ticket sales amounts in the two forecasts](guide/trace-1280.png)

## From the previous release to this design

The review began with fresh renders of [0c9da28](https://github.com/danielbao11/IntentForge/tree/0c9da285b9e12cd2402877d43896cf74e0ba1e2e). Two opening studies used the same title, requests, amounts and action. In the side-by-side version the title and the proof competed for a narrow column on tablet. The chosen composition gives the problem and action the first row, then lays the workshop agreement and its evidence across the page. The phone stacks them in the same order. [Two studies at three sizes](observations/two-studies.jpg) · [Previous tablet opening](observations/previous-opening-768.png) · [Revised tablet opening](guide/introduction-768.png)

| Finding | Correction and recheck |
| --- | --- |
| **Friction.** The earlier phone opening repeated the shortfall in prose before a second, partially visible explanation. | One ruled sheet names the agreement, shows the original and proposed field values, and joins the two individual balances at the shortfall. The heading, action and full example fit at 390 × 844. [Phone opening](guide/introduction-390.png) |
| **Friction.** The earlier comparison put the participants’ evidence on one side and the combined result on the other. Following the $700 in ticket sales required rereading different sentences. | The same columns carry sales, cost and balance through all four forecasts. Differences are labeled in dollars. Selecting Maya marks ticket sales in both rows. Selecting Leo marks the expense instead. Each request resolves to its saved source version. [Previous phone comparison](observations/previous-comparison-390.png) · [Revised comparison](guide/compare-390.png) · [Expanded request](guide/trace-390.png) |
| **Broken during iteration.** A phone table reflow displayed two source passages while their controls announced they were closed. | The responsive layout now honors the hidden state. Browser checks verify both passages are concealed on entry, exactly one opens at a time, and closing it clears the financial highlights. The phone’s next action ends at y=760 in an 844-pixel viewport. [Disclosure regression](../../../../tests/browser-first-use.mjs) |
| **Friction.** Three equally prominent choice panels made it hard to compare who gave something up. After approval the real form sat below a long summary on desktop. | Options now share an aligned list with each tradeoff beside its projected balance. A selected option displays a preview and a separate approval control. On wide screens the accepted terms appear beside the updated form. On a phone the receipt links to the form and Jo’s preserved $0 booking. [Unselected choices](guide/options-1280.png) · [Preview](guide/decision-390.png) · [Approved app](guide/applied-1440.png) |
| **Friction.** In the full workspace a changed number could be identified without knowing who requested it. A stale estimate could be mistaken for a current one. | The field preview identifies the contributor or the organizer’s alternative. The source and exact rule remain inspectable. A stale estimate is labeled as earlier, with the recheck action next to it. [Full workspace](workspace/witness-1440x900.png) · [Out-of-date estimate](states/stale-390.png) |
| **Broken at enlarged text.** On a 390-pixel viewport the original header grew to 565 pixels wide. Recovery actions could also read like one continuous link. | Header links wrap according to available space. Recovery actions have separate touch targets. The enlarged-text journey stayed within 390 pixels through approval and reopening a booking. [Doubled text](observations/comparison-text-200.png) · [Connection recovery](states/disconnected-390.png) |
| **Polish.** Waiting for the room and recovering from an unavailable service used different visual frames. The recording entry repeated the home headline. | Opening and retry now share the same product header and status area. The recording entry names the workshop decision and distinguishes the interactive version from the earlier captioned film. [Retry screen](observations/retry-390.png) · [Recording entry](observations/recording-entry-390.png) |

## Screens at their rendered sizes

| View | 1440 × 900 | 1280 × 800 | 768 × 1024 | 390 × 844 |
| --- | --- | --- | --- | --- |
| Opening | [1440](guide/introduction-1440.png) | [1280](guide/introduction-1280.png) | [768](guide/introduction-768.png) | [390](guide/introduction-390.png) |
| Attributed requests | [1440](guide/requests-1440.png) | [1280](guide/requests-1280.png) | [768](guide/requests-768.png) | [390](guide/requests-390.png) |
| Combined consequence | [1440](guide/compare-1440.png) | [1280](guide/compare-1280.png) | [768](guide/compare-768.png) | [390](guide/compare-390.png) |
| Expanded source | [1440](guide/trace-1440.png) | [1280](guide/trace-1280.png) | [768](guide/trace-768.png) | [390](guide/trace-390.png) |
| Resolution choices | [1440](guide/options-1440.png) | [1280](guide/options-1280.png) | [768](guide/options-768.png) | [390](guide/options-390.png) |
| Selected preview | [1440](guide/decision-1440.png) | [1280](guide/decision-1280.png) | [768](guide/decision-768.png) | [390](guide/decision-390.png) |
| Applied decision | [1440](guide/applied-1440.png) | [1280](guide/applied-1280.png) | [768](guide/applied-768.png) | [390](guide/applied-390.png) |
| Preserved booking | [1440](guide/booking-1440.png) | [1280](guide/booking-1280.png) | [768](guide/booking-768.png) | [390](guide/booking-390.png) |
| Earlier and new prices | [1440](guide/registered-1440.png) | [1280](guide/registered-1280.png) | [768](guide/registered-768.png) | [390](guide/registered-390.png) |

The [workspace captures](workspace/) show the working registration form, field addition, saved record and review pane. The [state captures](states/) cover empty records, compatible and conflicting requests, ambiguous language, approval, stale evidence, loading, quota refusal, interrupted connectivity and text enlargement at desktop and phone sizes. All data is fictional. The stale case uses four actual local registrations at the earlier $25 price. The quota and disconnection cases deliberately inject those conditions.

## Visual and interaction checks

- The production bundle in Chromium 151.0.7922.34 rendered 32 standard guide views and four additional expanded-source views. The 32 standard views all fit the requested width. Axe-core 4.11.4 reported zero violations in the selected WCAG 2 and 2.1 A/AA rules. Across 1,173 measured text samples, including repeats across views, the lowest reported contrast ratio was 5.70:1. [Per-view checks](guide/checks.json)
- Axe marked contrast incomplete for two kinds of glyph. Using their rendered foreground and background colors, the edit arrows measured 6.38:1 and the active step numeral 8.50:1. The guide also identifies financial outcomes in words. [Color measurements](guide/contrast-spot-checks.json)
- Three input journeys each exercised ten states and nine activations. They used Tab and Enter at 320 pixels, touch at 390 pixels, and touch at 390 pixels with every computed font size doubled. Checks covered focus, closed and open sources, the calculation, approval and preserved records. The nine measured touch targets were at least 44 pixels high. The result emphasis lasted 160 milliseconds with ordinary motion and was absent with reduced motion. [Interaction results](guide/interaction-checks.json) · [Motion observations](guide/motion-checks.json)
- Fourteen full-workspace views passed the targeted layout and accessibility checks. Twenty additional captures verified recovery, financial outcomes and text enlargement. The browser regression also exercises a real registration after approval and refusal of a stale approval. [Workspace checks](workspace/screen-checks.json) · [State checks](states/checks.json)
- These are scripted checks and visual inspection in Chromium with simulated viewports and touch. Screen-reader usability, physical device behavior, other browser engines and first-time human comprehension remain unmeasured.

## How to reproduce

Use the repository lockfile and Node 24. Install Chromium with `npx playwright install chromium` after `npm ci`. Run `npm run build` and start a fresh local server with `INTENTFORGE_DB=:memory: npm start`. From a second terminal in the checkout, run the following commands. These visual scripts accept loopback addresses and use disposable rooms. Repeated runs can exhaust a local room limit. Restart the disposable server for another pass.

```sh
node scripts/review-first-use.mjs http://127.0.0.1:8787 ./test-results/guide
node scripts/review-interaction.mjs http://127.0.0.1:8787 ./test-results/interaction
node scripts/review-design.mjs http://127.0.0.1:8787 ./test-results/workspace
node scripts/review-workspace-states.mjs http://127.0.0.1:8787 ./test-results/states
npm run test:browser
npm run test:demo
```

## Design references and assets

The supplied build plan sets the white canvas, neutral workbench, ink, blue action color, self-hosted IBM Plex and the side-by-side application and review. The real artifact worth showing is the accepted agreement and the changes that affect it. The Murphmaxxing before-and-after informed the choice to give that artifact most of the visual space. [Murphmaxxing case study](https://www.murphmaxxing.com/vault/9-moves-claude-slop-to-real-website)

The Charles guides informed the shared edges, field labels, aligned amounts and removal of repeated outcome panels. The supplied effects collection was reviewed for interaction ideas. The resulting motion is limited to a brief emphasis on the calculated consequence. All shipped assets in this change are project screenshots, original interface elements or the existing licensed fonts. [Charles Design Tips](https://github.com/LemonFace0309/charles-skills/blob/main/skills/drops/charles-design-tips/SKILL.md) · [Charles Unslop](https://github.com/LemonFace0309/charles-skills/blob/main/skills/design/charles-unslop/SKILL.md) · [Visual effects collection](https://docs.google.com/document/d/1Plbpy8BlrgAiNByBabKQbW2_U_DYg2YrPfX0yCYExfg/edit) · [Font licenses](../../../../web/public/licenses/)
