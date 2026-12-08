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
| How often does ordinary language produce an exact, sourced proposal? | In 300 synthetic requests, released 18.1 produced 11/180 correct, sourced edits on valid requests. Research 23.2 produced 12/180. [Full results](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/source-intent-300/RESULTS.md) |

On 180 valid requests in a fresh 300-case local-model study, released 18.1 produced 11 exact drafts with the right source. Research revisions 23.1 and 23.2 each produced 12. Revision 23.2 drafted five changes on requests that needed clarification or were outside scope. The public app continues to use 18.1. [Full results](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/source-intent-300/RESULTS.md) · [Reproduce the comparison](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/source-intent-300/REPRODUCTION.md)

The model had the right field and value on 94 of the 168 valid misses. In 66 it gave no citation. When the contributor explicitly supplied the field, value and evidence, the corrected research editor saved all 168 edits and preserved earlier registration data after reopening. The original editor saved 81 because it rejected multiline source documents. [Inspect the actual replies](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/source-intent-300/supplemental/README.md) · [Before-and-after room records](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/structured-recovery-300/README.md)

Revision 23.3.1 corrected all five wrong drafts on replay and retained every previously exact result from 23.2 across 5,736 disclosed cases. A separate 64-case diagnostic found seven more out-of-scope drafts and verified their correction. [Case-by-case repairs](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/interpreter-followup-23-3/README.md) · [Room diagnostic](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/workshop-scope-probe/retrospective-23-3-1/README.md) · [Printable engineering report](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/docs/evidence/IntentForge-Interpretation-and-Recovery.pdf)

### Using the exact storage key on a registration question

If the agreed field is called “Pen repair level” and the source assigns the key `pen-repair`, deriving `pen-repair-level` from the label changes its identity. The opt-in reader can now preserve the literal key, label, ordered choices and source version. It saved all 10 previously missed valid definitions in one disclosed study and held all 10 protected requests. [Run a source-defined example](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/docs/reviewer-request.md#try-a-signed-off-registration-question) · [Reproduce the original and repaired rooms](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-20/retrospective-23-4-1/README.md)

On 40 new synthetic requests with the model disabled, neither 23.4 nor 23.4.1 automatically saved an exact field on the 20 valid requests. Both produced zero incorrect drafts on 20 controls. When given the contributor’s field and selected source, the structured editor saved all 20 valid changes on both versions. The organizer approved each change, a new attendee submitted an answer, and earlier quotes and answers survived reopening. These runs used synthetic contributor selections. [Independent comparison](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-40/README.md) · [Contributor-selected fields](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-40/supplemental/structured/README.md) · [Complete workshop review](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/docs/evidence/IntentForge-Workshop-Final-Review.pdf)

Enabling the local Qwen model on those same 40 requests yielded zero exact proposals on the 19 previously provider-dependent valid cases. Each model reply was valid JSON. Four included the correct key, label and ordered options, but none supplied the complete operation with the required citation. The run used 26 physical local calls. [Actual model replies and recorded replay](https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/named-dropdown-40/local-inference/README.md)

<details>
<summary>Earlier interpreter studies and the original systems evaluation</summary>

On 144 supported edits in 240 new synthetic requests, interpreter 18.1 produced 5 exact, cited drafts, revision 23 produced 5, and revision 23.1 produced 5. Across 96 protected inputs, 23.1 proposed 2 edits. Its total number of incorrect proposals across all 240 inputs was 3. Revision 23.1 missed a release condition. The public workshop continues to use interpreter 18.1. [Try an arbitrary request locally](https://github.com/danielbao11/IntentForge/blob/9a06124892b2c90f1eca403538f02bd2580f1100/docs/reviewer-request.md) · [Six simple requests you can edit](https://github.com/danielbao11/IntentForge/blob/9a06124892b2c90f1eca403538f02bd2580f1100/docs/reviewer-request.md#six-requests-you-can-change) · [Printable research evaluation](https://github.com/danielbao11/IntentForge/blob/9a06124892b2c90f1eca403538f02bd2580f1100/docs/evidence/IntentForge-Workshop-Interpretation-23-1.pdf)

Revision 22.2 missed the preregistered release conditions. The public workshop continues to use v1.1.4 with interpreter 18.1. Its 5 wrong drafts included 0 new or changed errors. [Working research checkout](https://github.com/danielbao11/IntentForge/tree/research/source-first) · [Research PDF](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/docs/evidence/IntentForge-Research-22-2-840.pdf) · [Inspect the misses](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-transfer-840/DIAGNOSIS.md)

When a contributor supplied the intended field, value and source, the research editor saved all 468 previously missed valid edits as pending proposals with the selected source sentence. The same typed operations worked in the deployed structured editor. [Human-selection evidence](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/structured-recovery-840/README.md)

A later opt-in repair recovered the standing $74.61 price and the exact optional-field key, and removed four drafts on requests that needed a question or an unsupported response. On the same disclosed cases, it produced 38/504 exact valid drafts and zero wrong proposals, leaving 466 valid edits unresolved. The repair has no fresh accuracy estimate. [Six-case correction and reproduction](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-remediation-22-3/README.md) · [Original observations](https://github.com/danielbao11/IntentForge/blob/c391c88a1a39b8fbb35a17f154abb31325fd224c/eval/interpreter-transfer-840/RESULTS.md)


On the earlier 720 requests the deployed interpreter completed 58/432 valid edits and candidate 22.1 completed 54/432. Candidate 22.1 introduced 0 new or changed wrong drafts and lost 4 previously exact responses. The public workshop remains on 18.1. [Why requests were missed](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/eval/interpreter-transfer-720/DIAGNOSIS.md) · [Decision and release criteria](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/eval/interpreter-transfer-720/release-decision.json)

The research editor also lets a contributor recover a failed request by choosing the field, value and passage. Given the intended choices, it saved the pending edit and exact citation on all 378 valid requests missed in this comparison. Both editors stored the supplied typed operation on 378/378. This measures storage and provenance after a person supplies the answer. [Independent research PDF](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/docs/evidence/IntentForge-Research-22-1-720.pdf) · [Contributor-selected citation audit](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/eval/structured-recovery-378/README.md) · [Research recording](https://github.com/danielbao11/IntentForge/blob/e588d1bbea0821e47df643d4a2c53eea1747c6a2/docs/visual-qa/recording-22-1/README.md)


On 600 new synthetic workshop requests with a local model, released interpreter 18.1 completed 33/360 valid changes with the expected operation and source. Candidate 21.2 completed 39/360. Wrong drafts across all cases went from 19 to 13. The candidate introduced 0 new or changed wrong drafts and lost 5 earlier exact outcomes. It missed the registered release conditions. The public app stays on v1.1.4. [600-case results](https://github.com/danielbao11/IntentForge/blob/c389d7aec9bc81b0ada10a6722ac88578f679e75/eval/interpreter-confirmation-600/RESULTS.md) · [Earlier 480-case comparison](eval/interpreter-resolution-480/RESULTS.md) · [480-case miss analysis](eval/interpreter-resolution-480/FAILURE-ANALYSIS.md)

After disclosure, revision 21.3 restored five valid capacity decisions and two explicitly named form fields on the same 600 requests. Incorrect drafts fell from 13 to zero, with no previously exact result lost. It produced an exact, sourced edit on 46/360 valid requests. This is a retrospective fix. Production remains on 18.1. [Correction, case traces and replay](https://github.com/danielbao11/IntentForge/tree/d58dc0b5ad09831a5e36a453306911dd85b9098a/eval/interpreter-remediation-21-3)

In the separate explicit-selection workflow, a contributor supplied the intended source and amount. The research chooser saved all 135/135 intended pending prices, up from 109/135. The accepted ticket stayed at $25. This measures what a knowledgeable contributor can select. [135-case human-selection audit](https://github.com/danielbao11/IntentForge/blob/c389d7aec9bc81b0ada10a6722ac88578f679e75/eval/price-choice-recovery/FRESH-METHOD.md) · [Research recording](https://github.com/danielbao11/IntentForge/tree/c389d7aec9bc81b0ada10a6722ac88578f679e75/docs/visual-qa/recording-21-2)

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
- When **Live AI** contains a directly quoted future ticket price, **Choose a ticket price from this request** opens the original passages before any model call. In v1.1.4, write decimal USD amounts such as **$36.14** and check the displayed amount. The chooser can truncate a compound expression such as “36 dollars and 14 cents” to $36.00. Every amount starts unselected. The contributor chooses the amount and passage, then selects **Propose selected price**. This produces a human-authored pending proposal that the organizer can review. [Browser regression](tests/browser-price-confirmation.mjs)
- The evaluations use synthetic scenarios. Customer demand, production-scale reliability and independent user validation remain open. [Organizer study protocol](docs/design/usability.md)
- Bailis and colleagues formalize when independently valid states can merge while preserving invariants. Fu and Simons describe collaborative artifacts with typed, reviewable edits. This workshop connects a bounded proposal to its business consequence and the records a human reviewed. [Coordination Avoidance in Database Systems](https://www.vldb.org/pvldb/vol8/p185-bailis.pdf) · [Fluid Framework position paper](https://github.com/microsoft/FluidFramework/blob/main/docs/content/whitepapers/collaborative-human-ai-artifacts.mdx)

## Contributions and license

Daniel Bao set the product direction and constraints. AI assistance contributed substantially to implementation, test and evaluation development, documentation and release preparation. Public commits record release snapshots under the project owner’s publishing account. [Experiment methods and contributions](eval/experiment/REPORT.md) · [Engineering log](docs/ENGINEERING_LOG.md) · [Measured source revisions](docs/SOURCE_REVISIONS.md)

Original project code is available under the MIT license. Self-hosted IBM Plex fonts and other dependencies retain their respective licenses. [Project license](LICENSE) · [Font licenses](web/public/licenses/)
