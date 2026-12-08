# Reproduce the independent workshop replication

The deployed 18.1 interpreter and the 22.2 research candidate receive the same 840 synthetic requests and versioned sources. Each of 140 situations contributes three source arrangements and two variants. The resulting observations are correlated. They measure this English workshop contract with one local quantized Qwen model.

The corpus author worked separately from the candidate implementation. The case manifest, labels and release conditions were frozen before collection. The release requires all 1,680 outcomes, at least five net additional exact valid proposals, gains spanning at least three distinct situations, zero lost exact results, zero new or changed wrong drafts, and zero proposals on protected controls. The previously disclosed comparisons must also retain every exact result without adding a wrong draft. [Case design and exclusions](DESIGN.md)

## Replay without model calls

Use Node 24, Python 3 and a full Git clone. These commands verify the recorded input bodies and the output produced by the two frozen runtimes.

```sh
python3 -B eval/interpreter-transfer-840/verify.py
node eval/interpreter-transfer-840/replay.mjs
python3 -B eval/interpreter-transfer-840/grade.py --verify
python3 -B eval/interpreter-transfer-840/report.py --verify
```

A native response is shared between arms only for the same case, attempt index, settings and byte-identical body. The ledger distinguishes physical dispatches, cross-arm reuses, and output that required no model call. A different computer or a new model generation may give different answers.

## Generate a separate local run

The original local collection uses macOS, a hash-pinned llama.cpp binary and two hash-pinned GGUF model shards. The collector checks the binary and weights, binds only to the loopback interface and holds a process-scoped power assertion. It reserves each physical attempt before dispatch. An interrupted run retains its ledger and partial outcomes.

```sh
python3 -B eval/interpreter-transfer-840/collect.py --model-dir "$MODEL_DIR" --server "$LLAMA_SERVER" --out "$NEW_DIRECTORY"
```
