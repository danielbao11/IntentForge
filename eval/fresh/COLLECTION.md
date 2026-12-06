# Collecting the fresh comparison

The public results can be scored offline. Live collection requires an operator with a verified Workers Free account and its current account-wide usage. The local collector uses the repository’s pinned Wrangler remote AI binding. A SQLite file in a private directory records each physical reservation before the dispatch, including repairs. The public application’s admission limits continue to apply to room traffic.

Use Node 24 and the dependencies from the lockfile. Create a private JSON file outside the checkout with the following fields.

| Field | Operator evidence |
| --- | --- |
| `account` | ID of the account whose current plan and usage were inspected |
| `plan` | `Workers Free` |
| `checkedAt` | ISO UTC timestamp of that check within the current hour |
| `meterUpperBound` | Upper bound for the displayed daily usage, rounded up when the display abbreviates it |
| `priorAppAttempts` | Prior IntentForge physical attempts recorded for that UTC day |

For the published collection all operators must use the same private ledger across phases and restarts. Set `study_dir` to its directory and `account_check` to the private JSON path. Run the commands from the repository root.

```sh
node eval/fresh/collect.mjs --ledger "$study_dir" --preflight "$account_check" --phase primary
```

The primary phase alternates previous and candidate order across the 16 requests. After all 32 primary slots finish, refresh the dated account meter and run the historical bridge.

```sh
node eval/fresh/collect.mjs --ledger "$study_dir" --preflight "$account_check" --phase historical
```

The journal binds the source hashes, protocol, UTC day and account. Each dispatch debits 200 estimated neurons. The collector stops before its calculated usage would exceed 9,700 neurons or before starting a 53rd physical call. At a new meter checkpoint it adds the token-based cost of all earlier study calls to the new reading to cover possible posting delays. A call without usage evidence retains its full 200-neuron estimate. Those figures are operational bounds. Cloudflare sets the account-wide Free allowance. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

`receipts.ndjson` and `run.json` in the private study directory contain the synthetic model evidence and collection metadata. The SQLite database, generated Wrangler configuration and account check stay private. Export the journal again with the same revision and account file.

```sh
node eval/fresh/collect.mjs --ledger "$study_dir" --preflight "$account_check" --export
```

A lost response leaves its reservation and slot in the ledger. Reopening a pending slot stops the collector. This preserves the observed denominator and prevents an uncertain dispatch from being sent twice.
