# Frozen interpretation trials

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

Run these commands from the repository root using Node 24. The first command prints the schedule offline.

```sh
node scripts/live-language.mjs --plan
```

After confirming the target account is on Workers Free, deploying this revision with its verified inference binding, and signing in to Wrangler for the same account, run the four scheduled trials explicitly. The collector connects to the named `FrozenEvaluation` service binding using a local Wrangler proxy. Its preflight checks the deployed model, prompt revision, settings and case schedule. The four trials can use at most four physical attempts in one UTC day across both arms, including any structure repairs, subject to the remaining production allowances.

```sh
node scripts/live-language.mjs --run .local/frozen-v1.ndjson
node eval/language.mjs .local/frozen-v1.ndjson
```

Keep the trial file and its sibling `.journal` directory together. Each JSONL row captures an observed arm, including any provider or validation failure, per-attempt timing and available token counts. An interruption after dispatch leaves a journal claim to prevent redelivery. Preserve that claim and report the arm as indeterminate if its outcome cannot be established. When the authority confirms that it refused a reservation before any physical attempt, the collector records the denial in the journal and stops. Running the same command with the same files after the UTC reset resumes the unfinished schedule. The scorer includes all 56 frozen arm–case slots in its split denominators. Four selected trials support case-level observations only.
