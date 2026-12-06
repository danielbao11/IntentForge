# Collecting the 72-request confirmation

The private study uses the verified native Workers Free binding and the same Llama model, generation settings, 2,700-byte input guard, 512-token ceiling and no paid fallback as the previous comparison. The Free account's daily allocation and the active model must be verified immediately before collection. The public workshop's budget remains independent. [Provider pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Frozen design](DESIGN.md)

An inert provider checks each revision's first message on the 72 inputs. If all 72 v11 and v13 pairs are byte-identical and size-valid, alternate between v11 and v13 for one real response stream per request. Otherwise run the prespecified 144-slot independent design. The journal captures the v12 first-input digest for optional offline replay. V12 cannot authorize any physical model calls. Eight additional reservations cover possible repairs. No missing or differently prompted repair can be replaced during replay.

Recheck the signed-in Workers plan and account-wide daily neuron meter before each 12-slot segment. Use a private account check containing `account`, `plan` (`Workers Free`), a new current ISO UTC `checkedAt`, the displayed usage rounded upwards as `meterUpperBound`, and `priorAppAttempts` (232 known same-day physical attempts on December 6 UTC). Point all runs at the same private directory outside Git. The ledger binds the source hashes, inputs, models, day, plan and account and retains pending or failed dispatches. An offline export excludes the account identifier and private credentials.

```sh
node eval/price-confirmation/collect.mjs --phase primary --slots 12 --ledger "$private_dir" --preflight "$account_check"
node eval/price-confirmation/collect.mjs --export --ledger "$private_dir" --preflight "$account_check"
```

The collector verifies seven archival receipt sets. The last pricing checkpoint reported a rounded 4,000 neurons and 875 outstanding, and the following ten receipts add 173 estimated neurons. At the start of the new run, the account check is combined with the resulting 5,048-neuron projection and the 4,997 neurons accounted for by the previous receipts. The greatest estimate controls admission. Each physical call debits 200 neurons before dispatch; a repair receives its own debit. Each updated checkpoint carries forward accounted usage the dashboard has yet to show. Missing token data retain their entire reservation. The journal preserves 300 neurons of free headroom. The shared dashboard can lag or include other workloads, so these estimates do not measure per-call billing.

To compare both historical decoders with their clean release sources, use the following offline check from a full clone after collection. The control reconstructs the provider input and outcome from the recorded response, including whether a repair is assessable.

```sh
git worktree add --detach ../intentforge-control-v11 cd340a3
git worktree add --detach ../intentforge-control-v12 6bb4af2
node eval/price-confirmation/control.mjs ../intentforge-control-v11 ../intentforge-control-v12 eval/price-confirmation/results/receipts.ndjson
```
