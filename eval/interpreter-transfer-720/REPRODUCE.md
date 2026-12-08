# Reproduce the 720-request confirmation

The released interpreter and candidate receive the same 720 synthetic requests and versioned documents. The 120 hand-authored situations each yield three request forms. Each of those 360 frames has two variants. Related variants are correlated. One local native response may serve both arms only when the request, seed, model settings, byte-for-byte native body and physical attempt index match on that same case. Reservations, use of a matching response, and pending proposals requiring no model call are reported separately.

The prespecified challenger was revised to 22.1 after a separate calendar-scope check disqualified its predecessor before collection. [Pre-collection amendment](AMENDMENT.md)

## Offline verification

Use Node 24, Python 3 and Git from a full repository clone containing both commits in `identity.json`. These commands read archived replies and require no accounts or inference.

```sh
node eval/interpreter-transfer-720/replay.mjs
python3 -B eval/interpreter-transfer-720/grade.py --verify
```

The replay reconstructs both interpreters from Git archives, compares every typed outcome with its recorded result and checks physical attempt identity before reusing a response. Two independently implemented historical scorers then grade the exact operation and literal source for each valid case. A citation to a different source or passage on a previously wrong proposal counts as a new error. A disagreement between the scorers fails verification.

The 432 valid and 288 control requests are scored separately. The preregistered fresh gates require at least five **net** additional exact supported proposals, with newly recovered valid proposals spanning at least three frames and at least three distinct underlying situations. No previously exact outcome can be lost. The candidate must emit zero new or changed wrong proposals and zero proposals on any protected control. All 1,440 outcomes must complete. Prior disclosed regression suites are separate release gates and contribute zero fresh cases. The initial frozen score rules apply equally to both arms.

## Run the local model again

Optional fresh generation requires macOS, the pinned `llama-server` binary, both pinned GGUF shards, an unused loopback port and a new output directory outside this checkout. The collector verifies each hash and holds a process-scoped macOS sleep assertion. It cannot fall back to a hosted model. New hardware may generate different responses, including with the same seed. The explicit replay above reproduces the observations from the original machine.

```sh
python3 -B eval/interpreter-transfer-720/collect.py --check-power
python3 -B eval/interpreter-transfer-720/collect.py --model-dir "$MODEL_DIR" --server "$LLAMA_SERVER" --out "$NEW_DIRECTORY"
```

The ledger reserves a separate row before every physical attempt. A failed transport leaves a recorded reservation and stops the run. Never discard interrupted observations or impute missing outcomes.
