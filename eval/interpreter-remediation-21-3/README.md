# Post-study repair of workshop interpretation

The 600-case prospective comparison withheld revision 21.2. Its five lost settled-capacity edits and its thirteen incorrect drafts provided the examples used to develop revision 21.3. All measurements on this page are retrospective. They cannot establish performance on further requests or qualify a deployment.

| Interpreter | Exact on 360 actionable requests | Incorrect proposals across all 600 | Exact across all 600 |
| --- | ---: | ---: | ---: |
| Released 18.1 | 33 | 19 | 117 |
| Measured 21.2 | 39 | 13 | 132 |
| Corrective 21.3 | 46 | 0 | 148 |

**314 of 360 actionable requests still lacked an exact draft.** Direct ticket prices were exact on 8 of 91, and source-based ticket prices on 9 of 44. These results concern synthetic cases and archived responses from the study’s configured local model. No new inference was performed.

## What changed in the disclosed cases

- Five settled overall capacity decisions were previously treated as pending. The corrective reading requires an issued count and a mandate to apply that count. A conditional lookup requires an explicitly named source, fulfilled prerequisite and matching final count. All five source-linked proposals were recovered.
- Two optional dropdowns had the correct label and ordered answers but a storage key derived from the visible label. The corrective reader compares the cited slots and preserves the contributor’s explicit key. Both proposals were recovered.
- The unquoted spelling of a workshop title ended with a phrase naming a venue. The earlier draft included the venue as if the contributor had settled that boundary. The corrective result offers both literal titles for clarification. This valid request still lacks an exact proposal.
- Ten protected requests targeted a different destination, past record, private booking or off-site artifact. The corrective boundary removed the ten out-of-scope drafts. Blocking an edit does not imply that the detailed refusal matches every oracle. The case table records the actual output and exactness separately.

The full 600-row table preserves the original outcome's kind, code and native receipt IDs for both earlier revisions. It includes the corrective proposed operations, exact source quotations, nonproposal results and independently scored outcomes. Compare [casewise.ndjson](./casewise.ndjson), [summary.json](./summary.json), and the [original independent study](../interpreter-confirmation-600/RESULTS.md). The original raw outputs and receipts remain in their study folder.

## Reproduce from the research repository root

Use the repository’s supported Node 24 and Python 3. The replay loads the actual server entry point and supplies an archived native reply only when the source case, physical attempt number, and exact serialized input all match. The output and code of each original 600-case arm must match its recorded observation before verification can complete.

```sh
python3 -B eval/interpreter-remediation-21-3/check.py
python3 -B eval/interpreter-remediation-21-3/earlier.py
python3 -B eval/interpreter-remediation-21-3/other-checks.py
node --test tests/server-issued-capacity.test.ts tests/server-requested-identity.test.ts tests/server-proposal-destination.test.ts
```

The main command verifies the bundled summary and casewise bytes. Use its `--output` option with an empty destination to keep a separate copy. Both Python replay commands accept `--source-root` and `--data-root` for an external checkout. The last Python command reruns the two older archives and both destination checks and compares their JSON with each saved result.

## Prior cases and room behavior

The seven previous corpora contain 2,160 requests. All 2,160 yielded identical typed outputs and result codes in 21.2 and 21.3, with all required native replies available. The separate 660-case archive yielded 526 exact outcomes for each revision, including 315 exact actionable outcomes and zero wrong proposals. The 72-case archive yielded 16 exact outcomes, including three exact actionable outcomes and zero wrong proposals, on each revision. Different studies have different case mixes and scoring rules. [Earlier replay](./earlier.json) · [660-case archive](./archive-660.json) · [72-case archive](./archive-72.json)

The SQLite diagnostic submitted the ten protected cases and their ten matched siblings through the ordinary HTTP endpoint and retried each request with its original key. Fixed native responses were supplied, with passage IDs remapped to exact source/text matches in the newly created room. Each revision made 20 fixture calls. The earlier version stored ten protected edits, and the corrective version stored zero. Among siblings, pending drafts decreased from three to two because the ambiguous venue title now returned a clarification. Both previously exact sibling edits remained available. The tests checked unchanged accepted state and registration records. A separate final-boundary sweep evaluated 5,520 recorded arm outcomes, including 383 existing proposals, and suppressed zero previously exact proposals. [SQLite outcomes](./destination-sqlite.json) · [Boundary results](./destination-history.json)

The combined local source passed type checking, lint, the frontend build and 314 unit and integration tests under `npm test`. No fresh model evaluation, provider mutation or production rollout was part of this remediation.
