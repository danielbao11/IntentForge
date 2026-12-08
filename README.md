# IntentForge

Maya wants more free workshop seats. Leo has a higher venue bill. Each request leaves a $50 surplus. Together they leave a $50 gap, even though they change different fields.

IntentForge lets contributors propose changes to a working registration app. The organizer can trace a funding gap back to both requests, inspect the team’s accepted rule, and decide which commitment to revise.

[**Open the live workshop**](https://intentforge.danielb292749.workers.dev/) · [**Watch the captioned demo**](https://intentforge.danielb292749.workers.dev/demo.html) · [Read the release evaluation](eval/RELEASE.md) · [PDF](https://intentforge.danielb292749.workers.dev/evaluation.pdf)

![Two pending requests beside the working registration form. Each shows a $50 surplus alone. The combined preview shows 28 paid places × $25 against $750 in costs, with three alternatives to close the $50 gap.](docs/design/review/workflows/hosted-witness-1440x900.png)

## Try the decision

1. Open the workshop without creating an account. The room starts with 40 places, eight free tickets, a $25 paid ticket and $650 in planned costs. Maya’s and Leo’s requests are curated examples. Select **Compare 2 changes**. **Read source** opens the team’s accepted funding rule.
2. Choose **Set ticket to $27**. Record a reason for replacing the $25 decision. Select **Review updated terms**, **Approve these terms** and finally **Accept revision**. The 28 paid places now cover the $750 cost with $6 to spare at full capacity. Register a fictional attendee and open **Records** to see the new quote.
3. Challenge the decision. On the interactive proof sheet, select **Preview a replacement price**. Try three bookings already sold at $25, then four. The fourth booking leaves $748 in projected revenue and a $2 shortfall. In the shared workshop, a change to the booking evidence requires fresh approval. [Open the proof sheet](https://intentforge.danielb292749.workers.dev/guided.html) · [Offline proof sheet](https://github.com/danielbao11/IntentForge/releases/download/v1.1.4/IntentForge-Offline-Demo.zip)

To propose your own number, select **Propose change → Structured edit → Planned cost**. For example, in a new workshop, enter $683.42 and a reason. At full capacity this leaves $116.58. The organizer can review that draft while the accepted cost stays at $650.

To try independent sessions, use **Share room** and open an editor invitation in a second browser profile. To try a compatible change, propose an optional experience-level dropdown, accept it, and submit an answer. Older registrations keep their original quotes and answers. The 93-second film was captured on v1.1.2 and is mirrored unchanged in v1.1.4. [Download the demo MP4](https://github.com/danielbao11/IntentForge/releases/download/v1.1.4/IntentForge-workshop-v1.1.4.mp4) · [English captions](docs/design/review/video/workshop.vtt) · [Design decisions and screenshots](docs/design/review/README.md)

## Interpreting a contributor’s workshop request

On 180 valid requests, the released interpreter returned 11 exact drafts with the right source. Research revisions 23.1 and 23.2 each returned 12. The new version produced 5 wrong drafts in 300 cases, including 5 drafts on the 120 requests that needed clarification or exceeded the workshop’s scope. Revision 23.2 missed the predeclared release conditions. The public workshop continues to use interpreter 18.1. [Casewise comparison](eval/source-intent-300/RESULTS.md) · [Offline reproduction](eval/source-intent-300/REPRODUCTION.md) · [Printable evaluation](docs/evidence/IntentForge-Workshop-Interpretation-23-2.pdf)

After that experiment, revision 23.3.1 stopped all five incorrect drafts when replayed against the original model replies. Across 5,736 disclosed cases it retained every previously exact result from 23.2. In a separate 64-case room diagnostic it kept all 13 previously exact valid drafts and stopped seven incorrect ones. These repairs use disclosed cases. The original fresh score still determines the release decision. [Historical replay](eval/interpreter-followup-23-3/README.md) · [Room diagnostic](eval/workshop-scope-probe/retrospective-23-3-1/README.md) · [Interpretation and recovery report](docs/evidence/IntentForge-Interpretation-and-Recovery.pdf)

### Using the exact storage key on a registration question

If the agreed field is called “Pen repair level” and the source assigns the key `pen-repair`, deriving `pen-repair-level` from the label changes its identity. The opt-in reader can now preserve the literal key, label, ordered choices and source version. It saved all 10 previously missed valid definitions in one disclosed study and held all 10 protected requests. [Run a source-defined example](docs/reviewer-request.md#try-a-signed-off-registration-question) · [Reproduce the original and repaired rooms](eval/named-dropdown-20/retrospective-23-4-1/README.md)

On 40 new synthetic requests with the model disabled, neither 23.4 nor 23.4.1 automatically saved an exact field on the 20 valid requests. Both produced zero incorrect drafts on 20 controls. When given the contributor’s field and selected source, the structured editor saved all 20 valid changes on both versions. The organizer approved each change, a new attendee submitted an answer, and earlier quotes and answers survived reopening. These runs used synthetic contributor selections. [Independent comparison](eval/named-dropdown-40/README.md) · [Contributor-selected fields](eval/named-dropdown-40/supplemental/structured/README.md) · [Complete workshop review](docs/evidence/IntentForge-Workshop-Final-Review.pdf)

Enabling the local Qwen model on those same 40 requests yielded zero exact proposals on the 19 previously provider-dependent valid cases. Each model reply was valid JSON. Four included the correct key, label and ordered options, but none supplied the complete operation with the required citation. The run used 26 physical local calls. [Actual model replies and recorded replay](eval/named-dropdown-40/local-inference/README.md)

The structured editor saved the exact pending change and its source for all 168 valid misses when supplied with the contributor’s selection. An earlier run failed on 87 pasted notes because the source endpoint rejected line breaks. Both runs are available. [Structured review before and after the fix](eval/structured-recovery-300/README.md) · [Five incorrect automatic drafts](eval/source-intent-300/supplemental/README.md)

<details>
<summary>Earlier workshop-language experiments</summary>

### The 240-request comparison

On 144 supported edits in 240 new synthetic requests, interpreter 18.1 produced 5 exact, cited drafts, revision 23 produced 5, and revision 23.1 produced 5. Across 96 protected inputs, 23.1 proposed 2 edits. Its total number of incorrect proposals across all 240 inputs was 3. Revision 23.1 missed a release condition. The public workshop continues to use interpreter 18.1. [Casewise results](eval/source-intent-240/RESULTS.md) · [Offline reproduction](eval/source-intent-240/REPRODUCTION.md) · [Printable evaluation](docs/evidence/IntentForge-Workshop-Interpretation-23-1.pdf)

On the 139 valid requests the interpreter missed, a contributor could select the intended edit and its source and save it in all 139 rooms. The automated replay supplied those selections from the case manifest. The organizer still had to approve each change. [All 139 stored drafts](eval/structured-recovery-240/README.md) · [What the model returned](eval/source-intent-240/supplemental/README.md)

### The 144-request comparison

On 96 supported edits among 144 new synthetic requests, the released interpreter produced 7 exact cited drafts, the previous research interpreter produced 7, and revision 23 produced 7. Revision 23 produced one incorrect draft across 144 requests and proposed changes on 1 of 48 protected controls. The fresh local model comparison missed the promotion thresholds. The public workshop continues to run v1.1.4 with interpreter 18.1. [Measured results](eval/source-intent-144/RESULTS.md) · [Replay all three versions](eval/source-intent-144/REPRODUCTION.md)

### The 840-request comparison

On 504 supported edits in 840 fresh synthetic requests, the shipped interpreter 18.1 produced 36 exact proposals with the authorized source. Research revision 22.2 produced 36. Wrong drafts across all 840 requests went from 9 to 5. It gained 1 correct valid edit and lost 1 previously exact response. It introduced 0 new or changed wrong drafts. It proposed edits on 4 of 336 protected controls. Revision 22.2 missed the preregistered release conditions. The public workshop continues to use v1.1.4 with interpreter 18.1. [Paired results](eval/interpreter-transfer-840/RESULTS.md) · [Inspect the misses](eval/interpreter-transfer-840/DIAGNOSIS.md) · [Replay the observations](eval/interpreter-transfer-840/REPRODUCE.md) · [Printable research report](docs/evidence/IntentForge-Research-22-2-840.pdf)

On the earlier 720 disclosed requests, the same repair recovered four lost capacity decisions and removed the 34 incorrect drafts made by revision 22.1. It produced 65/432 exact valid edits there. Those cases informed the repair. [Original 720-case report](eval/interpreter-transfer-720/RESULTS.md) · [Replaying the correction](eval/interpreter-remediation-22-2)

When a contributor already knows the intended field and value, the research editor lets them choose the exact source passage for a pending edit. On all 468 valid requests missed in the 840-case study, it saved the pending typed edit and the full selected source sentence when supplied by the contributor. The dedicated price chooser offered 152/153 complete price quotations, up from 77/153 in production. [Reopened SQLite rooms and the missing quote](eval/structured-recovery-840) · [Earlier price-selection measurements](eval/price-chooser-words) · [Research workflow recording](docs/visual-qa/recording-22-1) · [Desktop and phone proof](docs/visual-qa/replication-workshop)

After disclosure, the opt-in 22.3 interpreter recovered the standing $74.61 price and the exact `handle` dropdown key. It also stopped four edits to the wrong workshop setting. On the same 840 requests, exact supported drafts rose from 36 to 38 of 504 and wrong drafts fell from five to zero. Another 466 valid edits lacked an exact proposal. These cases informed the repair. In the later 144-request study it produced seven exact drafts on 96 supported edits. The default automatic interpreter in this research checkout remains 22.2, and the public Worker runs 18.1. [Six original failures and their fixes](eval/interpreter-remediation-22-3/README.md) · [153 contributor-selected price literals](eval/price-chooser-840-followup/README.md)

</details>

## Reproduce the result

From a checkout with Node 24, these commands run without package installation, credentials or model calls.

```sh
npm run replay
npm run replay -- eval/counterexamples/four-older-quotes.json
npm run experiment
```

The first two commands recompute the −$50 and −$2 witnesses. The experiment repeats the comparison against an independent oracle and checks archived observations. To inspect a witness exported from the app, pass its file path to the same replay command. Its unsigned JSON records the inputs needed to reproduce the calculation. [Engine entry point](packages/semantic-engine/index.ts) · [Benchmark and reproduction harness](eval/experiment/reproduce.mjs) · [Portable counterexamples](eval/counterexamples) · [Independent oracle](eval/oracle.mjs)

| Question | Measured result |
| --- | --- |
| Can a structurally compatible pair break an accepted decision? | Of 506 synthetic inputs, 138 distinct-field pairs passed individually. Both arms accepted all 73 valid combinations. The structural baseline accepted all 65 violating combinations. The full checker blocked all 65. [Case ledger and exclusions](eval/results/interaction-cases.ndjson) |
| Does the original approval survive later bookings? | The candidate stayed identical in eight paid-booking cases. The room rejected all eight old approvals. Three of the eight still met the funding rule, illustrating the cost of asking for review again. [Approval comparison](eval/experiment/REPORT.md#the-candidate-stayed-the-same-the-evidence-changed) |
| How often does ordinary language produce an exact, sourced proposal? | In 300 synthetic requests, released 18.1 produced 11/180 correct, sourced edits on valid requests. Research 23.2 produced 12/180. [Full results](eval/source-intent-300/RESULTS.md) |

The two independent scorers agreed on all reported counts and the release decision. All 1,680 scheduled results replay from the saved local model replies. The 840 inputs represent 140 authored situations with six related variants each. From a full Git clone with Node 24 and Python 3, run `python3 -B eval/publication/verify-840.py` to reproduce the archived comparison and report. [Method and scope](eval/interpreter-transfer-840/REPRODUCE.md)

<details>
<summary>Earlier interpreter studies and the original systems evaluation</summary>

[300-case study](eval/interpreter-resolution-300/RESULTS.md) · [360-case study](eval/interpreter-resolution-360/RESULTS.md) · [420-case interrupted collection and repeat](eval/interpreter-resolution-420/recovery/RESULTS.md) · [64-case pricing diagnostic](eval/price-transport-17-2/REPORT.md)

Two further local comparisons tested candidate interpreters on 40 and 32 new requests. They improved task matches from 6/40 to 21/40 and from 6/32 to 11/32, while introducing two and one incorrect proposals respectively. Neither candidate shipped. A fresh-clone replay with Node 24, Git and Python 3 uses `node eval/citation-followup/replay.mjs`. [Paired studies and failures](eval/citation-followup/REPORT.md) · [40-request study](eval/citation-followup/v17.3/DESIGN.md) · [32-request confirmation](eval/citation-followup/v17.4/DESIGN.md)

On 240 fresh synthetic requests, the released 18.1 interpreter returned the exact edit and citation on 27/144 valid requests. The 18.2 candidate returned 27/144. Both versions made the same incorrect proposal on one case. The candidate introduced zero new wrong proposals and preserved every previously correct outcome. The candidate missed the preregistered release criteria. Version 18.1 remains the production interpreter. [240-request comparison, failures and replay](eval/interpreter-citation-240/RESULTS.md)

On 200 fresh synthetic workshop requests (120 valid, 80 controls), interpreter 18.1 produced the exact requested change with the right citation on 14/120 valid requests, compared with 13/120 for the released 17.2.1 interpreter. It retained 1 identical incorrect proposal from the prior version. No newly wrong proposals appeared, and it retained every previously exact result. The model fallback used local Qwen. These rates apply to this set and model. [Fresh confirmation and remaining misses](eval/interpreter-confirmation-200/RESULTS.md) · [Earlier candidate that failed its release criteria](eval/interpreter-holdout-160/RESULTS.md)

The current release evaluation distinguishes fresh verification from historical model runs. The original study describes the matched structural baseline, frozen cases, failures and prior work. Its PDF captures the measurements available at the time. [Release evaluation](eval/RELEASE.md) · [Original experiment](eval/experiment/REPORT.md) · [Original experiment PDF](docs/evidence/IntentForge-Engineering-Experiment.pdf) · [Completed hosted language comparison](eval/experiment/LANGUAGE-RESULTS-2026-12-06.md) · [Earlier 120-request transfer study](eval/price-transfer-17/REPORT.md)

</details>

## Run the full application

Use Node 24 and npm from the repository root.

```sh
npm ci
npm run build
npm start
```

To try your own natural-language request without credentials, run `npm run review:request -- 'Reserve 10 free places for this workshop.'`. The receipt shows the pending edit, its evidence and the accepted workshop. [Use a source note or a local model](docs/reviewer-request.md)

Open the local workshop. Room state persists in SQLite. During development, `npm run dev` starts both the local authority and Vite. [Local workshop](http://127.0.0.1:8787) · [Setup, storage and recovery](docs/OPERATIONS.md)

To run the application, Worker and browser checks, use the following commands after installing dependencies and building the client. The video playback check also uses desktop Chrome’s H.264 decoder. CI includes independent Python audits of the saved model results.

```sh
npm run lint
npm run check
npm test
npm run eval
npm run test:worker
npx playwright install chromium
npm run test:browser
npm run test:demo
```

[CI commands](.github/workflows/check.yml) · [Requirements and tests](docs/TRACEABILITY.md) · [Release verification](docs/RELEASE.md)

## How a request becomes a revision

| Component | Responsibility |
| --- | --- |
| [Workshop client](web/) | Shows attributed requests, original sources and changed fields beside the working form. The preview leaves the accepted application usable. |
| [Interpreter boundary](docs/adr/003-provider-boundary.md) | Takes one bounded request and its source context. The server validates proposed operations and citations. A clarification leaves the decision with the contributor. |
| [TypeScript consistency engine](packages/semantic-engine/) | Composes typed edits and checks the accepted decisions using integer cents and existing quoted prices. Produces alternatives and a replayable witness. |
| [Room authority](server/) | Verifies role and session, then binds approval to the exact candidate and evidence. It rechecks both inside the transaction that writes the decision, application revision and ordered event. Retries bind to their original payload. |
| [Cloudflare Worker](worker/) | Routes each room to its SQLite Durable Object, handles WebSocket sessions and reserves each physical inference attempt against the shared budget. |

The checker runs in the browser for the standalone proof sheet and on the authority for changes to a shared room. The model cannot authorize or apply an edit. Treat invite links as credentials and documents as untrusted text. [Room transaction design](docs/adr/001-room-authority.md) · [Approval and evidence binding](docs/adr/002-exact-review.md) · [HTTP contracts](server/api.md)

## Operating limits and prior work

- The workshop models ticket revenue at full capacity. It assumes the remaining paid seats sell at the candidate price. It excludes waitlisted seats, fees, taxes and refunds. Use fictional attendees. Rooms expire after 24 hours.
- Hosted interpretation requires available Workers Free quota. In the v1.1.2 operational check, two hosted replies produced zero usable proposals. v1.1.4 reads bounded explicit instructions from the original request before using the existing model fallback. The 17.2.1 deterministic guards refuse recognized payment-collection and companion-ticket requests before inference. A standalone request for the already accepted number of free places returns an attributed clarification with the current counts. It consumes zero attempts. [Earlier live check](docs/evidence/v1.1.2-reviewer-check.json) · [API contract](server/api.md) · [Provider limits](docs/WORKERS_AI_429.md)
- When **Live AI** contains a directly quoted future ticket price, **Choose a ticket price from this request** opens the original passages before any model call. Every amount starts unselected. The contributor chooses the amount and passage, then selects **Propose selected price**. This produces a human-authored pending proposal that the organizer can review. [Browser regression](tests/browser-price-confirmation.mjs)
- The evaluations use synthetic scenarios. Customer demand, production-scale reliability and independent user validation remain open. [Organizer study protocol](docs/design/usability.md)
- Bailis and colleagues formalize when independently valid states can merge while preserving invariants. Fu and Simons describe collaborative artifacts with typed, reviewable edits. This workshop connects a bounded proposal to its business consequence and the records a human reviewed. [Coordination Avoidance in Database Systems](https://www.vldb.org/pvldb/vol8/p185-bailis.pdf) · [Fluid Framework position paper](https://github.com/microsoft/FluidFramework/blob/main/docs/content/whitepapers/collaborative-human-ai-artifacts.mdx)

## Contributions and license

Daniel Bao set the product direction and constraints. AI assistance contributed substantially to implementation, test and evaluation development, documentation and release preparation. Public commits record release snapshots under the project owner’s publishing account. [Experiment methods and contributions](eval/experiment/REPORT.md) · [Engineering log](docs/ENGINEERING_LOG.md) · [Measured source revisions](docs/SOURCE_REVISIONS.md)

Original project code is available under the MIT license. Self-hosted IBM Plex fonts and other dependencies retain their respective licenses. [Project license](LICENSE) · [Font licenses](web/public/licenses/)
