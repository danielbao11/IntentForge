# Reproducing the 240-request comparison

## Replay the observations

From a full Git checkout, use Node 24, Python 3, Git and tar. These commands use the recorded responses and require no provider, model weights or credentials.

```sh
node eval/interpreter-citation-240/replay.mjs
python3 -B eval/interpreter-citation-240/test_grade.py
```

The replay reconstructs the two exact interpreters from the published v1.1.4 commit and this study’s incremental 18.2 candidate patch, verifies the study and source hashes, then invokes each interpreter again. Every model request must match its original serialized input, settings, case and attempt index. The replay verifies the exact output object and validation diagnostics after dropping timestamps and elapsed times, and runs the independent Python scorer. A shallow clone may first need `git fetch --depth=1 origin tag v1.1.4`.

To recompute only the grades from the saved typed outcomes, run `python3 -B eval/interpreter-citation-240/grade.py --verify`. This also works from a source ZIP. It verifies the casewise promotion decision but does not rerun the validator on the raw model replies.

## Repeat the local model condition

A fresh physical run is optional. It requires the two Qwen2.5-7B-Instruct Q4_K_M shards and llama.cpp b13043 pinned in `identity.json`. Verify the archive, binary and shard SHA-256 values against the identity. The measured condition used macOS arm64. Changes to hardware or runtime can change the outputs even with temperature zero.

Start the pinned local server in a separate terminal, with a path to the first shard. Its second shard belongs alongside the first.

```sh
llama-server -m "$MODEL_SHARD_1" --alias qwen2.5-7b-instruct-q4_k_m \
  --ctx-size 4096 --parallel 1 --host 127.0.0.1 --port 18817 --no-webui --offline
```

From the repository root, specify an unused directory whose parent already exists outside the checkout. The collector refuses to overwrite a previous run. It checks the advertised alias and sends calls only to `127.0.0.1` at the supplied port. Stop the server after collection.

```sh
node eval/interpreter-citation-240/collect.mjs ../fresh-local-results 18817
```

Each physical call is reserved in SQLite before dispatch. An ambiguous transport failure retains the reservation, exports available evidence and stops both arms. The collector uses one case at a time and alternates which arm goes first. It reuses a native reply across arms only for byte-identical model input and generation settings on the same case and attempt index. Expected values stay out of the model context. Collection does not approve proposals or change a room.

## Inspect the remaining price misses and disclosed regressions

The pricing diagnosis reads the final stored native response on each missed valid pricing request. The regression check rebuilds both interpreter revisions and compares their saved behavior across five disclosed collections. Both commands use local files and require no model.

```sh
python3 -B eval/interpreter-citation-240/pricing-misses.py
python3 -B eval/interpreter-citation-240/regressions/check.py
```
