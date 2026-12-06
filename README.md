# IntentForge

Maya wants more free seats. Leo has a higher venue bill. Each request leaves this workshop with a $50 surplus. Together they leave a $50 gap.

IntentForge lets an organizer inspect the two requests, see which accepted decision they violate, and choose how to revise a working registration app. Each attendee keeps the price they were quoted.

[**Open the public workshop**](https://intentforge.danielb292749.workers.dev) · [Watch the 93-second walkthrough](https://intentforge.danielb292749.workers.dev/demo.html) · [Try the offline proof sheet](https://github.com/danielbao11/IntentForge/releases/download/v1.1.1/IntentForge-Offline-Demo.zip) · [Read the evaluation (v1.0.2 PDF)](https://intentforge.danielb292749.workers.dev/evaluation.pdf)

![Maya and Leo each have a $50 surplus alone. The workshop preview shows twelve free places and $750 in costs. The combined witness shows a $50 gap and three alternatives.](docs/design/review/workflows/witness-1440x900.png)

The v1.1.1 walkthrough follows the two requests from discussion to a stored $27 registration. The visual review also shows what happens when four attendees book at $25 before the decision is accepted. [Download the MP4](https://github.com/danielbao11/IntentForge/releases/download/v1.1.1/IntentForge-workshop-v1.1.1.mp4) · [Recording in the repository](docs/design/review/video/IntentForge-workshop.mp4) · [Captions](docs/design/review/video/workshop.vtt) · [Screenshots and verification](docs/design/review/README.md) · [Evaluation PDF in the repository](docs/evidence/IntentForge-Evaluation-v1.0.2.pdf)

Two engineering reviews reproduced and fixed failures involving request selection, stale downloads, source interpretation and Worker expiry. The reviewed build passed 94 engine and service tests and 29 browser workflows locally. [Latest engineering review](docs/SECOND_ENGINEERING_REVIEW.md) · [First review](docs/PRINCIPAL_ENGINEERING_REVIEW.md)

## Try the decision

The full workshop starts with 40 places, eight free seats, $25 paid tickets and $650 in planned costs. Select **Compare 2 changes** to review Maya's request for twelve free seats alongside Leo's updated $750 expense. Choose an alternative and enter a rationale. An organizer can explicitly replace the $25 ticket decision with $27, leaving a $6 surplus if the remaining paid seats sell. Accepting the revision updates the registration form and preserves the earlier decision in its history.

**How many $25 bookings does the $27 decision survive?** Open the proof sheet, select **Preview a replacement price**, and try three existing bookings. The candidate breaks even. Try four. The organizer now needs another decision, because the four attendees keep the prices they were quoted. You can change the seat allocation and cost, too. [Try the interactive proof sheet](https://intentforge.danielb292749.workers.dev/guided.html) · [Download for offline use](https://github.com/danielbao11/IntentForge/releases/download/v1.1.1/IntentForge-Offline-Demo.zip)

For a short hands-on review with another organizer, use the three tasks covering the funding gap, a changed booking and an optional registration field. [Workshop usability script](docs/design/usability.md)

## Run the full workshop locally

Use Node 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm run build
npm start
```

The server saves room state to SQLite. Open **Share room** to invite an editor or viewer in a separate browser profile. In **Propose change**, try the optional experience-level dropdown, accept the revision, and register a fictional attendee. The new answer appears in Records alongside older registrations whose answers were never collected. During development, `npm run dev` starts the authority and Vite together. [Open the local workshop](http://127.0.0.1:8787)

## Reproduce the evaluation

With just Node 24 and the checkout, you can replay the recorded counterexample.

```sh
npm run replay
```

On the 426 synthetic benchmark cases, the structural baseline accepted 103 of 313 unsafe candidates. The full engine accepted 0 of 313. Both completed all 113 valid candidates. The same frozen inputs and independent arithmetic oracle support both arms. The original report also covers exact approval binding, retries, seat races, replay and eight synthetic interpretation protocol checks. [Original benchmark](eval/REPORT.md) · [Measured results and source fingerprints](eval/results/measured.json) · [Reviewed-build results](docs/SECOND_ENGINEERING_REVIEW.md)

The separate frozen language benchmark has eight observed trials out of 56. Three responses passed validation and two correctly asked for clarification. All four newly observed responses to explicit changes contained unexpected fields. The production workshop used a later interpreter for its two-editor demonstration. You can rescore every frozen observation locally without credentials. [Live trial results and reproduction](eval/LIVE.md)

For the full credential-free verification, first install dependencies and build the client as above, then run the following checks.

```sh
npm run lint
npm run check
npm test
npm run eval
npx playwright install chromium
npm run test:browser
```

Run `node eval/replay.mjs path/to/witness.json` to recalculate an exported witness. Current exports check the expected source versions as well as the arithmetic and resulting configuration. Historical v1 fixtures still replay with their original scope. The unsigned JSON lets someone reproduce a calculation. It cannot establish who issued the evidence. [Flagship fixture](eval/counterexamples/flagship.json) · [Requirement-to-test traceability](docs/TRACEABILITY.md)

## Read the implementation

| Directory | Responsibility |
| --- | --- |
| `packages/semantic-engine/` | Typed edits, composition, integer-cent arithmetic, rule checks, alternatives and redacted witnesses |
| `server/` | Authenticated room commands, source history, approval, durable retries, SQLite storage and bounded interpretation |
| `worker/` | Cloudflare routing, SQLite Durable Objects, hibernating WebSockets and the global inference budget |
| `web/` | Registration, source threads, preview, decision history and the standalone proof sheet |
| `eval/` and `tests/` | Frozen cases, oracle, structural ablation, SQLite schedules and independent browser contexts |

Approval binds the exact proposed configuration and replacement decision to their supporting evidence. The evidence includes source and rule versions, the checker version, and the booking state used for the calculation. The room reloads and checks both digests inside the transaction that advances the revision. [Decision record](docs/adr/002-exact-review.md) · [HTTP contracts](server/api.md)

## Release and operating limits

The workshop targets Cloudflare Workers Free. In the December 2 hosted check, two independent editor sessions submitted the allocation and expense proposals to the hosted interpreter in the same room. Both included the expected operation and exact source quotation. Their combined preview showed a $50 shortfall. A simulated organizer explicitly approved the $27 ticket and applied both changes, producing a $6 surplus. Earlier model failures, measured timings and usage are recorded alongside the successful run. [v1.1.1 release assets](https://github.com/danielbao11/IntentForge/releases/tag/v1.1.1) · [December 2 hosted verification](docs/HOSTED_VERIFICATION.md#two-editors-submitting-live-application-requests)

In release 1.0.2, a live editor asked for 12 or 15 free seats. Even when the model chose a reading, the app held the two values for the editor. Selecting 15 created a pending proposal with the editor’s reply as its source. Each step used one model attempt. The app also recovers the original room and session if the browser loses a successful creation or invitation response. [Release 1.0.2 observations](docs/HOSTED_VERIFICATION.md#release-102-verification)

Maya and Leo's guided requests are curated. To try your own request, open **Propose change** and choose the live interpretation option. The room enforces daily inference budgets and continues to accept structured edits when live inference is unavailable. The standalone proof sheet runs the same checks entirely in the browser. Use fictional attendee names. Planning assumes all remaining paid seats sell at the candidate price and excludes waitlisted seats, fees, taxes, refunds and donations. Rooms expire after 24 hours. [Operation and recovery](docs/OPERATIONS.md)

Prior work on invariants under composition and reviewable collaborative artifacts informed this workshop experiment. [Coordination Avoidance in Database Systems](https://arxiv.org/abs/1402.2237) · [Fluid Framework white papers](https://github.com/microsoft/FluidFramework/blob/main/docs/content/whitepapers.md)

## Authorship and license

Daniel Bao set the product direction and constraints. Independent user validation remains pending. [Engineering log](docs/ENGINEERING_LOG.md) · [Design review](docs/design/audit.md)

The public commits record release snapshots under the project owner’s publishing account. The original development history and its workflow runs are private. The source packages contain the program and evaluation inputs from the recorded revisions. [Measured source and data](docs/SOURCE_REVISIONS.md)

Original project code is available under the MIT license. Self-hosted IBM Plex fonts and other dependencies retain their respective licenses. [Project license](LICENSE) · [Font licenses](web/public/licenses/)
