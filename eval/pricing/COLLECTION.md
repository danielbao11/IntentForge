# Collecting the pricing comparison

The operator CLI sends synthetic workshop requests through the native Workers AI binding. The public application uses its ordinary limits throughout. Only the verified Workers Free account, fixed Llama model, JSON-object output, temperature zero and a 512-token output ceiling can be used. Check the selected account's Workers plan and daily neuron usage before collection. Verify current free eligibility for the model. [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Study design](DESIGN.md)

Before contacting the provider, the collector captures 120 first inputs locally. If both interpreters produce identical, size-valid inputs for all 60 cases, one real response stream is collected per case. The originating interpreter alternates in the fixed manifest order. Otherwise the experiment uses the frozen schedule of 120 independent trials. There is room for eight repair calls in either design. Each slot permits at most one repair. Any missing response or different repair prompt during offline comparison stays visible in the results.

Use the same private journal directory outside Git for all segments. Before each ten-slot block, record a new account check in a private file with `account`, `plan` (`Workers Free`), `checkedAt` (current UTC ISO time), `meterUpperBound` (observed daily account reading rounded upwards) and `priorAppAttempts` (172 previously recorded attempts on December 6 UTC). The collector verifies these counts against six pinned archives. A day or account change invalidates the current journal. The journal also binds all request and versioned source hashes, decoder sources, scoring source, model settings, schedule and initial payload hashes. The terminal prints totals during collection. The export excludes the account identity and private location.

```sh
node eval/pricing/collect.mjs --phase primary --slots 10 --ledger "$private_dir" --preflight "$account_check"
node eval/pricing/collect.mjs --export --ledger "$private_dir" --preflight "$account_check"
```

Every physical attempt, including a repair, reserves 200 neurons before dispatch. The daily check preserves 300 neurons of headroom. At the December 6 handoff the last private study's fourth checkpoint contained 3,300 observed neurons rounded upwards plus 519 estimated outstanding. The last ten calls added 182 estimated neurons. The starting estimate is the largest of the new meter reading, the 4,001-neuron projection and the 3,950-neuron sum across all earlier same-day receipts. On a new UTC day prior usage is calculated anew. During collection a fresh account reading can increase the estimate. A delayed reading cannot erase already reserved usage. Missing token data retain the full reservation. Uncertain dispatches stay locked after a restart. The account meter is shared and can lag, so these token-derived figures are guardrails rather than a per-call invoice.

The optional control check compares the previous-branch decoder against the actual previous release in a separate clean checkout. Passing the receipts path checks the complete v11 output for every recorded response. It makes no provider calls.

```sh
git worktree add --detach ../intentforge-v11 cd340a3a2a50cfb431e9e5ccecdaa79c1b5431ad
node eval/pricing/control.mjs ../intentforge-v11 eval/pricing/results/receipts.ndjson
```

Previous studies retain their original journals and code hashes. To re-export a historical collector's private journal, use its original study commit. The public offline experiment can rescore all published studies in the current checkout.
