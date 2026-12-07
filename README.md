# IntentForge

Maya wants more free seats. Leo has a higher venue bill. Each request leaves this workshop with a $50 surplus. Together they leave a $50 gap.

IntentForge lets an organizer inspect the two requests, see which accepted decision they violate, and choose how to revise a working registration app. Each attendee keeps the price they were quoted.

[**Open the public workshop**](https://intentforge.danielb292749.workers.dev) · [Watch the 93-second walkthrough](https://intentforge.danielb292749.workers.dev/demo.html) · [Try the offline proof sheet](https://github.com/danielbao11/IntentForge/releases/download/v1.1.1/IntentForge-Offline-Demo.zip) · [Read the engineering experiment (PDF)](docs/evidence/IntentForge-Engineering-Experiment.pdf)

![Maya and Leo each have a $50 surplus alone. The workshop preview shows twelve free places and $750 in costs. The combined witness shows a $50 gap and three alternatives.](docs/design/review/workflows/witness-1440x900.png)

The v1.1.1 walkthrough follows the two requests from discussion to a stored $27 registration. The visual review also shows what happens when four attendees book at $25 before the decision is accepted. [Download the MP4](https://github.com/danielbao11/IntentForge/releases/download/v1.1.1/IntentForge-workshop-v1.1.1.mp4) · [Recording in the repository](docs/design/review/video/IntentForge-workshop.mp4) · [Captions](docs/design/review/video/workshop.vtt) · [Screenshots and verification](docs/design/review/README.md) · [Evaluation PDF in the repository](docs/evidence/IntentForge-Evaluation-v1.0.2.pdf)

**Check the decision yourself.** From a checkout with Node 24, run `npm run replay` for the original shortfall. Run `npm run replay -- eval/counterexamples/four-older-quotes.json` for the same revised price after four people book at $25. The checker recomputes what each contributor changed, the ticket revenue, and the resulting balance. [Witness inputs](eval/counterexamples) · [Release verification](docs/RELEASE.md)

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

Use Node 24. The experiment runs from a clean checkout without credentials or installed packages.

```sh
npm run experiment
```

Across 506 synthetic inputs, 138 pairs changed distinct fields and passed individually. Of those, 65 violated an accepted decision together. The structural baseline committed all 65. The full checker blocked all 65, and both arms committed all 73 valid combinations. The experiment includes a one-cent boundary case, eight changed-quote cases, independent SQLite writers and isolated browser sessions. [Engineering report](eval/experiment/REPORT.md) · [Downloadable PDF](docs/evidence/IntentForge-Engineering-Experiment.pdf) · [Case ledger](eval/results/interaction-cases.ndjson) · [Archived release evaluation](eval/REPORT.md)

**On 64 new synthetic requests answered by a locally run Qwen model, revision 17.2 matched 16 expected outcomes, up from 12 with revision 17.1.** Three of 40 actionable ticket prices had the right amount and citation, up from zero. All three came from documents. Both revisions missed the 20 prices stated directly. One more ambiguous request was classified as needing clarification. The scorer checks that response category. Whether its question would resolve the ambiguity requires separate review. Neither revision proposed an incorrect change. The public Cloudflare model's accuracy on this set remains unmeasured. [Fresh study and complete results](eval/price-transport-17-2/REPORT.md) · [Earlier 120-request study and recorded responses](eval/price-transfer-17/REPORT.md)

<details>
<summary>Earlier interpreter studies, model comparisons and regression results</summary>

**On 120 new synthetic requests, revision 17 and revision 16.2 each scored 21/120 on responses from a locally run Qwen model.** Neither produced a correctly sourced ticket price on the 80 actionable requests. Under a separate deterministic fixture, revision 17 scored 55/120, up from 53/120. Correctly sourced prices rose from 28/80 to 30/80. Both versions proposed the $14.91 household price and $20.60 whole-team total as individual tickets. The experiment applied neither draft. [Transfer study, model configuration and failures](eval/price-transfer-17/REPORT.md)

Revision 17.1 fixes those two unit errors. Replaying the same cases after diagnosis gave 57/120 with the fixture and 23/120 on the saved Qwen replies, with zero incorrect proposals in each condition. The fresh Cloudflare condition made zero of 120 planned calls after the account recorded free-allocation refusals. [Controlled replay](eval/price-transfer-17/results/post-study-17.1-controlled.json) · [Local-model replay](eval/price-transfer-17/results/post-study-17.1-local.json) · [Account observations](docs/WORKERS_AI_429.md)

On the 476 previously published requests, revision 17 recovered the 16 individual prices that revision 16.2 had withheld, including their supporting quotations. It also correctly identified four unsupported checkout changes. The comparison went from 456 to 476 exact outcomes, with zero incorrect proposals on these saved replies. These requests had already been used to diagnose the failures. [Archived comparison](eval/price-grounding-reserve/results/post-study-17.json)

**On 48 fresh synthetic requests, revision 16 matched 27 expected outcomes. Revision 15 matched 26 on the same model replies.** The count of correct prices with the required citation rose from 15/32 to 16/32. Both versions made one incorrect proposal. They treated a $72.31 price for a whole team as the price for one registration. The study ran against isolated inputs and applied no changes to a workshop. [Fresh reserve results and failures](eval/price-grounding-reserve/REPORT.md)

Revision 16 had matched 428/428 on previously published replies before the reserve test. The 16.1 follow-up rejected the team-price request and matched 28/48 on a replay of the reserve responses, with zero incorrect proposals. Sixteen actionable prices still received clarification requests. [Post-study replay](eval/price-grounding-reserve/results/post-study.json) · [Archived comparisons](eval/price-grounding-reserve/results/regression.json)

**On its earlier 120 fresh synthetic requests, revision 15 matched 78 expected outcomes. Revision 14 matched 55 on the same model replies.** Of the 80 requests that specified a ticket price, revision 15 proposed the correct amount with the required quotation on 47, up from 27. It asked for clarification on 18/20 ambiguous requests and identified 13/20 unsupported operations. It made zero incorrect proposals in this study. The model supplied the expected amount on 31 of the 33 actionable requests the application still missed. [Fresh study and all 42 misses](eval/price-grounding/REPORT.md) · [Failure analysis](eval/price-grounding/results/diagnosis.json)

Revision 15 recovered all 47 actionable prices that revision 14 missed in the last pricing study and correctly classified its seven missed unsupported requests. Across six studies it matched 308/308 expected outcomes on archived provider replies, up from 237/308. In a separate credential-free experiment with a simulated provider, revision 15 passed 156/156 generated transformations, up from 154/156. Both gains came from the same sentence pattern at two different prices. [Archived comparisons](eval/price-grounding/REPORT.md) · [Generated transformations](eval/price-grounding-metamorphic/REPORT.md)

Revision 14 recovered all twelve previously missed prices with their required quotations. In the larger fresh test, it produced 25/72 correct, cited price proposals. Revision 13 produced 17/72 on the same replies. Neither release produced an incorrect price proposal on the 108 requests. The model supplied the correct price in all 72 actionable replies. Revision 14 still asked for clarification on 46 and classified one as unsupported. [108-request pricing study](eval/price-expansion/REPORT.md)

In a held-out test of 72 synthetic pricing requests, **revision 13 proposed the exact price with the right source on 36/48 actionable requests**. Revision 11 did so on 3/48 and revision 12 on 4/48 using the same replies. Revision 13 succeeded on 18/24 prices supplied directly and 18/24 drawn from documents. It made zero proposals on the 24 ambiguous or unsupported requests. It still missed 12 supported prices, including a $22.66 handout price that revision 11 handled, and correctly explained only 5/12 unsupported requests. [72-request pricing confirmation](eval/price-confirmation/REPORT.md) · [Case-by-case results](eval/price-confirmation/results/scores.json)

The first pricing repair recovered all five known failures but showed **no net gain** on its own 60 fresh requests. Revisions 11 and 12 each produced 2/36 correct price proposals. The model had returned the expected price on every actionable request, including one response that also proposed an unrelated expense. The saved replies show where the server asked again or rejected a price. [60-request pricing study](eval/pricing/REPORT.md) · [Raw-output diagnosis](eval/pricing/results/diagnosis.json)

Revision 11 matched **24/40** fresh workshop requests. The previous version matched **21/40** on the same replies. Revision 11 gained one dropdown and two explanations for unsupported form edits. Both versions missed all five actionable future-price requests. All 40 cases, including the 16 both missed, can be replayed locally. [Generalization study](eval/generalization/REPORT.md) · [Per-case results](eval/generalization/results/scores.json)

Revision 10 matched **9/12** previously unseen requests, compared with **7/12** for its predecessor and **6/12** for the original research version on the same cases. Replaying identical model replies isolated two improvements in how the server grounds values. Three requests still failed in that release. [Revision 10 transfer study](eval/transfer/REPORT.md) · [Raw responses](eval/transfer/results/receipts.ndjson)

The interpreter follow-up retained all 56 original observations and tested three versions on the same 16 fresh workshop requests. Revision 9 matched 10/16, the previous production revision matched 0/16, and the original study revision matched 9/16. The report shows all six missed tasks and their raw responses. [Fresh comparison](eval/fresh/REPORT.md) · [Diagnosis of the original failures](eval/experiment/INTERPRETER-DIAGNOSIS.md)

All 56 frozen language trials ran on Workers Free. Of 28 requests observed under both conditions, the model matched the task on 7 with the shared brief and 8 with only the request. Both matched on 4, and both missed on 17. On one held-out request, the model quoted “eleven seats” and proposed 19. The offline experiment checks every trial against the frozen answer and reproduces the failure analysis. [Final language results](eval/experiment/LANGUAGE-RESULTS-2026-12-06.md) · [Receipt audit](eval/results/language-audit-2026-12-06.json) · [Live collection record](eval/LIVE.md)

</details>

The Markdown report and PDF are generated from the saved measurements. On the current main branch, run `npm ci`, `npx playwright install chromium` and `npm run experiment:report` to regenerate both.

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

The public workshop serves revision 17.2 on Cloudflare Workers Free. In an existing room, a contributor selected the $39.06 paid-place rate from the workshop listing alongside an unrelated $69 amount. An organizer approved and applied the new price. The next registration received $39.06 and the five earlier quotes survived. Two shared-ticket requests and a request for multiple price tiers were declined before inference. These checks made zero hosted model calls. [Current release](docs/RELEASE.md#released-interpreter-v172) · [Hosted observations](docs/evidence/v17-2-hosted.json)

In the revision 15 hosted check, a contributor asked for the admission price on a blue sign. The sign quoted $32.74 and a separate supplies slip quoted $43.25. The live interpreter proposed $32.74 and cited the sign. The organizer reviewed and applied it, the next attendee received $32.74, and three earlier registrations kept their quoted prices. [Hosted release evidence](docs/RELEASE.md#released-interpreter-v15)

In the December 2 hosted check, two independent editor sessions submitted the allocation and expense proposals to the hosted interpreter in the same room. Both included the expected operation and exact source quotation. Their combined preview showed a $50 shortfall. A simulated organizer explicitly approved the $27 ticket and applied both changes, producing a $6 surplus. Earlier model failures, measured timings and usage are recorded alongside the successful run. [v1.1.1 release assets](https://github.com/danielbao11/IntentForge/releases/tag/v1.1.1) · [December 2 hosted verification](docs/HOSTED_VERIFICATION.md#two-editors-submitting-live-application-requests)

In release 1.0.2, a live editor asked for 12 or 15 free seats. Even when the model chose a reading, the app held the two values for the editor. Selecting 15 created a pending proposal with the editor’s reply as its source. Each step used one model attempt. The app also recovers the original room and session if the browser loses a successful creation or invitation response. [Release 1.0.2 observations](docs/HOSTED_VERIFICATION.md#release-102-verification)

Maya and Leo's guided requests are curated. To try your own request, open **Propose change** and choose the live interpretation option. The room enforces daily inference budgets. If a price request needs clarification or reaches its quota, a contributor can select the exact amount and passage, then choose **Propose selected price**. The new human proposal links back to the original request and requires organizer approval. The standalone proof sheet runs the same checks entirely in the browser. Use fictional attendee names. Planning assumes all remaining paid seats sell at the candidate price and excludes waitlisted seats, fees, taxes, refunds and donations. Rooms expire after 24 hours. [Operation and recovery](docs/OPERATIONS.md)

Prior work on invariants under composition and reviewable collaborative artifacts informed this workshop experiment. [Coordination Avoidance in Database Systems](https://arxiv.org/abs/1402.2237) · [Fluid Framework white papers](https://github.com/microsoft/FluidFramework/blob/main/docs/content/whitepapers.md)

## Authorship and license

Daniel Bao set the product direction and constraints. Independent user validation remains pending. [Experiment methods and contributions](eval/experiment/REPORT.md) · [Engineering log](docs/ENGINEERING_LOG.md) · [Design review](docs/design/audit.md)

The public commits record release snapshots under the project owner’s publishing account. The original development history and its workflow runs are private. The source packages contain the program and evaluation inputs from the recorded revisions. [Measured source and data](docs/SOURCE_REVISIONS.md)

Original project code is available under the MIT license. Self-hosted IBM Plex fonts and other dependencies retain their respective licenses. [Project license](LICENSE) · [Font licenses](web/public/licenses/)
