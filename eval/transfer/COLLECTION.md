# Live confirmation collection

The registration covers 12 synthetic requests under three fixed interpreter revisions. The 24 primary slots alternate which revision runs first for each request. The historical interpreter runs once per request after primary collection. Each operator segment handles 12 pending slots in schedule order. [Study design](DESIGN.md)

Use Node 24 and the installed lockfile dependencies. Check the signed-in Cloudflare account’s Workers plan and current daily neuron reading before each segment. Use the private JSON fields and directory layout described in the first study’s [collection guide](../fresh/COLLECTION.md). This registration requires 96 prior application and study attempts on December 6 UTC. The collector verifies those attempts from four hash-pinned receipt files.

With a single private study directory and the private account check, run the primary command twice. Record a fresh plan and meter check between executions. Refresh it once more before the historical phase.

```sh
node eval/transfer/collect.mjs --preflight "$account_check" --ledger "$study_dir" --phase primary --slots 12
node eval/transfer/collect.mjs --preflight "$account_check" --ledger "$study_dir" --phase historical --slots 12
```

Each physical model attempt reserves 200 estimated neurons before dispatch. The whole registration permits at most 40 attempts. The admission check adds the upper bound of the observed account reading, 2,549 estimated neurons for the 96 earlier calls, the token-derived cost of this study’s completed calls before the latest snapshot and 200 for each later reservation. Calls with missing token usage retain the full 200 estimate. This deliberately counts potentially posted usage twice to cover dashboard delay. At least 300 neurons of headroom must remain.

The same private SQLite journal records every segment. The signed-in account identifier, generated remote binding and database stay outside the repository. The public evidence uses the synthetic transcripts, hashes and usage counters. The historical first-study collector and its original code hashes remain available at its [frozen commit](https://github.com/danielbao11/IntentForge/tree/dc8dbb2). [Cloudflare daily free allowance](https://developers.cloudflare.com/workers-ai/platform/pricing/)
