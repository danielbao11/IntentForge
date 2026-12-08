# One full replication following a system-sleep interruption

The original 420-case primary comparison is permanently incomplete and ineligible. It recorded 15 of 840 scheduled arm outcomes, eight physical reservations and seven received native responses. The eighth local call had no reply. Its original SQLite reservation and missing native response are retained. No primary-case grades were calculated or inspected when this recovery rule was adopted. [Interrupted primary summary](../interrupted-primary/run.json) · [Receipt hashes and transport evidence](../interrupted-primary/evidence.json)

The eighth dispatch began at 04:01:47.678 UTC on December 8, 2026. The operating system entered sleep at 04:01:48 and woke at 04:51:39. The frozen HTTP client had a 240-second request timeout. llama.cpp logged a cancellation on wake. The original collector stopped as required. The available seven replies remain original observations. The missing reply has no substitute in this ledger.

## Frozen recovery procedure

Run the identical 840-slot schedule once, from the first slot to the last, in a new output directory with a new SQLite ledger. Keep the same source snapshots, corpus, model, shard hashes, executable, seed, settings, case order, per-case attempt cap, matched-body protocol and scorer. No old result or reservation will be imported into the new ledger. Publish every repeated observation and charge all physical local attempts to the accounting. If this sole replication also stops early, preserve it and withhold deployment. No outcome-dependent retry is permitted.

The measured host must register and retain a process-scoped macOS idle-system-sleep assertion. The launcher verifies the assertion before model dispatch and at completion, records the status and releases it on exit. It does not modify persistent power settings. [Recovery launcher](collect.py)

## Prespecified decision

1. The full replication must meet the original fresh 420 gate, both 360 ancestor comparisons, the 29-request controlled inspection and the earlier regressions.
2. The 412 requests never entered on the first run must independently produce at least five additional exact, authorized valid edits versus 18.1, zero prior exact losses, zero new or changed wrong proposals, and zero proposals on protected scope and unresolved-range cases. The subset contains 246 actionable requests, 84 clarification controls and 82 unsupported controls. Its membership was fixed solely by the stopping position. [Untouched IDs](unexposed-ids.json) · [Eight previously entered IDs](exposed-ids.json)
3. The original 15 arm outcomes supply no qualifying evidence. The separate outage and both sets of resource counts must remain visible, including the single unresolved attempt with unknown token usage. The independent corpus grader must also check the repeated full run and untouched subset.

The SHA-256 for the 412-ID file is `4a81806b35da0905d712df4c99f613884d2ba25343d0c688d2821725948ec60b`. The original source-and-model lock is `0f94f322cacaa1dd149b72aec306d66156215f9d`. All 420 entry points and both interpreter revisions stay frozen. [Recovery checker](check.py)

## Reproduction

Run `python3 -B eval/interpreter-resolution-420/recovery/check.py --prefix-only` to verify the original partial ledger, input cutoff and both ID hashes without grading. The complete replication’s raw files and source replay will occupy the canonical study directory; the original partial run stays in `interrupted-primary/`. Use `node eval/interpreter-resolution-420/replay.mjs` for the complete repeat, then `python3 -B eval/interpreter-resolution-420/recovery/check.py` for the combined decision and the 412-case result. The replication’s 420-case standalone score does not replace the additional recovery check.

To perform a new optional local reproduction on macOS, provide the exact model shard directory and llama.cpp executable from the frozen identity. The third argument must name an unused output directory. Use `python3 -B eval/interpreter-resolution-420/recovery/collect.py --model-dir "$MODEL_DIR" --server "$LLAMA_SERVER" --out "$NEW_DIRECTORY"`. This launcher verifies the binary and weights and uses only loopback.
