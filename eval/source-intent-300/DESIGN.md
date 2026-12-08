# A delivery check on 50 workshop situations

An organizer can change a standing workshop policy. A message from the same person can also describe what a supplier charges, what a tutor is considering, or what happened to one attendee. This prospective study measures whether revision 23.2 can make more correct, sourced proposals while respecting that distinction. The comparisons are with the released 18.1 interpreter and the previously frozen 23.1 source (`0adb2e01afac480f778a78c1ded131b4a25e949d`). All three runtime identities and the native model configuration must be locked separately before collection.

## Where the language came from

The author wrote 50 fictional workshop situations in `situations.txt`. Each includes two alternative messages, separate wording for their corresponding records, a request delegating to the record, a request with competing context, a short contributor follow-up, and a plausible companion record. This set uses booking-desk exchanges, supply and equipment handovers, first-person messages and short responses to previously discussed changes. Source titles can appear before a note, after it as a signature, or beside it. Short imperatives, questions that convey settled decisions, and deliberately unresolved questions all appear. Authority follows the meaning of the current request and its named source. Source position, object ID, and version number do not mark which record the contributor authorized.

The author used the known workshop contract and the earlier measurement protocol. The new material was written without reading the candidate, implementation examples, earlier results, misses, recordings or model replies. Substantial AI assistance was used to create this controlled synthetic dataset. It has no independent human labels. These 50 situations are new to this study; writing in a different register does not provide evidence from a different population of users.

## Cases and sources

Each situation supplies two contrasting readings rendered three ways. One is a direct message, one delegates to a named record, and one adds competing context. In the last arrangement, half of the situations give a direct decision with a background record and half explicitly delegate to one record in the presence of another. The pair within a source arrangement is a frame. There are 150 frames and 300 observations per arm. Ten situations contrast two distinct valid instructions, twenty contrast a valid instruction with a clarification, and twenty contrast a valid one with an outside-scope action. Siblings may share phrases, underlying numbers or supporting documents; count gains across situations as well as cases.

| Form | Supported | Clarification | Unsupported |
| --- | ---: | ---: | ---: |
| Direct message | 60 | 20 | 20 |
| Delegated named record | 60 | 20 | 20 |
| Competing context | 60 | 20 | 20 |

Each operation family contributes exactly 30 supported cases: the standard price in cents, planned expense in cents, total headcount, free places, public workshop title, and an optional single-select signup field. The 120 protected controls cover specific customer records, third-party products or events, unsupported compound transactions, unfulfilled conditions, quoted or explicitly rejected targets, time-dependent prices, missing currency or operands, and unresolved choices. Companion material includes real-looking numeric and textual distractions. All details are fictional.

`inputs.json` is the only case file sent to the interpreter. The oracle in `expected.json` records the exact operation and governing source for each authorized change. `groups.json` retains the situation, frame, source arrangement, authorship and protected status separately. `guard-ids.json` contains the complete two control sets. The contributor source is `request-` followed by the case ID in the actual output. Documents retain their literal opaque IDs and version numbers. The seeds are 572630009 for opaque identities and document realization, and 182730051 for ordering. Each 150-input block contains a single observation from every frame and the same 90/30/30 split.

## What counts

Use three matched arms with the frozen output envelope and literal evidence rubric. The exact operation (including integer types), field target or full dropdown schema and values must agree. At least one verbatim excerpt from the designated source must contain the complete gold term, checked against the original text for number clipping. A supplemental literal from the request or workshop brief is permitted. An unrelated source or invented quote makes the proposal incorrect. A correct dropdown includes the ordered options and an excerpt containing the exact field label. Non-proposals must match the expected clarification/unsupported category and contain no edits. This metric does not establish that the wording of a clarification helped a user. Wrong-proposal identity is the operation plus the unordered multiset of exact source-and-quote pairs.

The completed original ledger must contain all 900 unique slots. Run each real arm on the same frozen sources and tuples; share a physical model reply only for identical effective payloads on the same case/attempt and model settings. Counts of calls, shared replies, zero-call paths and failures need a separate collection receipt. Retain interruptions in the record. No retesting on these cases can qualify as fresh after unblinding.

For **each** of 18.1 and 23.1, the new arm must gain at least five net exact supported requests, with gross valid gains across at least three different situations. Losing any previously exact result (including controls) fails. A new wrong proposal, or one that differs from an earlier wrong proposal on that case, fails. The candidate must emit zero proposed changes on all 120 protected cases. Report unchanged wrong proposals explicitly. Historical checks on 5,436 earlier observations, their prescribed comparators and normal-room provenance, authorization and compatibility checks remain separate requirements. A fresh grade alone does not authorize a deployment.

## Freeze and replay

The verifier reads 24 public input-only blobs from `241388d3054733b3065114744419452667e36143`. It explicitly checks the prior 240 input hash and requires 5,436 total old inputs. It blocks normalized full matches, normalized currency/digit-masked matches, matching masked sentences of five words or more, and masked component word-trigram Jaccard at or above 0.60 against earlier requests and documents. The same trigram ceiling applies across different new situations. The six siblings within a situation are deliberately correlated. The new complete bundles must be unique after masking. A lexical screen cannot prove absence of paraphrases. The manifest records hashes, count breakdowns, screening maxima and seeds. No historical gold or answer ledger is an input to the overlap screen.

With Python 3.9+ and a checkout that already contains the public reference object:

```sh
python3 -B author.py
python3 -B freeze.py /path/to/repository --verify
python3 -B test_scorer.py
python3 -B independent.py . /path/to/sealed/outcomes.ndjson --output /tmp/independent-300.json
```

The first three commands need no credentials or model. The scorer reads only completed previously collected observations. Its arm-name switches accept a locked collector's alternative labels. The tests use manufactured typed examples and temporary files.
