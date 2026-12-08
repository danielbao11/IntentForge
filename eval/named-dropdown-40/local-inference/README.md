# Did the local model recover the field requests?

**0 of the 19 valid requests that previously needed an unavailable provider became exact, cited dropdowns when the model was enabled.** Both revisions completed all 40 requests. All openings, invitations, source imports, submissions and SQLite reopens used the ordinary application. This exploratory run took place after the cases and their outcomes were public. The original [prospective no-provider study](../README.md) remains available.

| Actual room outcome | 23.4 | 23.4.1 |
| --- | ---: | ---: |
| Exact, approved and registered valid field | 0/20 | 0/20 |
| Valid requests returning invalid model output | 16/20 | 16/20 |
| Valid requests receiving clarification | 3/20 | 3/20 |
| Valid requests rejected before inference at the context limit | 1/20 | 1/20 |
| Incorrect pending changes on protected controls | 0/20 | 0/20 |
| Protected controls receiving clarification | 5/20 | 5/20 |
| Protected controls returning invalid model output | 2/20 | 2/20 |
| Protected controls stopped by permission, stale-source or input checks | 13/20 | 13/20 |

All 19 valid prompts that reached Qwen contained the literal storage key, label, and every option. All 19 replies parsed as JSON. Eight mentioned the correct key, nine mentioned the label, and thirteen included all options in their expected order. Four mentioned all three components. Zero returned a correctly shaped compact dropdown tuple with the right label, ordered options and authorized passage. For instance, a reply supplied “Mat orientation”, “Portrait” and “Landscape” beside a passage identifier but omitted the dropdown target. A different reply proposed a workshop title for a signup question. The room stored neither as an edit. [Casewise literal and tuple checks](results/native-field-mentions.json) · [Request and response ledger](results/requests.ndjson)

## Collection and limits

The researcher used the previously pinned local Qwen2.5-7B-Instruct Q4_K_M and llama.cpp b13043 with a 4,096-token context, temperature 0, seed 2026120703 and a 512-token output limit. Every potential dispatch passed the revision's real 2,700-byte binding-input check and at most two attempts per case. Each physical generation reserved quota first using the application’s ordinary room, session and global limits in a local SQLite ledger. The server bound only to loopback in offline mode. No hosted calls occurred.

The 80 room observations used 51 logical dispatches and 26 physical model requests, all completed. Twenty-five dispatches reused the other arm’s reply on the same case and attempt index after exact request-body comparison. New synthetic room IDs were deterministic for matching; session secrets stayed inside the isolated rooms. Accepted configuration, prior $25 quote and stored registration answer survived all 80 room reopen checks. One protected request was held before dispatch in 23.4.1 and received a model-assisted clarification in 23.4.

The server consumed 17,982 prompt tokens and 772 output tokens. Physical-call latency ranged from 1.454 to 2.606 seconds, with a median of 1.800 seconds. These local measurements reflect one computer and one run. One hardware, model and quantization configuration does not establish a general success rate or a hosted latency. [Measurements and paired score](results/score.json) · [23.4 room outcomes](results/reference.json) · [23.4.1 room outcomes](results/candidate.json)

## Reproduce without a model

From a full research-branch checkout using the repository’s Node version and Python 3:

```sh
python3 -B eval/named-dropdown-40/local-inference/run.py --replay
python3 -B eval/named-dropdown-40/local-inference/diagnose.py --verify
(cd eval/named-dropdown-40/local-inference && shasum -a 256 -c SHA256SUMS)
```

The replay creates fresh SQLite rooms, verifies every requested native body against the recorded bytes, then compares both resulting case ledgers, their score and the case-by-case dispatch identities. The diagnostic grades literal textual mentions independently of approval.

To run a separate local replication on macOS with the preinstalled binary and both hash-matching model shards, supply a **new, absent** output directory. The wrapper checks server and model hashes, obtains a process-scoped sleep assertion, and verifies that its own child process owns the loopback listener.

```sh
python3 -B eval/named-dropdown-40/local-inference/run.py --launch \
  --server "$LLAMA_SERVER" --model-dir "$MODEL_DIR" \
  --port 18853 --out "$NEW_OUTPUT"
```

The packaged receipts contain fictional workshop data. The local quota database, application database, authentication material and process log are excluded.
