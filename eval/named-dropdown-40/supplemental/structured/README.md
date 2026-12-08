# Entering the field explicitly

A contributor who supplies the field definition and picks its source passage can complete all 20 supported workflows on both 23.4 and 23.4.1. The two runs used ordinary authenticated HTTP endpoints, separate editor and organizer sessions, fresh SQLite databases, and the exact runtime commits from the original study. The test took the contributor's selections from the disclosed oracle. It measures the structured editor's backend behavior under known-correct input. It does not measure what a person could infer or how successfully they could operate the browser UI. [Individual observations and pinned citations](results.json)

| Result | 23.4 | 23.4.1 |
| --- | ---: | ---: |
| Supported cases attempted | 20 | 20 |
| Exact, editor-attributed pending operation and literal citation | 20 | 20 |
| Organizer approval, atomic application and new registration | 20 | 20 |
| Original $25 quote and earlier answer preserved after reopen | 20 | 20 |
| Correctly persisted answer on a new $25 registration | 20 | 20 |
| One selected passage contains label, key and every option | 2 | 2 |
| Failed cases | 0 | 0 |

The editor selected the authorized note by ID and version and supplied the exact typed field. Its citation was a single complete sentence or line containing the label. When more than one was available, the audit selected the label-bearing passage containing the most components and broke ties using source order. In 18 cases the user-supplied field combined information distributed across multiple passages of the same note. The quote itself does not separately attest every option or the storage key in those cases. The receipt lists exactly which components occur in it.

The original automatic interpretations remain 0/20 on both revisions. None of these 40 structured submissions is an automatic interpretation success. No provider was configured or called. [Original confirmation](../../README.md)

Run from the repository root with Node.js 24 and Git. The verifier reconstructs each runtime from its commit and checks that the fresh outputs match the original receipt byte for byte.

```sh
node --no-warnings eval/named-dropdown-40/supplemental/structured/replay.mjs --verify
```
