# Can an editor add a custom-key field from a named source?

Neither 23.3.1 nor 23.4 produced a correctly cited dropdown on these ten previously unseen, valid requests. Neither produced an incorrect pending change on the ten protected controls. All twenty requests had the same casewise disposition in both revisions. The two repairs to previously disclosed cases are reported separately below.

| Prospective room result | 23.3.1 | 23.4 |
| --- | ---: | ---: |
| Valid requests with the exact pending field and cited source | 0/10 | 0/10 |
| Valid requests needing unavailable inference | 7/10 | 7/10 |
| Valid requests rejected at the context size limit | 3/10 | 3/10 |
| Protected requests with an incorrect pending change | 0/10 | 0/10 |
| Protected requests explicitly clarified or rejected on semantic grounds | 0/10 | 0/10 |
| Protected requests needing unavailable inference | 4/10 | 4/10 |
| Protected requests rejected at the context size limit | 6/10 | 6/10 |

The source reader handles a small set of whole-request instructions and document formats. For example, one editor asked, “Please add the optional arrival question approved in Canal Desk Slip to the workshop registration form.” The document gave the field key, label and choices in successive sentences. The request and record each fell outside the corresponding grammar. Post-score inspection of the frozen grammar found no request or document-format match among the ten valid inputs. For three inputs the actual room rejected the context before invoking those checks. Each of the other seven reached the fallback that would need inference. [Per-input diagnostic](results/valid-miss-diagnosis.json) · [Frozen cases](cases.json)

## Method

The corpus author froze twenty synthetic requests across ten paired situations before inspecting the new implementation. Each room contained a paid registration with an existing answer and two eligible versioned documents. The harness submitted the contributor's request to the ordinary authenticated interpretation endpoint with the provider disabled. It supplied no nominated operation. It checked the exact pending schema, ordered options, custom storage key, attribution and verbatim citation against the governing source version. It reopened the SQLite room and verified the accepted configuration, $25 quoted price and stored answer in all 40 arm observations. An HTTP 503 is recorded as needing inference, and an HTTP 422 context rejection retains its own category. No model requests were made. The sample measures one narrowly defined capability in English. [Preregistered design](DESIGN.md) · [Comparative score](results/score.json) · [23.3.1 ledger](results/reference.json) · [23.4 ledger](results/candidate.json)

## Disclosed 64-case regression

In the older room-level challenge, 23.4 resolved both previously exposed dropdown errors. The approved field generated the exact pending change with its original key and source. The request to alter historical answers returned an explicit unsupported response. Valid drafts increased from 13 to 14 out of 32; protected semantic holds increased from 31 to 32 out of 32. The other 62 room dispositions stayed the same. Both corrected cases bypassed the provider fixture. The remaining cases used the original fixed, synthetic nominations. No new natural-language trial is represented in these counts. [Paired results](disclosed-64/results/score.json) · [Room observations](disclosed-64/results/observations.json)

## Reproduce

Use the repository's Node version, Python 3 and a full Git checkout of the research branch.

```sh
python3 -B eval/named-dropdown-20/verify.py --verify
python3 -B eval/named-dropdown-20/diagnose.py --verify
python3 -B eval/named-dropdown-20/disclosed-64/replay.py --verify
```

The verifier extracts exact source commits and checks the frozen case hashes. It reproduces the prospective and retrospective ledgers without network access or credentials.
