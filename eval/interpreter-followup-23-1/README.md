# Historical checks for the follow-up interpreter

This retrospective compares the candidate to production 18.1, the previous research revision 22.3 and the measured revision 23. It includes the 144 disclosed requests that motivated the follow-up, all 4,320 earlier synthetic decision cases and 732 earlier price/citation cases. Maintain the distinction between these development results and the separate prospective study.

Use the complete research Git history, Python 3 and Node 24. From the repository root, choose an unused output directory.

```sh
candidate=$(python3 -c 'import json; print(json.load(open("eval/source-intent-240/historical.json"))["runtimeCommit"])')
evidence=$(mktemp -d)/result
python3 -B eval/interpreter-followup-23-1/replay.py --repository . --candidate . --candidate-sha "$candidate" --output "$evidence"
python3 -B eval/interpreter-followup-23-1/seal.py --run "$evidence" --controlled eval/interpreter-followup-23-1/controlled.json --out "$evidence/historical.json"
cmp "$evidence/historical.json" eval/source-intent-240/historical.json
```

The runtime only receives the original request and independently selected evidence. Every model call in a replay must uniquely match the archived case, physical attempt index and serialized model input (including model and sampling parameters). A changed input has no native answer and is recorded as unavailable. The grader runs after observation. It counts valid edits only if the complete operation and cited provenance agree with the frozen oracle; it identifies newly wrong proposals by case, operation and source. The original 144 commit, native replies and results must remain byte-identical. The earlier 4,320-case baseline, 22.3 and 23 outputs are checked against their original combined ledger hashes.

## Measured outcomes on disclosed material

| Original cohort | Production 18.1 | Research 22.3 | Measured 23 | Follow-up 23.1 |
| --- | ---: | ---: | ---: | ---: |
| 144 disclosed requests, exact supported edits out of 96 | 7 | 7 | 7 | 24 |
| The same 144 requests, wrong proposals | 2 | 1 | 1 | 0 |
| Earlier 4,320 requests, exact supported edits out of 2,596 | 251 | 419 | 441 | 441 |
| The same 4,320 requests, wrong proposals | 103 | 0 | 0 | 0 |

Across the 144 disclosed inputs, the follow-up gained six correct capacity edits, four titles, four optional menus, two expenses and one ticket price over 23. It preserved every exact prior response and resolved the inherited wrong draft. All 732 earlier citation and pricing cases remained comparable to each of the three references with zero lost exact outcomes or new incorrect proposals. The matched replay made zero model calls. The independent ordinary test run passed 376 of 376 tests.

The 17 supported gains came from requests the implementation team could inspect. The separate 240-input study supplies the prospective comparison on unfamiliar wording. [Full historical verdict](results/historical.json) · [144-case differences](results/source-intent-144.json) · [Controlled test evidence](controlled.json)

A second run from a complete Git archive independently covered the new request, authority, allocation, field-flow and earlier controlled HTTP/SQLite cases. It used a loopback test double and made no inference calls. [Independent checks](independent-controlled.json)
