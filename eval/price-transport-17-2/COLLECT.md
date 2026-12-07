# Collecting the local transport comparison

Routine verification replays the archived receipts. A new model draw is a separate experiment. The collection command runs on an already provisioned local machine with Node 24, Git, llama.cpp and the two pinned model files. [Model and runtime identity](../price-transfer-17/results/local-run.json) · [Generation settings and study design](DESIGN.md)

Start llama.cpp b13043 on `127.0.0.1` with the Qwen2.5-7B-Instruct Q4_K_M first shard, both verified shards in the same directory, model alias `qwen2.5-7b-instruct-q4_k_m`, context 4096 and one parallel slot. The collector checks the model list, passes temperature zero, a 512-token output limit, JSON-object mode and seed 2026120703, and refuses redirects. It sends only the system and user messages. Verify the archive and weight SHA-256 digests against the published identity before starting the process.

Use a clean checkout of the final candidate and a second checkout of baseline commit `4983104607e392649ee4c585e47e789132b0a498`. From the candidate root, set `study_dir` to an absolute directory outside both repositories, `baseline_checkout` to the baseline path and `candidate_sha` to the full commit in the published run. Use a new private ledger for a new draw.

```sh
mkdir -p "$study_dir"
node --input-type=module -e 'import fs from "node:fs"; const run = JSON.parse(fs.readFileSync("eval/price-transfer-17/results/local-run.json")); console.log(JSON.stringify(run.runtime))' > "$study_dir/runtime.json"
node eval/price-transport-17-2/collect.mjs \
  --port 18746 --runtime "$study_dir/runtime.json" \
  --baseline "$baseline_checkout" --candidate "$candidate_sha" \
  --freeze 16b3ab80b7cf96c71bccb13731e39fb6195dca8b \
  --ledger "$study_dir/ledger"
```

The runner checks the frozen manifests and both implementation trees, then compares the serialized provider inputs before each pair. It executes physical baseline requests using code loaded from the baseline checkout. Each physical dispatch receives its own SQLite reservation. Successful exports include the observed response, its digest-bound input, resources, elapsed time and any failure. An interrupted dispatch leaves a durable entry that requires inspection. The collector stops at a provider failure or its 72-call budget.
