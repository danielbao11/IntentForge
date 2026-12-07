# Operator and reproduction notes

The 120-case primary study compares the first locked candidate with release 14. Use only a verified Workers Free account, the existing native Llama binding and the frozen corpus. No user documents enter this study. Research runs use a private directory outside Git. Inspect the signed-in plan and account meter before each group of at most 20 slots. The hard physical ceiling is 128 attempts. The native request is reserved before dispatch and the shared ledger preserves a 300-neuron margin even if the account meter lags. On December 7 UTC, previous-day debits contribute zero and the visible account meter still covers unrelated account activity. Record previous same-day physical attempts in the operator check. A pending attempt requires investigation before resuming. [Free allocation](https://developers.cloudflare.com/workers-ai/platform/pricing/)

The private check supplies `account`, `plan` (`Workers Free`), `checkedAt` (current UTC time), a conservatively rounded `meterUpperBound`, and `priorAppAttempts`. Pass the same journal directory throughout. Capture a fresh plan and usage check between segments; reduce the segment size when headroom is limited.

```sh
node eval/price-grounding/collect.mjs --ledger "$private_dir" --preflight "$account_check" --phase primary --slots 20
node eval/price-grounding/collect.mjs --ledger "$private_dir" --preflight "$account_check" --export
```

Offline reproduction uses the saved model replies, exact input digest and expected results. Each response is scored under both recorded protocols. Alternation assigns ambiguous cases to the first origin and unsupported cases to the other. Both decoders see every successful response, including the negatives. The source and task checks do not depend on which arm ran physically.

```sh
node eval/price-grounding/score.mjs eval/price-grounding/results/receipts.ndjson eval/price-grounding/results/run.json
python3 eval/price-grounding/audit.py
node eval/price-grounding/control.mjs "$clean_control_checkout" eval/price-grounding/results/receipts.ndjson
```
