# Can a newcomer understand the decision?

This is the earlier first-use review at [c86b3a3](https://github.com/danielbao11/IntentForge/tree/c86b3a38ced15eb0610beef959141448e9b7c256). The subsequent review covers the revised room setup, four-way comparison and booking shortcuts. [Current review and screenshots](../comprehension/)

Previously the home page opened a room immediately and led with the registration form. The project name, the two requests, the accepted app and the financial proof competed for attention. The revised entry gives visitors a problem, an example and a choice to try it. The landing page allocates zero rooms. Selecting the demo opens a real room.

[Opening screen](introduction-1440.png) · [Combined requests](compare-1280.png) · [Reviewed option on a phone](decision-390.png) · [Viewport and accessibility observations](checks.json)

## What changed during the review

- The first draft explained the conflict but left the product’s role implicit. The opening now says what IntentForge checks before changes go live. The workshop example uses the checker and the original replayable fixture.
- The comparison now shows revenue and cost for each individual proposal beside the combined calculation. All three outcomes come from the authoritative preview.
- On a 390 × 844 phone the reviewed terms initially sat below the viewport after selecting a tradeoff. Selecting now brings the reviewed terms and the approval action into view. The browser test checks focus and the panel bounds.
- The tour explains why moving past the requests saves a fictional attendee’s free booking. On completion visitors can inspect the original quote and submit another registration on the real form. Choosing a free example booking preserves the central pricing calculation.
- Room invitations and the advanced workspace remain directly accessible. The tour has a separate session and retry envelope so someone exploring it can return to their previous work.

## What was tested

In separate browser sessions the reviewer could choose each of the three alternatives. An unchanged $27 choice with no earlier paid bookings left $6. When four paid bookings arrived at $25 during review, the room rejected the approval. Rechecking showed the old $27 terms would yield $748 against $750. A separate check interrupted a registration and a commit response, then verified the saved records after recovery.

Chromium rendered the introduction and all four stages at 1440 × 900, 1280 × 800, 768 × 1024 and 390 × 844. Every page fit the viewport width. The primary home action was visible without scrolling at all four sizes. Screenshots and targeted keyboard checks accompanied axe-core WCAG 2/2.1 A and AA checks. The demo-link test also covered phone and desktop playback of the earlier film.

## Reproduce locally

Use Node 24, install the lockfile with `npm ci`, install Chromium with `npx playwright install chromium`, then run:

```sh
npm run build
npm run test:browser
npm run experiment
```

With the build served by `npm start`, capture all twenty views into a local folder:

```sh
node scripts/review-first-use.mjs http://127.0.0.1:8787 ./test-results/first-use
```

## What remains to measure

The ten-second comprehension target requires people unfamiliar with the project. The automated checks and internal walkthrough do not measure that. A short observation session can show the home page for ten seconds, hide it, and ask “What does this tool help a team do?” Then return to the page and ask the participant to resolve the example without instructions. Record their actual words, completion, time and any point where they need help. Recognizing both the combined conflict and the prior team agreement is a stronger comprehension signal than recalling the ticket price.
