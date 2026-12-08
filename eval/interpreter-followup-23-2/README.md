# Historical interpreter replay

This retrospective covers 5,436 disclosed synthetic inputs. It includes 4,320 earlier decision cases, 732 earlier price and citation cases, and the original 144- and 240-request studies. The last two motivated the candidate work. This is development evidence. A separate prospective study is required before a release decision.

The 23.2 runtime recovered nine valid drafts relative to 23.1 and resolved the three wrong proposals in the disclosed 240-request study. The gains were four optional fields, three prices, one capacity and one free-place change. Across all 4,704 modern requests it emitted 479 exact drafts and zero incorrect ones. There were 2,836 supported edits, so low recall remains important. All 732 earlier legacy cases remained comparable with zero lost exact decisions or new wrong proposals. [Historical receipt](results/historical.json) · [Per-case comparisons](results/case-changes.json)

From the repository root, reproduce all five modern arms, the legacy comparisons, 13 source-and-authority tests and the 385-test ordinary suite with `python3 -B eval/publication/verify-23-2.py`. The separate 139-case contributor-assisted simulation can be replayed with `node eval/structured-recovery-240/replay.mjs --verify`. It supplies each structured operation and citation from the oracle.

Python 3, Git, Node 24 and the complete source history are needed. For the individual commands below, work in `eval/interpreter-followup-23-2`. Set `EVIDENCE` to a checkout containing the research study files and `CANDIDATE` to the repository containing the immutable 23.2 runtime. Choose new output paths. No stage has a network model provider.

```sh
python3 -B replay.py --repository "$EVIDENCE" --candidate "$CANDIDATE" \
  --candidate-sha "$RUNTIME_SHA" --output "$NEW_RESULTS"
python3 -B seal.py --repository "$EVIDENCE" --candidate "$CANDIDATE" \
  --run "$NEW_RESULTS" --controlled "$CONTROLLED_JSON" --out "$HISTORICAL_JSON"
```

The modern replay extracts five immutable interpreter trees. The only model replies it admits have the original case ID, physical attempt number, serialized request and settings. Missing replies count as unavailable. Original versions with matching studies must reproduce the full original output, status code and physical call IDs. Over the earlier 4,464 modern cases, the released and three prior research arms must reconstruct the byte-identical 23.1 ledger hashes. The 240-case native replies, case oracle and score are pinned to the original Git commit. Two archived independent graders must agree on the operation and its provenance.

Each cohort has per-family counts and case IDs for exact gains, any lost exact outcomes, newly wrong or changed wrong proposals, repaired wrong proposals and previous wrongs retained. Frequencies are synthetic-case counts. The older 732 cases retain their original scoring methods. The sealer checks all four older pairs against the original 23.1 baseline totals. In every cohort the old and candidate runtimes each use their own model binding.

`prior-snapshot.json` records the original study identities before candidate testing. A smoke replay can be run with the original `0adb2e01afac480f778a78c1ded131b4a25e949d` as `--candidate-sha`, adding `--revision workshop-interpreter/23.1 --only-240`. This calibration must reproduce the 23.1 self-comparison without a changed decision. The sealer accepts only the real 23.2 historical and controlled receipts.
