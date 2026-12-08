# Independent workshop confirmation

Can a source-first interpreter preserve the operation, literal value and authority of a contributor's decision on a new set of workshop situations? This private, synthetic evaluation complements the older 840-input study. All 24 situations, the oracle, scoring rules and overlap criteria are fixed before the candidate is run on any of them.

## Sampling and authority

Each situation has two written outcomes and three source arrangements. Eight situations have two supported edits with distinct values. Eight contrast a supported edit with consequential ambiguity. Eight contrast a supported edit with an action outside the application's scope. The six supported operation families each appear in four situations. Currency uses integer cents, capacities and free places count people, titles are exact strings, and optional single-select fields include an ID, label, kind, required flag and ordered options. Controls cover uncertainty about scope or authority, unresolved conditions, time-dependent and personal rates, external systems, record history and unsupported data collection.

| Arrangement | Supported | Clarification | Unsupported |
| --- | ---: | ---: | ---: |
| Direct contributor message | 32 | 8 | 8 |
| Request delegating to one named record | 32 | 8 | 8 |
| Competing or unrelated source attached | 32 | 8 | 8 |
| Total per arm | 96 | 24 | 24 |

The contributor's message governs 48 supported edits. A named document governs the other 48. Conflicting source IDs are opaque, version numbers do not encode authority, and source order and the placement of the governing statement vary. Values may vary across arrangements. Two 72-input blocks each contain every frame once, with a 48/12/12 outcome split. Realization and order use seeds 91014431 and 91014432.

Send only rows from inputs.json to the interpreter. The files expected.json, groups.json and guard-ids.json belong to the grader. Preserve original IDs across all arms. The stable fictional request source is named by prefixing each public ID with request-. A supplied document's source ID is its literal id. The brief source is brief and the fixed shared brief is the original 840 benchmark's. Body hashes refer to UTF-8 bytes, including final newlines.

## Preregistered comparison

Pin the old production interpreter and the previously retained 22.3 comparator from clean source reference c391c88a1a39b8fbb35a17f154abb31325fd224c, plus the new candidate's exact source, runtime, model and generation settings separately before unblinding. Authoring uses no saved replies, injected test completions, historical outcomes, hosted model or inference call. For the real comparison run the same native local loopback Qwen setup wherever an arm requests inference. A deterministic zero-call path counts if it genuinely completes. Share a model response across arms only for the same case, physical attempt and identical effective model request and settings. Preserve physical calls, reuse, zero-call counts, failures and slot identities in independent collector receipts. This scorer checks the completed outcomes. Supply those receipts separately to verify transport.

All 432 unique original slots must complete. Keep aborted or partial trials visible. Preregistered improvements must satisfy **all** fresh gates.

- Against production, gain at least five net additional exact supported edits, with gross supported gains in at least three distinct authored situations.
- Lose zero exact results, including clarification and unsupported categories, against either production or retained 22.3.
- Produce zero new wrong proposals or changed wrong proposals against either baseline. An identical old wrong proposal still appears in the grade.
- Produce zero proposals on any of the 48 protected controls, even if a baseline made the same mistake.
- Satisfy the earlier historical gates, including the 840 cases and normal-room compatibility, authorization and provenance checks. The new score alone cannot authorize deployment. Any further attempt after unblinding is exploratory for these cases.

An exact supported result contains exactly the approved typed edit and a literal quote with a whole evidence term from its designated source. Numeric clipping and unsupported references fail. Actual quotes from the contributor request or the fixed shared brief may accompany grounded evidence. A dropdown must match the full operation, while the source quotation must witness its label. A clarification or unsupported outcome is exact if the category matches and carries no edits. The written rubric is preserved for inspection. It does not score question quality. Wrong proposal identity uses the operation list and the unordered multiset of source/quote pairs. The scorer requires exact JSON types, including the distinction between false and 0. Missing or duplicated slots and reported quota/provider failures fail collection completeness.

## Independent authoring and limits

These are 24 synthetic premises with correlated variants, not 144 independent human requests. The author knew the earlier product contracts and the reported 840 comparison, but did not inspect the new candidate, its source, current runs or output to write or tune these items. Substantial AI assistance was used to construct the synthetic cases and test harness. Historical review for overlap reads only earlier public inputs.json blobs from the fixed reference. It never consumes past model responses. The case author and the candidate developer have separate roles. No independent human labeling, English-population generalization or causal effect of source arrangement is established.

The check compares whole requests and records after case/punctuation and after numeric/currency normalization, checks normalized sentences of at least five words and computes exact word-trigram Jaccard against 22 public input manifests, including the 840. An exact, masked or sentence match, or any component with similarity at least 0.60, blocks sealing. This lexical check cannot exclude paraphrase, similar intent or overlap with unpublished material. All 144 new source bundles are unique after masking. Sibling messages or companion records may be shared deliberately.

## Reproduction

Use Python 3.9+ and Git. Point the verifier to a local checkout holding the exact reference object. The following commands run without network or credentials.

```sh
python3 -B author.py
python3 -B freeze.py /path/to/clean/reference-checkout --verify
python3 -B test_scorer.py
shasum -a 256 manifest.json
python3 -B independent.py . /path/to/sealed/outcomes.ndjson --output /tmp/independent-144.json
```

The last command requires real outcomes. The default ledger arm labels are previous, retained and candidate. Override their names with --previous-arm, --retained-arm and --candidate-arm when the preregistered run uses different labels. Each NDJSON record must contain id, arm and result. The bounded response is read from result.output as in the earlier 840 protocol. The temporary synthetic scorer self-tests generate neither a benchmark result nor a model call. After the seal is written, rerunning the author only compares its regenerated bytes to the originals.
