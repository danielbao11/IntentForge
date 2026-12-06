# Hosted workshop verification

## Public reading and playback in 1.1.1

Worker version `07734498-d7a3-4ec0-bbd2-4a041760d64c` serves the release on the same Free account. The signed-out 1.1.0 review found that a 256-byte MP4 range request returned HTTP 200 and all 3,027,421 bytes. The film played but dragging the timeline restarted it in Chrome. Release 1.1.1 lets the browser seek within one complete download and offers the release download if playback fails.

The stable evaluation URL returned HTTP 200 with the PDF content type. Its 341,740 bytes match the four-page v1.0.2 report, SHA-256 `6bc4e4a1b9aad9f46fc6713c37d42721097196de0128198da3ece194bf876bc0`. The captioned film retains SHA-256 `a40fdcb451e78c1f476ae9e15fa46e16a1221bb2ada96fc70fa743176966d69d`. [Watch the film](https://intentforge.danielb292749.workers.dev/demo.html) · [Read the report](https://intentforge.danielb292749.workers.dev/evaluation.pdf)

On the reviewed public workshop, two independent browser sessions checked the combined $50 gap and the $27 price decision. Four $25 registrations invalidated the organizer’s reviewed $6 surplus. Rechecking showed $100 in original quotes and $648 from the remaining paid places against the $750 cost, leaving a $2 gap. The signed-out visitor check also accepted a fresh revision and reloaded the saved $27 registration. These checks made zero model calls.

## Reviewed workshop release 1.1.0

On December 5, 2026 (Pacific), the deployment account’s Workers plans page showed **Free** as the current plan. Release 1.1.0 updated the existing Worker to version `06e34c90-4940-496b-ae19-f832c041d679`. It kept the existing room and quota Durable Objects and the capped model binding. The deployment and visitor checks use static assets, deterministic previews and fictional registrations. No paid service or plan upgrade was activated.

A fresh browser registered one fictional attendee at $25 immediately before the rollout. The same room loaded the revised frontend afterward and displayed exactly one record with its original $25 quote. The captioned walkthrough is served from the same Worker as the registration app. The evaluation PDF records the earlier v1.0.2 measurements. [Workshop](https://intentforge.danielb292749.workers.dev) · [Walkthrough](https://intentforge.danielb292749.workers.dev/demo.html) · [Release evaluation archive](evidence/IntentForge-Evaluation-v1.0.2.pdf)

## Original launch

The public workshop runs on Cloudflare Workers Free with SQLite-backed Durable Objects. On December 2, 2026, two independent editor sessions produced source-linked live proposals against the same workshop revision. The resulting $50 shortfall stayed in preview until a simulated organizer explicitly revised the ticket price and accepted the combined change. A separate browser check verified the $2 shortfall when four attendees already held $25 quotes. [Open the workshop](https://intentforge.danielb292749.workers.dev)

## Plan and deployment

The Cloudflare Workers plans view for the selected account identified **Free** as the **Current plan**. The deployment used the account's existing `workers.dev` subdomain. The first version enabled public assets and room storage. The second added the Workers AI binding after the storage check passed. No payment method, paid model, credit purchase or plan upgrade was used.

| Deployment | Cloudflare Worker version | Observed check |
| --- | --- | --- |
| Storage only | `84610d75-59bc-4f0c-bbf3-951c72bea46c` | Room creation returned HTTP 201. An idempotent retry of the fictional paid registration left one record with its original $25 quote. The registration event appeared in ordered replay. |
| Storage and live AI | `956ad172-1f13-4040-b527-10e081887de4` | The live request produced a typed, attributed proposal. The public browser check exercised independent sessions and stale evidence. |
| Fixed paired evaluator | `35a19a9d-73da-4dd6-bb92-13140efc5e09` | Source revision `4f3671c` ran two frozen holdout cases in each input condition. |
| Explicit dollar validation | `437fc14d-7be4-4267-a247-3057df33389c` | Revision `3e8d910` ran the two-editor application check with production prompt v3. |
| Provider schema check | `d30b290f-093f-44ea-84e9-df756399e5a8` | Revision `0384ac1` attempted the first application request with the v4 provider configuration. |
| JSON-object production path | `a3e6b0a2-2bdd-4dfe-9578-54635aa43d3c` | Revision `61d3387` restored JSON-object mode and ran both editor requests with production prompt v5. |
| Source-backed numeric proposals | `929438c3-9533-45ca-8703-b430490612cf` | Revision `ecdcb98` ran both editor requests with production prompt v6, compared their consequences and applied the explicitly approved revision. |

## Launch smoke

The model returned a bounded operation setting `freePlaces` to `12`. Its quotation matched the supplied `access-note` excerpt. The server stored a pending proposal. The accepted head stayed at its original revision, and a preview of that proposal calculated a $50 surplus.

| Measurement | Observed value |
| --- | --- |
| Model | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` |
| Physical attempts completed / attempted | 1 / 1 |
| Recorded model-attempt latency | 2,035 ms |
| Provider-reported tokens | 487 input, 62 output |
| Application budget reservation | 200 estimated neurons |
| Repair attempts | 0 |

After the smoke call and before the live evaluation, the Workers AI dashboard showed **25.69 of 10,000 neurons used that day** across the account. The provider reported 487 input and 62 output tokens for the individual attempt. The application's 200-neuron reservation is a conservative pre-call estimate. The dashboard reading covers account-wide usage and does not establish an individual call's billing.

## Paired language evaluation

After the smoke, four of 56 scheduled arm–case trials ran on December 2. Three outputs passed validation and two matched the frozen task expectation. Both input conditions asked for clarification on the ambiguous allocation. Neither produced an accepted, cited expense update. Four physical attempts consumed the fixed evaluator's daily allowance and reserved 800 estimated neurons. The original evaluation PDF predates these trials. [Paired results, failures and scoring instructions](../eval/LIVE.md) · [Original evaluation](../eval/REPORT.md)

After the four trials, the Workers AI dashboard showed **94.76 of 10,000 neurons used that day** across the account, up from the pre-evaluation reading of 25.69. These account-wide snapshots do not isolate the usage of an individual trial.

After the final v6 application check, at approximately 14:25 UTC, the dashboard showed **281.19 of 10,000 neurons used that day** across the account. This reading includes account activity beyond any one request. On Workers Free, Cloudflare rejects further usage once its daily allocation is exhausted. The operator did not attempt a paid overage, and did not change the plan or activate a paid fallback. [Cloudflare Workers AI pricing and daily limits](https://developers.cloudflare.com/workers-ai/platform/pricing/)

## Two editors submitting live application requests

Two fictional editors joined one workshop through independent invitations. Both requested a change on revision 1 using prompt `workshop-interpreter/2`. The operator checked each returned proposal against its contributor, requested operation, source quotation and source version. These application checks ran outside the frozen language evaluation.

| Contributor and request | Observation on revision 1 | Attempt latency | Input / output tokens |
| --- | --- | ---: | ---: |
| Maya requested 12 free places | One pending live proposal set `freePlaces` to 12 and cited version 1 of the access request. | 2,483 ms | 477 / 68 |
| Leo requested a $750 expense | One pending live proposal cited version 1 of the expense update. Its typed operation failed the check for a single `expenseCents` update to 75,000. | 2,143 ms | 474 / 65 |

The original receipt retained a pass/fail flag for the expected operation. It did not retain Leo’s actual target or numeric value. Both proposals passed the v2 structural validator. The operator stopped before comparing, approving or applying them. A valid schema and a matching quotation had allowed an incorrect operation to reach review.

The operator repeated both requests in a fresh room with production prompt `workshop-interpreter/3` and separately exchanged editor sessions.

| Contributor and request | Observation on revision 1 | Attempt latency | Input / output tokens |
| --- | --- | ---: | ---: |
| Maya requested 12 free places | The server returned `invalid_model_output`. No executable operation or verified quotation was available. The receipt did not capture a narrower cause. | 2,194 ms | 536 / 72 |
| Leo requested a $750 expense | A pending proposal set `expenseCents` to 75,000 and cited the exact version 1 expense statement. | 2,425 ms | 533 / 67 |

One of two v3 application requests met the full criteria. Both editor identities and source versions matched. The run ended before a combined preview or acceptance. The v2 and v3 checks used different rooms, so their individual successes cannot form a live pair.

The v4 check requested a provider-enforced response schema. The first physical attempt, for Maya, returned `provider_error` after 266 ms. The application received no usable output or token counts. It retained its 300-estimated-neuron reservation. The operator stopped before sending Leo’s request or retrying Maya’s. The stored error does not establish why the provider failed.

With production prompt `workshop-interpreter/5`, the provider returned a response to both requests in JSON-object mode. Each had one physical attempt. The application rejected both before review.

| Contributor | Server validation outcome | Attempt latency | Input / output tokens |
| --- | --- | ---: | ---: |
| Maya | The fields did not match the interpretation contract. The receipt does not identify the differing field. | 6,087 ms | 541 / 160 |
| Leo | The response matched the validator’s executable-markup pattern. The recorded diagnostic identifies the check, without a raw response or specific matched text. | 2,698 ms | 544 / 74 |

The v5 check produced zero executable proposals from two attempts. A structured contributor correction was available in that check when one live proposal passed. With both rejected, the operator ended the run before a correction, combined preview or acceptance.

### Final v6 verification

Two new editor sessions submitted the same requests against revision 1 of a fresh room. For a supported explicit numeric request, the server identifies a possible setting, value and exact passage from the selected source. The live model chooses a supplied interpretation, asks for clarification, or declines. The server validates the choice and stores the attributed proposal. Broader requests continue through the bounded interpreter. [Provider and validation contract](../server/api.md)

| Contributor | Verified proposal and source quotation | Attempt latency | Input / output tokens |
| --- | --- | ---: | ---: |
| Maya | `freePlaces = 12`. Access request v1: “Reserve 12 free places for this workshop.” | 1,341 ms | 332 / 7 |
| Leo | `expenseCents = 75000`. Expense update v1: “The updated workshop expense is $750.” | 536 ms | 329 / 7 |

Both requests produced the expected pending proposal with one physical attempt each. Both authors and source versions matched. Each preview showed a $50 surplus, and the combined preview showed a $50 shortfall while revision 1 remained accepted. In the same room, the automated release check acting as a fictional organizer recorded a rationale, approved the exact $27 alternative and applied it. Revision 2 included both live proposals, the replacement price decision and a $6 modeled surplus. The earlier $25 decision remained in history. No contributor correction or model repair was used. These two supported requests are a product check, with the earlier unsuccessful runs preserved above. The frozen language study retains its four recorded trials.

## Browser verification

Chromium 151 exercised the hosted workshop in a desktop view and a 390 × 844 mobile viewport. The organizer reviewed the guided requests while a separate editor session registered four fictional paid attendees.

| Observed state | Full-capacity calculation | Result |
| --- | --- | --- |
| Accepted workshop | 32 × $25 − $650 | +$150 |
| Maya's request alone | 28 × $25 − $650 | +$50 |
| Leo's request alone | 32 × $25 − $750 | +$50 |
| Combined requests | 28 × $25 − $750 | −$50 |
| Organizer's reviewed replacement price | 28 × $27 − $750 | +$6 |
| Same $27 candidate after four earlier quotes | 4 × $25 + 24 × $27 − $750 | −$2 |

The obsolete approval action disappeared when booking evidence changed. The accepted application head and the four $25 quotes were preserved. The browser check observed 13 WebSocket notifications, zero errors and zero model calls. These results cover the recorded scenario. Further requests depend on the free account allowance and application budgets. [Operational limits and reproduction steps](OPERATIONS.md)

### Optional field and preserved answers

A separate hosted workflow previewed the curated **Experience level** dropdown against revision 1. The preview offered **Beginner**, **Some experience**, and **Advanced**. The organizer approved the proposal, and the accepted form advanced to revision 2. After a new registration and a page reload, the earlier $25 record showed **Not provided** for the new field. The newer $25 record retained **Advanced**.

Both browser workflows ran again on Worker `d30b290f-093f-44ea-84e9-df756399e5a8` in Chromium 151.0.7922.34. The 390 × 844 layout fit the viewport. The proof still showed both $50 surpluses and the combined $50 gap. Four confirmed $25 quotes invalidated the earlier $27 approval, with the room still at revision 1. The application delivered 13 socket notifications. In a separate room, both historical dropdown records survived reload. These checks observed zero page, console or HTTP errors and zero inference submissions.

The final browser repeat on v6 reproduced both workflows, including the 390 × 844 mobile witness, 13 socket notifications, the $2 stale shortfall and both historical dropdown answers. Both browser runs recorded zero page, console or HTTP errors and zero inference submissions. A separate v6 storage check retried the same fictional $25 registration. One confirmed registration and one ordered replay event remained.

### Time to an editable control

On December 2, 2026, the public v4 Worker served six fresh Chromium desktop contexts at 1440 × 900. Network emulation used 50 ms latency, 10 Mbps download and 2 Mbps upload. The timer ran from navigation start until the first named control was visible and editable.

| Page and measured control | Run 1 | Run 2 | Run 3 |
| --- | ---: | ---: | ---: |
| Guided proof sheet · requested free places | 758 ms | 1,175 ms | 436 ms |
| Live workshop · attendee name | 941 ms | 949 ms | 1,473 ms |

This is one desktop client and three observations per route. The measurements include room creation for the live workshop and use a fresh browser context on each navigation. Edge cache state and ordinary network variation were uncontrolled. To repeat the measurement with inference blocked, run `node scripts/measure-startup.mjs https://intentforge.danielb292749.workers.dev`. [Measurement source](../scripts/measure-startup.mjs)

## Public continuous integration

GitHub Actions reported **success** for deployed source `ecdcb98aab3a524f891d112ee102e75e1df43df5` in the **Verify IntentForge** workflow. A separate clean local checkout of that commit passed 58 deterministic tests, seven browser workflows with zero uncaught page exceptions, and a Wrangler dry run. These checks consumed no model quota. The original workflow run, `46902098349`, is retained with the private development history. [Current public verification workflow](https://github.com/danielbao11/IntentForge/actions/workflows/check.yml)

## December 4 patch verification

On December 4, 2026, Pacific time, the account's Workers plans page displayed Free, $0 and Current plan. Application source `e83e758c3a07f7f4c8a1e80977430ac0f3ba683f` was deployed as Worker version `869773b9-a686-496b-8520-e45810f165f9`. The patch used the existing Worker, SQLite namespaces and fixed Free model. The original deployment and model observations above retain their dates.

| Public Chromium workflow | Result |
| --- | --- |
| Stale approval and separate sessions | Individual $50 surpluses, combined $50 shortfall. Four original $25 quotes changed the proposed $27 balance from a $6 surplus to a $2 shortfall. The run observed 13 socket notifications and zero page errors. [Receipt](evidence/2026-12-04-patch-public-browser-qa.json) |
| Optional dropdown | The earlier record kept its original price and missing answer. The later record retained “Advanced” after reload. [Receipt](evidence/2026-12-04-patch-public-dropdown-qa.json) |
| Accepted decision sources | Editing the current workshop brief preserved the original citation for both accepted budget links. After a later change and reload, the original and replacement ticket decisions each opened their own wording. [Receipt](evidence/2026-12-04-decision-source-hosted.json) |

Routine browser and benchmark checks used zero model attempts. A separate operator collection used four reserved physical calls with the frozen v2 interpreter. Each returned an invalid response. The fifth reservation stopped before dispatch. [Frozen trial results](../eval/LIVE.md)

## Release 1.0.2 verification

The selected Cloudflare account displayed Workers Free as the current $0 plan. The Workers AI meter showed 125.07 of 10,000 free neurons for the UTC day before this operational test. The application’s existing per-attempt reservations, budgets and model binding were used. The deployed Worker version is `d7c73482-e71b-4aa5-b1d5-ceffc874a030`. [Download measured program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-298d4c465107.zip) · [Deployment and verification record](evidence/v1.0.2-verification.json)

### An editor makes the choice

A fictional editor asked to reserve 12 or 15 free seats. The shared source supported 12. The model selected a reading on its first attempt. The room retained both choices as a clarification, with zero typed edits. The same editor replied “Free places — 15”. The second response produced a pending 15-place proposal citing that reply. The earlier request and its author remained visible. The accepted workshop kept its original eight free places throughout.

| Live v7 request | HTTP workflow result | Model attempts | Provider latency | Input / output tokens |
| --- | --- | ---: | ---: | ---: |
| Reserve 12 or 15 free seats | Clarification preserving both values | 1 | 632 ms | 420 / 7 |
| Free places — 15 | Pending proposal linked to the reply | 1 | 464 ms | 378 / 7 |

This two-step test exercises a single production workflow. It does not estimate general model accuracy. All eight archived frozen v2 observations still rescore to three valid responses and two task matches. [Live operational receipt](evidence/v1.0.2-anchored-v7-observation.json) · [Frozen comparison](../eval/LIVE.md)

### What happened in public Chromium sessions

* Discarding a successful room-create response and reloading recovered the same organizer session. Discarding a successful invitation exchange and reloading recovered the same editor session. A second visitor could not reuse the spent invitation. [Observed receipt](evidence/v1.0.2-bootstrap-hosted.json)
* The stale-approval check preserved all four $25 quotes, found the $2 shortfall and observed 14 socket notifications. The dropdown check preserved both the earlier missing answer and the later “Advanced” response after reload. [Stale-quote run](evidence/v1.0.2-release-public-browser-qa.json) · [Dropdown run](evidence/v1.0.2-release-public-dropdown-qa.json)
* A delayed editor submission required explicit review of the new source. A concurrent organizer edit kept its unsaved text. Both assertions passed in two hosted runs. The first run’s network check also saw two HTTP 409 responses on background previews and failed its expected-response count. In the instrumented rerun, two previews using the earlier snapshot overlapped the source write. Both returned before a conflict in that run, and the clients stopped requesting the old preview after receiving the new state. It passed with a single expected HTTP 409 on the delayed submission. The first run did not capture request ordering. [First run](evidence/v1.0.2-room-drafts-hosted-first.json) · [Instrumented rerun](evidence/v1.0.2-room-drafts-hosted.json)

## December 6 evaluation allowance and workshop continuity

At 09:54 UTC the account dashboard showed Workers Free and 84.92 of 10,000 daily neurons used. The tested change at `0c9809e` deployed to the existing Worker as version `278d1156-4bb8-40d7-9bc9-717c554837c9` at 09:57 UTC with 100% of traffic. The upload reused the existing static assets and SQLite namespaces. The dated private binding permits the frozen evaluator to use the remainder of the 30-attempt global allowance through the current UTC day. The collector checks that policy before resuming.

One fictional $25 booking created before rollout was present afterward in the same room at revision 1. After the live collector exhausted the shared budget, the organizer used the structured experience-level proposal, previewed it, approved both digests, and applied it. At revision 2 the original $25 record had no experience answer. A second $25 registration stored “Advanced”. These hosted continuity checks invoked no model. A separate local regression issued a live request against an exhausted budget and verified HTTP 429, zero provider dispatches and the same structured recovery. [Hosted trial receipts](../eval/results/hosted-language-2026-12-06-extension-run.json) · [Continuity regression](../tests/server-authority.test.ts)

## Frozen study completion and restored limits

On December 6 at 10:29 UTC, Cloudflare showed Workers Free as the current plan and 663.05 of 10,000 daily neurons used. Source revision `cf068a8` deployed as Worker `2e21edf0-3886-43d2-8a85-7e32b59862a5` at 10:31 UTC. The existing private collector resumed its journal and received all 18 outstanding responses. Each had one physical attempt. The daily application ledger accounted for 48 attempts and 9,600 estimated neurons. At 10:33 UTC Cloudflare displayed **1.05k/10k** on its delayed, account-wide meter. The operator used the Free plan throughout.

At 10:32:36 UTC, Worker `3c081c64-110b-4e6f-b5d5-297462cb7f3a` took 100% of traffic with the two temporary election variables removed. A read-only plan query confirmed the ordinary limits of 30 attempts and 6,000 estimated neurons globally, eight attempts per room and four per actor. Read-only receipt queries returned all 18 new records and matched the archived responses field for field. The previously checked room still contained two $25 bookings at head 2, with the optional experience answer on the later booking. [Final trial observations](../eval/experiment/LANGUAGE-RESULTS-2026-12-06.md) · [Collection configuration](../eval/results/hosted-language-2026-12-06-completion-run.json)
