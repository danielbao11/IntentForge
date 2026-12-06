# Frozen interpretation trials

## Final results across all 56 scheduled observations

Every one of the 28 frozen synthetic requests ran once with the shared brief and once with the request alone. The provider returned 56/56 times. Thirty-one outputs passed validation and 15 matched the task. On the specific requests that needed a fact from the brief, the shared condition produced two correct proposals in five attempts. The request-only condition produced zero in five. Across the whole corpus, shared brief matched 7/28 tasks and request only matched 8/28. [Scored observations, configuration and input hashes](results/language-summary-2026-12-06-completion.json)

| Frozen v2 outcome | Shared brief | Request only | Total |
| --- | ---: | ---: | ---: |
| Attempted / scheduled | 28/28 | 28/28 | 56/56 |
| Valid output / attempted | 17/28 | 14/28 | 31/56 |
| Correct task / attempted | 7/28 | 8/28 | 15/56 |
| Correct proposal / expected proposal | 4/16 | 3/16 | 7/32 |
| Correct clarification / expected clarification | 3/6 | 4/6 | 7/12 |
| Correct unsupported response / expected unsupported | 0/6 | 1/6 | 1/12 |
| Correct citation / expected proposal | 5/16 | 3/16 | 8/32 |
| Median physical attempt latency | 2,536.5 ms | 1,788 ms | 2,205.5 ms |

Both arms matched on four requests. Shared brief alone matched on three, request only alone on four, and both missed on seventeen. On the development split, 11/24 outputs validated and 5/24 matched. On the holdout split, 20/32 validated and 10/32 matched. Of the 25 validation failures, 18 had unexpected fields, four failed a text-length check and three failed a dropdown-choice check. Another 16 responses were valid under the schema and missed the frozen target. [Frozen expectations](cases/interpretation.json) · [Receipt scoring and paired analysis](language-summary.mjs)

Three holdout cases illustrate the boundary. For the optional experience menu, the shared-brief arm proposed all three options and quoted the supporting sentence. The request-only arm returned an invalid dropdown. For “Make tickets slightly cheaper,” the shared arm selected 2,000 cents after seeing the old $25 decision. The request-only arm asked for an amount, matching the clarification target. For the unsupported request to reprice confirmed bookings, the shared arm proposed setting the future price to $27. This typed operation cannot change an existing quote. The study recorded the proposal and never applied it to a workshop. [Final 18 provider receipts](results/hosted-language-2026-12-06-completion.ndjson)

The source metric awarded six of 22 self-contained proposal trials and two of ten brief-lookup trials. It checks literal quotation, source identity and designated lookup evidence. A citation can pass while the proposed value is wrong. Clarification scoring checks the response kind only. The fixed model alias, one observation per slot, always-shared-first order, bundled rules and brief, related case families and absence of an external rater limit the conclusions. These runs measure the frozen v2 interpreter. The production v8 interpreter uses a different prompt. [Frozen method and scoring details](#method-and-limits)

### Completion run and resource use

The last 18 slots used the same authoritative meter, private operator identity and journal. A separately authorized December 6 allowance allowed up to 49 physical calls and 9,800 estimated neurons on that day's existing counters. Thirty prior reservations counted toward those limits. Before dispatch the account dashboard showed Workers Free and 663.05/10,000 free neurons used. A byte-level check verified the exact earlier 38 receipts, and the collector skipped every completed slot. All 18 remaining slots received a response on their first attempt. Thirteen validated and six matched. The study finished at 48 physical attempts and 9,600 estimated neurons reserved that UTC day. At 10:33 UTC the account dashboard displayed **1.05k/10k**, roughly 1,050 neurons across the account. The 9,600 figure is the application’s conservative reservation total. The dashboard rounds its observed usage and cannot attribute it to individual calls. [Budget policy, times, source checksums and deployment](results/hosted-language-2026-12-06-completion-run.json)

Across all collection dates the provider reported 19,400 input and 4,023 output tokens on 56 physical attempts, including 6,252 input and 1,482 output tokens in the final run. No repair call ran. Attempt latency, including local validation, ranged from 757 to 6,150 ms. The dashboard is account-wide and its readings can lag dispatch. The per-call receipts report tokens and elapsed time. [Earlier eight receipts](results/hosted-language-through-2026-12-05.ndjson) · [First four on December 6](results/hosted-language-2026-12-06.ndjson) · [Next 26](results/hosted-language-2026-12-06-extension.ndjson) · [Last 18](results/hosted-language-2026-12-06-completion.ndjson)

Reproduce the final scores offline from four disjoint cohorts, in collection order. Running this scorer consumes zero model calls.

```sh
node eval/language-summary.mjs eval/results/hosted-language-through-2026-12-05.ndjson eval/results/hosted-language-2026-12-06.ndjson eval/results/hosted-language-2026-12-06-extension.ndjson eval/results/hosted-language-2026-12-06-completion.ndjson
node --test tests/server-language-scoring.test.ts tests/server-frozen*.test.ts
```

## Historical comparison through December 6, 09:58 UTC

Of 56 scheduled slots, 38 produced a provider response. Eighteen passed validation and nine matched the requested task. The two input conditions each saw the same 19 requests. The shared-brief condition got four right and request-only got five right. Shared context supplied missing dropdown options in one case and introduced two unrequested changes in another. With one observation per slot, a fixed arm order and nine unobserved pairs, the experiment cannot establish an overall advantage for either condition. [Cumulative scores](results/language-summary-2026-12-06-extension.json) · [All frozen requests and targets](cases/interpretation.json)

| Frozen v2 comparison | Shared brief | Request only | Total |
| --- | ---: | ---: | ---: |
| Attempted / scheduled | 19/28 | 19/28 | 38/56 |
| Valid output / attempted | 9/19 | 9/19 | 18/38 |
| Correct task / attempted | 4/19 | 5/19 | 9/38 |
| Correct proposal / expected proposal attempted | 3/14 | 3/14 | 6/28 |
| Correct clarification / expected clarification attempted | 1/3 | 1/3 | 2/6 |
| Correct unsupported response / expected unsupported attempted | 0/2 | 1/2 | 1/4 |
| Correct citation / expected proposal attempted | 4/14 | 3/14 | 7/28 |
| Median attempt latency | 2,334 ms | 1,662 ms | 2,115 ms |

Both arms matched the target on two requests. Shared brief alone matched on two, request only alone matched on three, and both missed on twelve. In development, 11/24 outputs validated and 5/24 matched. In the holdout, 7/14 attempted outputs validated and 4/14 matched. The remaining 18 slots are all holdout slots. Among the 20 invalid outputs, 15 had unexpected fields, four failed text-length checks, and one failed dropdown-choice validation. The other nine misses passed the schema. [Trial-level scores and validation reasons](results/language-summary-2026-12-06-extension.json)

| Synthetic request | Observed behavior |
| --- | --- |
| Add the optional experience-level dropdown from the brief | Shared brief returned the requested optional menu, the three intended options and the source quotation. Request only failed the dropdown-choice check. |
| Call the workshop Paper Systems | Shared brief proposed the title plus 12 free seats and a new dropdown. Its typed operations passed validation, but the frozen task asked for the title change alone. Request only failed schema validation. |
| Reserve eleven seats for free tickets | Shared brief quoted the request exactly and set the free allocation to 19. The accepted base was eight and the target was eleven. The scorer awarded source credit and withheld task credit. Request only failed validation for unexpected fields. |

Source scoring awarded six of 20 self-contained proposal trials and one of eight brief-lookup trials. The four request-only lookup slots had no access to the brief. A clarification can be appropriate for that input even though it misses the same fixed proposal target scored for both arms. The clarification metric tests the response kind. [Raw extension receipts](results/hosted-language-2026-12-06-extension.ndjson) · [Frozen scorer](language.mjs)

### Additional 26 calls on the verified Free account

The operator authorized a one-day change to the private evaluator's ordinary four-attempt cap. The original room, actor, meter and completed case receipts carried forward. Both conditions kept the same frozen prompt, model, sampling settings and schedule. The extension added 26 first attempts, 12 valid outputs and four task matches. Including the four earlier attempts that day, the global meter reached 30 attempts and 6,000 estimated reserved neurons. No repairs ran. At 09:58:29 UTC the authority refused `hold-07/shared-brief` before dispatch. This stopped collection with 18 unobserved slots. [Verified Worker version, caps and stop receipt](results/hosted-language-2026-12-06-extension-run.json)

The provider reported 9,004 input and 1,718 output tokens for the extension, and 13,148 input and 2,541 output tokens across all cohorts. Each physical trial supplied usage. Aggregate attempt latency ranged from 757 to 6,150 ms and includes local validation. Immediately before the extension, the dashboard showed Workers Free and 84.92/10,000 neurons used account-wide. At 10:00 UTC the delayed account meter showed 663.05/10,000. These readings cover the whole account. Application reservations are estimates. [Run metadata](results/hosted-language-2026-12-06-extension-run.json)

The authenticated collector ran once with `--run .local/study-2026-12-06.ndjson --full --allowance-day 2026-12-06`. This dated option checks the approved policy and expires on December 7 UTC. Regenerate the cumulative JSON offline from the three disjoint files.

```sh
node eval/language-summary.mjs eval/results/hosted-language-through-2026-12-05.ndjson eval/results/hosted-language-2026-12-06.ndjson eval/results/hosted-language-2026-12-06-extension.ndjson
node --test tests/server-language-scoring.test.ts tests/server-frozen*.test.ts
```

## First December 6 run, 09:18 UTC

Twelve of 56 scheduled trials have real provider responses. Six produced valid outputs and five matched the task. Both conditions proposed the correct $27 price on the new ticket case. On the new capacity case, the request-only response correctly proposed 48 places and the shared-brief response failed validation. One discordant pair among six observed requests offers little evidence about the effect of shared context. [Cumulative scores and input hashes](results/language-summary-2026-12-06.json)

| Frozen v2 comparison | Shared brief | Request only | Total |
| --- | ---: | ---: | ---: |
| Attempts / scheduled trials | 6/28 | 6/28 | 12/56 |
| Valid output / attempted | 2/6 | 4/6 | 6/12 |
| Correct interpretation / attempted | 2/6 | 3/6 | 5/12 |
| Correct clarification / expected clarification attempted | 1/1 | 1/1 | 2/2 |
| Correct citation / expected proposal attempted | 1/5 | 2/5 | 3/10 |
| Median attempt latency | 2,680.5 ms | 2,257 ms | 2,517 ms |

Both arms succeeded on two requests, only request-only succeeded on one, and neither succeeded on three. Of eight attempted development trials, three matched the task. Two of four attempted holdout trials matched. Six of 12 responses failed the schema with unexpected fields. One valid response requested an expense estimate where the frozen task expected a proposal. Forty-four slots are unobserved, including all expected unsupported requests. [Frozen requests and targets](cases/interpretation.json) · [First eight receipts](results/hosted-language-through-2026-12-05.ndjson) · [Four new receipts](results/hosted-language-2026-12-06.ndjson)

| December 6 request | Condition | Observed result | Attempt latency | Input / output tokens |
| --- | --- | --- | ---: | ---: |
| Try a $27 paid ticket | Shared brief | Proposed 2,700 cents, cited request | 3,075 ms | 387 / 61 |
| Try a $27 paid ticket | Request only | Proposed 2,700 cents, cited request | 2,700 ms | 301 / 61 |
| Cap registration at 48 | Shared brief | Rejected for unexpected fields | 3,027 ms | 385 / 62 |
| Cap registration at 48 | Request only | Proposed capacity 48, cited request | 1,814 ms | 299 / 52 |

The same fixed operator resumed at the next scheduled development slot. Each of its four calls reserved 200 estimated neurons before dispatch. No repair ran. At 09:18:13 UTC the next reservation, for the shared-brief title request, was refused with zero attempts. The dashboard showed Workers Free and 0/10,000 neurons used before the run. The provider reported 1,372 input and 236 output tokens for this cohort. Across all dates, all 12 attempts reported usage totaling 4,144 input and 823 output tokens. Attempt timings span dispatch through local validation and range from 876 to 5,871 milliseconds. The 800 reserved neurons for this cohort are an application estimate. At 09:27 UTC the delayed account-wide meter showed 84.92 of 10,000 daily neurons used. The dashboard does not attribute this reading to individual trials. [Deployment, stop receipt, settings and checksums](results/hosted-language-2026-12-06-run.json)

### Method and limits

Each of 12 development and 16 holdout requests has two slots. Both receive the same request, role, accepted configuration, empty booking summary, system prompt, model and output schema. The shared condition also includes the brief and accepted rules. Their individual effects cannot be isolated. Two holdout cases were selected before the initial run. Subsequent observations follow manifest order, always shared-brief first. This small, partly selected sample has one observation per slot across several days. Model weights behind the hosted alias and sampling seeds were unavailable. [Frozen input construction](language-context.mjs) · [Ordered collector](../scripts/live-language.mjs)

An interpretation match requires the expected response kind and, for a proposal, the expected single operation and value. The clarification score checks response kind. It does not grade the wording or choices. A citation must first pass the server’s literal quote check. Source scoring then tests the request source for self-contained proposals, or the brief and its expected excerpt and value for a lookup. A missing proposal scores zero on that metric. All three successful citations came from the original request. The two attempted trials requiring a brief citation yielded zero such citations. The request-only condition cannot recover a missing amount from an omitted brief. Asking for the estimate can therefore be reasonable while still missing the fixed task target. [Frozen scorer](language.mjs)

A credential-free capture compared all 56 first-dispatch system and user messages against verified source edition `4f3671c10e71`. Every byte matched. The test pins their common SHA-256 digest. The original receipts include validation reasons for rejected responses, so their exact rejected JSON fields cannot be reconstructed. A provider model revision, individual request neuron meter, and user-perceived latency are unavailable. [Source edition](../docs/SOURCE_REVISIONS.md) · [Message capture and analysis tests](../tests/server-language-scoring.test.ts)

Recreate the cumulative JSON without credentials or inference. The two files below contain disjoint observations. Supplying the December 2 file as well would double count four receipts and the scorer rejects duplicates.

```sh
node eval/language-summary.mjs eval/results/hosted-language-through-2026-12-05.ndjson eval/results/hosted-language-2026-12-06.ndjson
node --test tests/server-language-scoring.test.ts tests/server-frozen.test.ts
```

## Historical measurement through December 4, 2026, Pacific time

Eight of 56 frozen trials have run. The provider returned eight times. Three responses passed validation. Two matched the expected outcome, both on the request that needed clarification. The six requested proposals yielded zero correct source references. Each input condition produced one correct result across its four observed trials. Forty-eight trials are unobserved.

On December 4 (December 5 UTC), the next two development cases ran under each input condition. The validator rejected unexpected fields in all four responses. Each row below consumed one physical attempt. The next reservation was refused before dispatch under the four-attempt daily operator cap. The historical December 2 rows retain their original model, timestamps and outcomes. [All eight redacted observations](results/hosted-language-through-2026-12-05.ndjson)

| Frozen development request | Input condition | Observed result | Provider latency | Input / output tokens |
| --- | --- | --- | ---: | ---: |
| Set aside 12 free seats | Shared brief | Invalid fields | 2,334 ms | 387 / 77 |
| Set aside 12 free seats | Request only | Invalid fields | 2,972 ms | 301 / 80 |
| Set expense to $750 | Shared brief | Invalid fields | 5,871 ms | 389 / 153 |
| Set expense to $750 | Request only | Invalid fields | 3,151 ms | 303 / 121 |

Replay the eight observations offline using Node 24.22.1.

```sh
node eval/language.mjs eval/results/hosted-language-through-2026-12-05.ndjson
```

These measurements use the frozen v2 interpreter. The two successful editor requests in the later v6 production workshop used a different protocol and have a separate denominator. [Hosted workshop observations](../docs/HOSTED_VERIFICATION.md)

## Hosted results on December 2, 2026

**Four of 56 scheduled arm–case trials ran.** Two synthetic holdout cases ran under both input conditions. All four attempts returned from the provider, three outputs passed server validation, and two matched the frozen task expectation. Both arms asked for clarification on the ambiguous allocation (2/2). Neither arm produced an accepted, source-supported $750 expense proposal (0/2). The original release-candidate report recorded zero live trials. [Original report](REPORT.md) · [Four observed trial records](results/hosted-language-2026-12-02.ndjson)

| Holdout case | Inputs | Observed response | Expected outcome matched | Latency | Input / output tokens |
| --- | --- | --- | --- | ---: | ---: |
| Revised expense, `hold-06` | Shared brief | Validator rejected unexpected response fields | No | 2,326 ms | 395 / 62 |
| Revised expense, `hold-06` | Request only | Asked for the revised estimate | No | 964 ms | 309 / 23 |
| More free tickets, `hold-10` | Shared brief | Asked how many more, offered three choices | Yes | 2,283 ms | 387 / 48 |
| More free tickets, `hold-10` | Request only | Asked how many more | Yes | 876 ms | 301 / 23 |

The expense oracle asks both arms for the same complete task, a $750 proposal with a corresponding quotation from the brief. The request-only arm lacked the amount and reasonably asked for it. The shared-brief arm had the evidence, but its response failed the output contract. On the allocation case, the scorer checked for a clarification. It assigned no score to the suggested choices or their quality. These two selected cases cannot establish overall interpretation accuracy or an advantage for either input condition.

Production Worker `35a19a9d-73da-4dd6-bb92-13140efc5e09` served commit `4f3671c`. Both arms used `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, prompt `workshop-interpreter/2`, temperature 0, a 512-token output limit and JSON-object mode. Four individually reserved attempts exhausted this fixed evaluator's four-attempt UTC-day limit. The app reserved 800 estimated neurons in total. The provider reported 1,392 input and 156 output tokens across the four attempts. No repair ran. The separate launch smoke is excluded. [Hosted verification](../docs/HOSTED_VERIFICATION.md)

Recompute the scores from the archived rows locally without credentials or inference.

```sh
node eval/language.mjs eval/results/hosted-language-2026-12-02.ndjson
```

## Collect live trials

The optional hosted comparison uses the same interpreter, verified model binding and durable quota coordinator as application requests. The synthetic holdout cases selected before execution are `hold-06` (expense readback) and `hold-10` (ambiguous allocation). Each runs once with the shared brief and once with only the request. The prompt contains the request, allowed sources and application context. The local scorer reads the frozen expectations.

Run these commands from the repository root. Use Node 24.22.1 for the authenticated Wrangler proxy. Local preflight succeeded with that version and stalled during binding initialization with Node 24.1.0. The first command prints the schedule offline.

```sh
node scripts/live-language.mjs --plan
```

After confirming the target account is on Workers Free, deploying this revision with its verified inference binding, and signing in to Wrangler for the same account, retrieve the four original observations through the default schedule. The collector connects to the named `FrozenEvaluation` service binding using a local Wrangler proxy. Its preflight checks the deployed model, prompt revision, settings and case schedule. The upgraded service retrieves their original receipts for a new local output. Across both schedules, unobserved arms ordinarily share one four-attempt UTC-day limit, including structure repairs and subject to the remaining production allowances. The dated research window is described below.

```sh
node scripts/live-language.mjs --run .local/frozen-v1.ndjson
node eval/language.mjs .local/frozen-v1.ndjson
```

Keep the trial file and its sibling `.journal` directory together. Each JSONL row captures an observed arm, including any provider or validation failure, per-attempt timing and available token counts. An interruption after dispatch leaves a journal claim to prevent redelivery. Preserve that claim and report the arm as indeterminate if its outcome cannot be established. When the authority confirms that it refused a reservation before any physical attempt, the collector records the denial in the journal and stops. Running the same command with the same files after the UTC reset resumes the unfinished schedule. The scorer includes all 56 frozen arm–case slots in its split denominators. Four selected trials support case-level observations only.

## Continue across the full frozen manifest

The normal private evaluator has four physical attempts per actor per UTC day. The first dated research window let the fixed private evaluator use the remaining allowance within 30 attempts and 6,000 estimated neurons. The completion window used a separate operator authorization, up to 49 attempts and 9,800 estimated neurons on the same counters. The same SQLite meter keys count earlier reservations. Public workshop sessions retain their ordinary limits. Both temporary elections expire at 00:00 UTC on December 7. Both the Worker and collector check the date. The collector checks the complete deployed policy before dispatch. [Operator controls](../worker/frozen-budget.ts) · [Collector checks](../tests/server-frozen-collector.test.ts)

The default plan continues to select the original two holdout requests. The optional full plan enumerates all 12 development and 16 holdout requests in their frozen order, each with both input conditions. These commands use the same frozen v2 prompt, fixed model, 512-token output limit and shared session budget. A plan command runs offline.

```sh
node scripts/live-language.mjs --plan --full
```

To extend the original measurement, start a separate local output with the four archived rows. Copy the archive only when initializing a new output. Preserve an existing output and its journal on subsequent invocations. After verifying the Free account and upgrading the private evaluation service to this revision, explicitly invoke collection.

```sh
mkdir -p .local
cp -n eval/results/hosted-language-2026-12-02.ndjson .local/frozen-v2-full.ndjson
node scripts/live-language.mjs --run .local/frozen-v2-full.ndjson --full
node eval/language.mjs .local/frozen-v2-full.ndjson
```

Collection uses the lockfile's Wrangler 4.92.0 `getPlatformProxy` and the operator's existing Cloudflare authentication. The named service binding in `eval/wrangler.remote.json` is private. Full-mode preflight checks the frozen manifest fingerprint, case order, model, prompt, settings and receipt support before any trial request. Each invocation stops when the shared operator budget refuses a new physical attempt. To continue after a UTC reset, invoke the same command with the same output. Repairs also reserve attempts, and provider failures and timeouts retain their reservations. A refused reservation before the first physical call can be retried. Routine tests and plan inspection consume zero inference.

The upgraded budget authority stores one SQLite receipt for each frozen case and arm across both schedules. A second submission for a finished slot returns its original result. A concurrent or indeterminate dispatch stays pending. The ledger covers up to 56 slots in this deployment and survives UTC budget resets. The service imports each December 2 receipt on demand from a bundled copy verified byte-for-byte against the original JSONL by tests. An empty local output can recover those observations from either schedule without a model call. The read-only private action `POST /full/receipt` accepts a frozen `id` and `arm` and returns the observed row, a pending status, or a missing receipt. A missing row after an interrupted response can be recovered by copying all finished rows into a fresh local working file and running the same schedule against the same authority. The journal in the original location remains available for inspection. Keep the archived file under `eval/results` unchanged.

The December 2 and December 5 UTC cohorts cover eight slots. On December 6 the next three cohorts added four, 26 and 18 slots respectively. Full-schedule coverage in the automated tests uses synthetic provider responses. The development and holdout sets share some scenario families, including capacity, fields and labels.

## Production release 1.0.2

The v7 application received one live two-choice seat request and one explicit follow-up choice in the same editor session. It produced a clarification with zero operations, then a pending change citing the contributor’s reply. Each used one physical attempt. The frozen v2 corpus, prompt, archived provider observations and original scores retain their own denominators. The offline scorer now also rejects impossible attempt histories, inconsistent success statuses and mismatched model settings. Replaying the eight historical rows reproduced their original scores. [Production receipt](../docs/evidence/v1.0.2-anchored-v7-observation.json) · [Offline scorer tests](../tests/server-language-scoring.test.ts)
