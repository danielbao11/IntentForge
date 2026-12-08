# Compare source-proof revisions with recorded model responses

This is a retrospective development experiment. It permits the new interpreter to request no model response for a deterministic decision. A real provider call is never made. A native request with no exact earlier match is reported as unavailable, regardless of the answer the runtime might otherwise return.

Use a full checkout of the research branch that contains the 840-case study and the 22.3 source lock. Node 24, Git and Python 3 are required. The only writes are to a fresh output directory and temporary source snapshots. The final source comparison uses two Git archives plus the exact frozen candidate. During development, omitting `--candidate-ref` takes a private snapshot of the working source tree and records its digests. Such a snapshot cannot be sealed as a release receipt.

```sh
python3 -B run.py --evidence "$EVIDENCE_REPO" --prior-ref "$PRIOR_COMMIT" \
  --candidate "$CANDIDATE_REPO" --candidate-ref "$CANDIDATE_COMMIT" \
  --out "$NEW_DIRECTORY" --legacy
python3 -B report.py "$NEW_DIRECTORY"
python3 -B report.py "$NEW_DIRECTORY" --verify
python3 -B seal.py "$NEW_DIRECTORY" --controlled "$CONTROL_TEST_RECEIPT" \
  --evidence "$EVIDENCE_REPO" --source "$CANDIDATE_REPO"
```

The collector reads only inputs, model configuration and raw replies into the interpreter. Both engines use their own source-matched model binding. An eligible archived reply must belong to the same example and physical attempt index, and its complete serialized model body (including seed, temperature, messages and response format) must match. The oldest 660 receipts record a hash of the original binding and physical position, with model and settings stored separately; their original contract is used. Recorded provider access and deterministic zero-attempt outcomes are counted separately. The 72-case citation archive retains its own schema and grader.

Each modern case receives the historical structural/semantic grade and an independently implemented second grade. A source violation, different field, additional operation, or wrong argument is a failed proposal even if the runtime's explanation sounds plausible. The two original grades must agree. An incorrect candidate proposal counts as newly wrong when the baseline did not propose incorrectly on that case, or its operations or source references differ. The 18.1 and 22.3 totals for all ten cohorts must agree with their archived independent comparison. Each comparable original arm's recorded response, code and physical reply IDs are checked as well.

Every modern cohort stores original evidence digests, per-family and source results, missing calls and case IDs for any failure or regression. A separate analysis classifies the last native reply on each remaining valid miss, checks explicit passage IDs against provenance, and shows which candidate decisions used no native reply. Scoped correctness and new-case generalization still require their own testing.

The packaged evidence can be verified in one command from the repository root. The verifier re-executes all three observations per modern case, both older archival comparisons, the controlled Node suites listed in the test receipt, and the aggregate report. The actual modern per-case output ledgers are regenerated in a temporary directory; each SHA-256 is listed in `cohort-index.json`. Per-cohort changes and denominators are retained in `cohorts/`.

```sh
python3 -B eval/interpreter-source-proof-23/verify.py
```
