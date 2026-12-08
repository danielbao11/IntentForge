# Reproduce the 420-case confirmation

Use a full Git clone, Node 24, Python 3 and tar. The following commands run offline, without a provider, weights, credentials or charge. Run them from the repository root.

```sh
node eval/interpreter-resolution-420/replay.mjs
python3 -B eval/interpreter-resolution-420/test_grade.py
python3 -B eval/interpreter-resolution-420/compare360.py
node eval/interpreter-resolution-420/supplemental29/check.mjs
python3 -B eval/interpreter-resolution-420/regressions.py
python3 -B eval/interpreter-resolution-420/report.py --verify
```

The first command reconstructs both interpreters and replays every native response. Each recorded request must match the byte-identical serialized body, model settings, case and attempt ordinal. Python independently grades typed results against the frozen operations and authorized literal source. The released baseline at the manifest’s public Git SHA has byte-identical server, Worker and engine source to `80f7b4c9d5c2de252a8a9c48d0fbdeb5c356e76a`. The candidate is reconstructed with its complete incremental patch from `eb8042d4336a0e33d61f3311d14773ac28cb0527`.

The retrospective 360 comparison executes the actual baseline, the exact frozen revision 20 and the 20.1 candidate. It checks that baseline and revision 20 reproduce their saved outputs, then compares the new outputs separately against both. Missing native input counts as unmatched and disqualifies the run. A frozen operation or citation changing on a wrong proposal is a new error. The 29-request supplemental probe exercises the room HTTP and SQLite interfaces with 86 combinations of bounded provider replies. These fixture calls are distinct from generated observations.

To qualify, the candidate must gain at least five exact actionable edits on all 420 fresh cases with no new or changed wrong proposal, no lost baseline-exact result, no proposal on any designated unresolved/scoped control and preservation of ordinary positives. It must additionally preserve all earlier casewise checks, lose no exact result or introduce a new wrong proposal against either prior interpreter on the disclosed 360 cases, emit zero wrong proposals on the supplemental 29 and retain their previously correct positive edits. Inspect `score.json`, `prior360.json`, `supplemental29/results.json` and `regression-results.json` separately.

## Optional new local collection

The original condition uses the pinned Qwen2.5-7B-Instruct Q4_K_M shards and llama.cpp b13043 listed in `identity.json`. Verify their hashes. In a separate terminal run:

```sh
llama-server -m "$MODEL_SHARD_1" --alias qwen2.5-7b-instruct-q4_k_m \
  --ctx-size 4096 --parallel 1 --host 127.0.0.1 --port 18821 --no-webui --offline
```

Pass an unused destination outside the checkout to `node eval/interpreter-resolution-420/collect.mjs ../new-local-420 18821`. Stop the server when the command finishes. Every physical attempt is reserved in SQLite first. A transport failure retains the reservation and stops both arms. At most two attempts are permitted per case and arm. A local regeneration on different hardware may differ. The raw archived replay requires no generation.
