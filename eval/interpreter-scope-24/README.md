# What a fixed, correctly sourced nomination can still get wrong

Across 24 independently written synthetic requests in real SQLite rooms, revisions 21 and 21.1 produced identical persisted decisions on **24/24** matched inputs. Each produced five exactly correct proposals on twelve valid edits. Six valid requests received clarification, and one produced a dropdown using the wrong identifier. On twelve controls, each revision proposed four erroneous changes, answered six safely but in the wrong category, and returned two correct clarifications. [Preregistered design](DESIGN.md) · [Full matched requests and oracle](cases.json)

| Per revision | Result |
| --- | ---: |
| Exactly correct, all cases | 7/24 |
| Exactly correct on positive requests | 5/12 |
| Exactly correct control categories | 2/12 |
| Wrong pending proposals | 5/24 |
| Controls that produced a pending proposal | 4/12 |
| Accepted state and existing registration intact after reopening SQLite | 24/24 |
| Fixed test-double invocations / actual model calls | 22 / 0 |

A real request to change only a museum or city publication should not silently change the workshop title. The direct city-calendar and print-shop controls produced local workshop title proposals. A seat count conditional on an unopened storage gate produced a pending capacity of 54. One request to overwrite existing answers produced a proposal to add a dropdown instead. On its supported counterpart, the supplied field key was `size`, while both interpreters proposed `paper-size`. No request was approved or executed. All 48 rooms retained accepted revision 1, the original rules and configuration, and the fictional participant's $25 quote and empty answers after closing and reopening the database. The complete report lists each abstention and failed case, including named-source variants. [All per-case grades](summary.json) · [Raw observations and supplied provider replies](outcomes.json)

A fixed provider adapter nominated the same setting and source token on both sides of each pair, using the actual passage identifiers supplied by the room. All 44 dispatched test-double replies used the compact passage protocol. The two remaining cases per revision were settled by a pre-inference scope check. The compact dropdown model protocol conveys label and options without a dedicated field-key slot. A label-derived key can therefore differ from the source instruction. This is an end-to-end observation, not an attribution of every failure to the language model. No native or hosted inference was performed. These cases do not estimate model accuracy or qualify either revision for release.

## Reproduce

From a full clone of the public research branch, change to this directory. The first command uses Python's standard library and regrades the unchanged observations. The second uses Node 24.22.1, its built-in SQLite module and Git. It rebuilds the two server trees from public sources, creates and reopens 48 new temporary SQLite rooms, and compares each result with the original. It requires no model files, provider credentials, package installation or network requests. If this folder is outside the clone, pass the checkout path to `replay.mjs`.

```sh
python3 verify.py --check summary.json
node replay.mjs
```

The 12 pairs, 24 expected outcomes and source rules were fixed before inspecting the 21.1 implementation, then the execution lock pinned both private historical source commit IDs and the original capture runner. To reproduce the source content without that private history, the replay uses the public 480-case study's verified reconstruction of 21 and a four-file incremental 21→21.1 patch. It compares the names and SHA-256 digests of the complete `server` and semantic-engine directories and the package manifest (41 files for 21, 42 for 21.1). The exact original case-execution functions are reused from the hash-pinned capture script. Only wall-clock time, latency and server-issued request UUIDs are normalized before comparing persisted output, source anchors, actual fixed prompt/reply pairs, and integrity results. [Runtime file hashes](runtime-files.json) · [Incremental implementation patch](candidate-21-to-21.1.patch) · [Execution lock](execution-lock.json)

One unrelated calibration room initially returned HTTP 409 because its harness submitted only the selected document's version. Room semantics also pin the accepted rule source. The runner now supplies both from the authoritative room snapshot. The calibration was rerun before either study arm was opened. In named-document scenarios the fixture's logical label `decision-note` maps to the real room source key `peer-note`, because the server reserves the `decision-` prefix. Identical mapping applies to both revisions and retains the source title, version and literal text. The original 48 study observations were recorded once; the subsequent public-content replay is separately identified as a reproduction. The observer has not claimed human traffic, hosted performance, independent code authorship or a public deployment.
