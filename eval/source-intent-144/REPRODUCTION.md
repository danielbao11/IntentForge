# Reproduce the three-arm workshop comparison

The experiment compares the released 18.1 interpreter, the opt-in 22.3 repair and the new candidate. Each receives the same synthetic request, workshop state, and selected sources. A separately authored oracle determines the intended operation, value and required original source. Its labels and grouping information stay outside the interpreter. Six related observations represent each underlying situation. This is an additional test of transfer with one local quantized model.

## Inspect the original run without inference

From the root of a full checkout, use Node 24, Python 3 and Git.

```sh
node eval/source-intent-144/replay.mjs
python3 -B eval/source-intent-144/grade.py --verify
```

The replay resolves source commits by their Git trees and matches each native response to its original case, attempt index, model settings and complete request body. Three arms rotate first position across cases. Identical requests can reuse a response across arms only within the same case. The ledger includes refusals, ambiguous requests, drafts that miss their source, and zero-call decisions. Replaying requires no model credentials.

## Original inference

The collector binds a single hash-verified llama.cpp server to loopback. It checks the two model shards, prevents idle sleep on its macOS host, records a physical reservation in SQLite before every call, and does not use a paid fallback. A new generation can differ even with pinned weights and a seed. Give a new collection its own output directory.

```sh
python3 -B eval/source-intent-144/collect.py --model-dir "$MODEL_DIR" --server "$LLAMA_SERVER" --out "$NEW_OUTPUT"
```

Promotion requires a complete independent comparison, at least five additional valid and correctly sourced drafts across at least three underlying situations, zero previously exact outcomes lost, zero new or changed wrong drafts and zero drafts on protected controls. The fresh comparison checks each of the two reference arms. Prespecified earlier cases and normal room behavior must also pass. If an arm has prior wrong drafts, a reduction in the total cannot hide a new wrong proposal elsewhere.
