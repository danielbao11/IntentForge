# Frozen interpretation trials

## Latest measurement through December 4, 2026, Pacific time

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

After confirming the target account is on Workers Free, deploying this revision with its verified inference binding, and signing in to Wrangler for the same account, retrieve the four original observations through the default schedule. The collector connects to the named `FrozenEvaluation` service binding using a local Wrangler proxy. Its preflight checks the deployed model, prompt revision, settings and case schedule. The upgraded service retrieves their original receipts for a new local output. Across both schedules, unobserved arms share one four-attempt UTC-day limit, including structure repairs and subject to the remaining production allowances.

```sh
node scripts/live-language.mjs --run .local/frozen-v1.ndjson
node eval/language.mjs .local/frozen-v1.ndjson
```

Keep the trial file and its sibling `.journal` directory together. Each JSONL row captures an observed arm, including any provider or validation failure, per-attempt timing and available token counts. An interruption after dispatch leaves a journal claim to prevent redelivery. Preserve that claim and report the arm as indeterminate if its outcome cannot be established. When the authority confirms that it refused a reservation before any physical attempt, the collector records the denial in the journal and stops. Running the same command with the same files after the UTC reset resumes the unfinished schedule. The scorer includes all 56 frozen arm–case slots in its split denominators. Four selected trials support case-level observations only.

## Continue across the full frozen manifest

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

Eight of the 56 slots have published live measurements across the two collection dates. Full-schedule coverage in the automated tests uses synthetic provider responses. The development and holdout sets share some scenario families, including capacity, fields and labels.

## Production release 1.0.2

The v7 application received one live two-choice seat request and one explicit follow-up choice in the same editor session. It produced a clarification with zero operations, then a pending change citing the contributor’s reply. Each used one physical attempt. The frozen v2 corpus, prompt, archived provider observations and original scores retain their own denominators. The offline scorer now also rejects impossible attempt histories, inconsistent success statuses and mismatched model settings. Replaying the eight historical rows reproduced their original scores. [Production receipt](../docs/evidence/v1.0.2-anchored-v7-observation.json) · [Offline scorer tests](../tests/server-language-scoring.test.ts)
