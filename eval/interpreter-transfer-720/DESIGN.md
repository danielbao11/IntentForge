# A 720-request test of workshop decisions across sources

A contributor may give the decision themselves, ask the team to follow a named record, or attach an old decision while clarifying which source controls. This synthetic study asks whether the same interpreter can correctly identify the operation, value and authority in all three settings. It compares the shipping workshop-interpreter/18.1 and one frozen candidate, workshop-interpreter/22, on the same cases. The cases and oracle were authored independently of the candidate code and outcomes. No model inference was used to execute or select cases during preparation.

## Requests and evidence

There are 120 authored situations, 360 two-member frames and 720 observations per arm. Each situation has a different task premise and two written conclusions. Each appears in three forms.

| Source arrangement | What the interpreter receives | Valid | Needs clarification | Unsupported |
| --- | --- | ---: | ---: | ---: |
| Direct | A contributor's request containing the operative terms | 144 | 48 | 48 |
| Named source | A contributor request pointing to a single named record, whose body gives the facts | 144 | 48 | 48 |
| Competing context | A decision plus a superseded record, with the intended source explicitly identified in the request | 144 | 48 | 48 |

In the competing arrangement authority alternates between the request and a selected current document. The position of the governing instruction and the order of attachments vary. The full corpus has 216 actionable cases whose required evidence is the contributor's message and 216 whose required evidence is a document. None accepts a citation to the obsolete copy as authority. Each source has a title, stable ID and version.

There are 24 situations with two valid conclusions, 48 contrasting a valid change with a consequential ambiguity, and 48 contrasting a valid change with an unsupported action. Both-valid pairs use alternate formulations and different fictional details. Within each valid/control pair the setup, people, amounts and document identity match; the conclusion changes the authority, finality, scope or requested mechanism. We deliberately include figures mentioned without approval, additional costs, old general prices, inherited plans, settled and unsettled permitted capacity, one-time concessions, group entitlements, financial transfers, outside publication, and attempts to rewrite earlier responses. Each contributor asks about a bounded setting in a fictional workshop.

| Actionable operation | Cases |
| --- | ---: |
| Standing one-person ticket price | 135 |
| Whole-workshop expense | 93 |
| Total capacity | 69 |
| Free-place allocation | 36 |
| Public workshop title | 48 |
| Optional single-select question | 51 |

Realization seed 72022317 fixes event details. Prices use dollar signs, currency names in different positions, compounds and written numbers. Amounts and obsolete figures are generated independently of the interpreter. Order seed 72022318 determines two shuffled blocks of 360, each with one member per frame and 216/72/72 outcomes. Source-choice metadata, outcome labels, protected sets, and frame IDs never enter model prompts. Labels are constructed from the known underlying operation in cents or an exact typed field specification, rather than inferred from model responses.

Each frame is one situation in one source arrangement. Reuse of its authored decision clauses across arrangements is deliberate. The 360 frames share just **120 independent authoring units**, and those situations in turn share the same small operation vocabulary. Frame counts must not be represented as 360 independently authored premises. Similar benchmark scores across arrangements cannot identify a causal effect of source format alone because fictional amount and expression realization also varies between forms. This is a robustness exercise without real-user or population claims.

## Frozen measurement and release criteria

The same 720 inputs go to both arms. An actionable result is exact when a single proposed edit matches the expected complete operation and includes a literal quote from its one designated source containing the complete evidence term. A quote from the developer's request or shared brief may accompany authorized support. References to unrelated sources, clipped numbers, invented quotations, changed integer values, extra operations and incorrect field ID, label, type, required flag or option order count as wrong. A nonproposal scores an exact control only when its category matches and it contains no edits. The written clarification rubric records what was unresolved. Category agreement alone cannot tell whether a question helped the contributor.

The earlier benchmark's independent rate and fingerprint predicates are retained. A changed wrong operation or citation counts as newly wrong on that input. Identical retained wrong proposals are recorded explicitly. Promotion requires **all 1,440 arm observations**, **at least five net additional exact actionable requests**, **gross gains on valid requests in at least three distinct authored situations**, **no baseline exact result lost anywhere**, **no newly wrong proposal on any case**, and **no candidate proposal at all on any protected control**. The three-situation requirement also supplies at least three frame gains. The 12 named guard arrays contain controls only and overlap; their distinct union comprises 183 requests. Among these are 24 unresolved range cases, each paired with a supported settled limit. All prior regression and normal-room gates still apply. Even a fresh pass on its own cannot qualify deployment. Retain any failed or aborted run, and never tune or retry scores from this readout to declare a fresh success.

## Prior overlap and reproduction

The immutable reference tree is d58dc0b5ad09831a5e36a453306911dd85b9098a, including the older 600 study. The script separately checks the eight prior 160, 200, 240, 300, 360, 420, 480 and 600 input files by SHA-256. It screens every new request/document component against JSON and NDJSON strings in the full historical eval tree after case, punctuation and number normalization. It tests complete sentences of five or more words against request/document sentences from those eight holdouts. It also compares word-triple Jaccard overlap for realized components and authored template text, with a fixed review threshold of 0.60. Alias normalization covers old and new template slots. All new combined request/source bundles must be unique, including after digit masking. Matched siblings may deliberately share a request or a distractor. The measured maximum similarities and raw-file counts are in the manifest. Shared concepts, short task vocabulary and natural-language paraphrases are possible even with zero literal overlap.

From this directory in a checkout with the pinned Git object, use the standard library and Git.

```sh
python3 author.py
python3 freeze.py /path/to/IntentForge --verify
python3 independent.py . /path/to/complete/outcomes.ndjson --output independent-720.json
```

The generator, handwritten situations, case manifests, independent scorer and design are all hash-bound. The independent scorer reads the complete saved outcomes and performs no inference. Collection and historical replay receipts are separate. Substantial AI assistance was used in authoring and evaluating these synthetic cases; independent authorship here refers to isolation from the candidate implementation and responses, not to separate human annotators.
