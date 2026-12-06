# Collect and verify the price expansion

The input manifest and its independent expected outcomes were frozen before tuning. The 108 scheduled slots alternate which decoder originates a real call. The comparator reconstructs the first message for all 108 cases and requires byte-identical model inputs and valid byte lengths. One returned stream can then be scored with each decoder. An unseen repair remains unassessed. [Design](DESIGN.md)

The operator verifies the current account's Workers Free plan and dashboard neuron meter immediately before each segment of up to nine slots. Save the account ID, plan `Workers Free`, ISO UTC `checkedAt`, rounded-up `meterUpperBound` and `priorAppAttempts` in a private file outside Git. On December 6 UTC the eight earlier research archives contained 304 physical attempts. New attempts go into a single durable, account-bound journal. The native model is fixed. No gateway or paid provider is configured. [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

The account guard reserves 200 neurons per physical attempt, including a repair. It carries forward the greater of the account meter and estimated unposted usage across all studies and preserves 300 neurons of headroom. The expansion allows up to 116 physical attempts total. The collector can stop early on quota or provider failure. A partial receipt prefix can be scored with the same scheduled denominators. Inspect unresolved dispatches before considering resumption.

Run the operator command in the repository root with Node 24 and the pinned Wrangler dependency. Use the same private directory throughout the study, and a new account check for each segment.

```sh
node eval/price-expansion/collect.mjs --phase primary --slots 9 --ledger "$private_dir" --preflight "$account_check"
node eval/price-expansion/collect.mjs --export --ledger "$private_dir" --preflight "$account_check"
```

The credential-free replay reads physical responses and verifies the original decoder's output, input hashes, complete dollar quotations and denominators. To check the historical control separately, supply a clean checkout of public release `aebf9f3`. All these verification commands run offline.

```sh
node eval/price-expansion/score.mjs eval/price-expansion/results/receipts.ndjson eval/price-expansion/results/run.json
python3 eval/price-expansion/audit.py
node eval/price-expansion/control.mjs "$clean_v13" eval/price-expansion/results/receipts.ndjson
```
