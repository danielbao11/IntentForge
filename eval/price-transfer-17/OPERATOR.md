# Collecting and reproducing pricing transfer results

Use Node 24 and a private journal directory outside the checkout. `npm run experiment` and the normal test suite never call a model. The study has three separately labeled conditions. `offline.mjs` runs synthetic response fixtures. `local.mjs` invokes a single Qwen model over loopback. `collect.mjs` is the optional Workers AI collector and requires a verified Workers Free plan, current account meter, known same-day debits and independent evidence that the provider's recorded free allocation refusal has cleared.

## Local native collection

Pin the official Qwen2.5-7B-Instruct Q4_K_M shards and the llama.cpp runtime. Verify the downloaded checksums. Start a single-model llama-server bound to 127.0.0.1 with a stable alias. The public experiment report records the exact model and runtime digests. Supply a private runtime JSON containing `modelAlias`, `modelSourceRevision`, `runtimeVersion`, `runtimeArchiveSha256`, `platform`, and `modelFiles`. Each shard has its official filename, byte size and SHA-256. The collector verifies the literal loopback connection, the returned model identifier, all first-step decisions, and production source bytes against the candidate commit. It also protects against restarting with a changed model, collector, candidate or schedule. A partially completed call retains its debit.

```sh
node eval/price-transfer-17/local.mjs --port 18746 --runtime "$runtime_json" --lock "$candidate_sha" --ledger "$private_dir" --slots 120
node eval/price-transfer-17/score.mjs "$private_dir/receipts.ndjson" "$private_dir/run.json"
python3 -B eval/price-transfer-17/audit.py "$local_scores_json"
```

The CLI sends only the binding's system and user messages, response format, 512-token limit and temperature to the local server, plus model selector, seed 2026120703 and disabled streaming. It never selects a remote endpoint. The alias is checked before collection via `/v1/models`. Actual model calls are sequential and their maximum is 128. The journal retains unclassified or malformed outputs as observations. A technical provider failure halts the study at that slot. Investigate any incomplete receipt before resuming.

## Workers AI

Use the same native binding as the previous studies. A fresh operator check records the free plan, account, conservative `meterUpperBound`, UTC `checkedAt`, `priorAppAttempts`, any `additionalKnownAttempts` and `recovery`. The recovery record requires a factual `basis` of `provider-confirmed-recovery` or `published-retry-window-elapsed`, its UTC `at` timestamp and a private evidence description. A current zero meter alone does not demonstrate recovery from a provider error. Before any new dispatch, verify the UTC day, other known usage and evidence. Each segment of at most 12 new slots gets a new meter check. Every physical attempt is reserved before dispatch. A provider refusal terminates collection, including when more free quota was estimated locally.

```sh
node eval/price-transfer-17/collect.mjs --phase primary --ledger "$private_dir" --preflight "$verified_account_check" --slots 12
node eval/price-transfer-17/collect.mjs --export --ledger "$private_dir" --preflight "$verified_account_check"
```

Before the new study on December 7 UTC the journal chain contained 172 same-day attempts. The conservative projection was 3,774 neurons, including three later hosted errors at 200 each. The account-wide ceiling after headroom is 9,700. Corrections and additional account attempts are charged conservatively. The preceding research runs' schedule, receipts and source hashes remain separately archived.
