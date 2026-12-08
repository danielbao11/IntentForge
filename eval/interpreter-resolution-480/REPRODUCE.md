# Reproduce the final 480-case evaluation

Use Node 24, Python 3, Git, tar and a complete Git checkout. Run the commands below from the repository root. They reconstruct the locked sources, use the saved native model responses and require no inference, credentials or service plan.

```sh
node eval/interpreter-resolution-480/replay.mjs
python3 -B eval/interpreter-resolution-480/test_grade.py
python3 -B eval/interpreter-resolution-480/archives.py
python3 -B eval/interpreter-resolution-480/regressions.py
node eval/interpreter-resolution-480/supplemental29/check.mjs
python3 -B eval/interpreter-resolution-480/report.py --verify
```

A full fresh 480 comparison requires all 960 scheduled outcomes and an improvement of at least five exact valid proposals versus released 18.1. Every operation and supporting quote must be authorized. The candidate must lose no previous exact outcome, issue no new or changed wrong proposal and preserve the settled and ordinary positive controls. Emission on a protected individual booking, conditional or abandoned decision, or unresolved capacity range is disqualifying. Protected controls and related authoring frames are disclosed in the frozen manifest. [Scoring contract](grade.py)

Each earlier native case is replayed only from the exact request body, case and attempt index. On the historical 360, candidate 21 must preserve source-grounded exact results and add no wrong proposals versus 18.1, 20 or 20.1. On the 420 replay it must meet those conditions separately versus 18.1 and 20.1. Missing a required historical response fails the corresponding gate. The 900 disclosed inputs, 732 archival cases and earlier fixed-response suites are likewise compared separately to 18.1 and 20.1. The supplemental 29 room requests use 86 controlled reply conditions, with zero wrong proposals permitted and preservation of earlier correct positive conditions. These development and historical outcomes contribute no fresh numerator. [Historical paired comparisons](archives.py) · [Older regressions](regressions.py) · [Whole-room controlled fixture](supplemental29/check.mjs)

## Measured collection

The primary collection uses the Qwen2.5-7B-Instruct Q4_K_M weights, llama.cpp executable and generation settings pinned in `identity.json`, bound to loopback in offline mode. Each distinct physical request reserves a durable SQLite record before dispatch. Replies may be shared across arms only when all serialized settings and input bytes match the same case and attempt ordinal. A transport failure retains its reservation and stops collection. Original records are never overwritten. Verify relevant source hashes and emit all historical screens before beginning any held-out generation.

On macOS the measurement launcher registers and checks its own temporary idle-system-sleep assertion, then releases it when it exits. Neither the launcher nor the scorer changes a persistent power preference. The reproduction command below requires the pinned binary and shards with their original names and an unused destination outside the checkout. It generates new local responses and is optional; the recorded replay above is sufficient to inspect the published data.

```sh
python3 -B eval/interpreter-resolution-480/collect.py --check-power
python3 -B eval/interpreter-resolution-480/collect.py --model-dir "$MODEL_DIR" --server "$LLAMA_SERVER" --out "$NEW_DIRECTORY"
```

Real machine power interruption, missing returns, errors and abstentions must remain in their ledgers. The full evidence release applies only to the frozen study conditions and can neither guarantee future correctness nor measure a hosted model.
