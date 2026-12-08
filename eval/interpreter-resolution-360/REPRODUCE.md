# Reproducing the 360-request comparison

## Replay the observations

From a full Git checkout, use Node 24, Python 3, Git and tar. These commands use the recorded responses and require no provider, model weights or credentials.

```sh
node eval/interpreter-resolution-360/replay.mjs
python3 -B eval/interpreter-resolution-360/test_grade.py
```

The replay reconstructs the two exact interpreters from the full Git archive of public commit `17fbba9e0b966e93e0ce388e2be052fa87c59ab7` and the frozen 20 candidate patch applied to runtime-identical public source `eb8042d4336a0e33d61f3311d14773ac28cb0527`, verifies the study and source hashes, then invokes each interpreter again. Every model request must match its original serialized input, settings, case and attempt index. The replay verifies the exact output object and validation diagnostics after dropping timestamps and elapsed times, and runs the independent Python scorer. A shallow clone may first need `git fetch --depth=1 origin 17fbba9e0b966e93e0ce388e2be052fa87c59ab7`.

To recompute only the grades from the saved typed outcomes, run `python3 -B eval/interpreter-resolution-360/grade.py --verify`. This also works from a source ZIP. It verifies the casewise promotion decision but does not rerun the validator on the raw model replies.

## Repeat the local model condition

A fresh physical run is optional. It requires the two Qwen2.5-7B-Instruct Q4_K_M shards and llama.cpp b13043 pinned in `identity.json`. Verify the archive, binary and shard SHA-256 values against the identity. The measured condition used macOS arm64. Changes to hardware or runtime can change the outputs even with temperature zero.

Start the pinned local server in a separate terminal, with a path to the first shard. Its second shard belongs alongside the first.

```sh
llama-server -m "$MODEL_SHARD_1" --alias qwen2.5-7b-instruct-q4_k_m \
  --ctx-size 4096 --parallel 1 --host 127.0.0.1 --port 18820 --no-webui --offline
```

From the repository root, specify an unused directory whose parent already exists outside the checkout. The collector refuses to overwrite a previous run. It checks the advertised alias and sends calls only to `127.0.0.1` at the supplied port. Stop the server after collection.

```sh
node eval/interpreter-resolution-360/collect.mjs ../fresh-local-results 18820
```

Each physical call is reserved in SQLite before dispatch. An ambiguous transport failure retains the reservation, exports available evidence and stops both arms. The collector uses one case at a time and alternates which arm goes first. It reuses a native reply across arms only for byte-identical model input and generation settings on the same case and attempt index. Expected values stay out of the model context. Collection does not approve proposals or change a room.

The collector and replay use the published, hash-locked 300-case entry points with the 360-case study adapter. The scoring contract keeps the same literal-source rule and additionally reports every previously exact settled capacity decision lost. Case-level outputs from the 300 study stay intact.

The fresh release decision and older checks are reported separately. The older checks require no lost baseline-exact outcomes or newly wrong proposals under their original grading contracts, complete archive matching, and no newly wrong controlled operation. The historical 292-case suite also compares the entire response object for equality. Its process exit is preserved. Changed equality rows must be supported by the contributor’s exact price in a single, correctly cited, zero-attempt operation; the additional grounding grade and the original strict-equality failures are both published.

The corpus manifest records public baseline `17fbba9e0b966e93e0ce388e2be052fa87c59ab7`. Its interpreter and Worker source are identical to deployed reference `80f7b4c9d5c2de252a8a9c48d0fbdeb5c356e76a` and candidate patch base `eb8042d4336a0e33d61f3311d14773ac28cb0527`.
