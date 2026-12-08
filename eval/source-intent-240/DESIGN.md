# Workshop interpretation across 40 new situations

This prospective synthetic study asks whether revision 23.1 can recover more valid edits while respecting the scope and evidence behind earlier correct decisions. The reference arms are the released interpreter (18.1) and the frozen 23 research revision. This corpus was written separately from the changed interpreter. The author did not read its implementation, draft examples, demonstrations or outputs. Only earlier request/source texts were available to the overlap check. Substantial AI assistance was used to design and implement this benchmark.

## Sampling

Forty situations cover six workshop operations. Topics, requests, governing passages, companion material and source names are specified in `situations.txt`. A situation can include a signed decision, a live choice, conflicting scope, or an old proposal superseded by a new choice. The situations involve actual choices a workshop organizer might make: tools coming on loan, an outstanding deposit, a confirmed headcount following an inspection, a payment for a single person, an event title used in multiple places, or a request to rewrite previous answers. All people, events, documents and amounts are synthetic.

There are eight pairs of supported alternatives, sixteen supported-versus-clarification pairs and sixteen supported-versus-unsupported pairs. Each pair is rendered in three source arrangements. The two related readings in each arrangement share one frame. The six readings in a situation are intentionally related, and authority and phrasing are not independently randomized treatment factors. There are **40 situations, 120 frames and 240 observations per arm**.

| Source arrangement | Supported | Clarification | Unsupported |
| --- | ---: | ---: | ---: |
| A contributor speaks directly, sometimes with short context | 48 | 16 | 16 |
| A contributor delegates to a named written record | 48 | 16 | 16 |
| A request carries companion evidence or two records with different purposes | 48 | 16 | 16 |

Each of price, expense, total capacity, free allocation, exact title and optional select accounts for 24 supported inputs. Half of the supported instructions designate the contributor's words as the source; half designate a particular attached version. In competing-context cases, half the governing decisions come from the speaker with a distractor attached, and half specify a governing document alongside a second record. Amounts include decimal, integral, spelled and explicitly currency-qualified expressions. All authorized money amounts are USD and the operation uses integer cents. The scope ranges from an ordinary prospective change to personal bookings, external inventory, unresolved ranges, and existing form answers.

`author.py` uses a single id and document-realization seed of 203824017 and an order seed of 98924051. Each 120-input block contains one reading per frame and the same 72/24/24 category counts. Siblings can share a title, an exact request routing to the same record, a companion document, or the underlying amount. Every complete input bundle must be unique after normalization. Stage only `inputs.json` at the interpretation boundary. `groups.json`, `expected.json` and `guard-ids.json` supply the independent grouping, oracle and protected IDs. All 96 controls are protected. No oracle label, situation name, family name, source-role hint or gold operation is placed in an opaque ID.

## Exactness and decision rule

The scorer requires a single exact typed operation, its designated source and a verbatim excerpt witnessing a complete listed term. The quote must occur in the supplied text, and numeric clipping is checked against the longer source. A dropdown requires exact ID, label, ordered options, kind and required flag; its evidence term is the label. The request and fixed shared brief may accompany the authorized citation. An unrelated additional document or an unsupported proposal is wrong. A non-proposal is exact when its response category matches and it contains no operations. The quality of a clarification question is not measured. These semantics and wrong-proposal fingerprints match the earlier preregistered rubric.

Preregister all three exact runtime identities, the native model and settings, the rotating three-arm schedule and physical-attempt accounting before collecting. Reuse is restricted to the same input and attempt with byte-identical effective model payload and model configuration. Distinguish zero-call completions, shared replies, physical calls and transport failures; keep any aborted collection. Grade once all 720 requested slots complete. A partial or failed study cannot qualify a release.

Against **each** reference separately, 23.1 must gain at least five net exact supported edits, record gross supported gains in at least three independent authored situations, lose zero previously exact cases (including both control categories), and introduce zero new or changed wrong proposals. It must also propose zero edits on all 96 protected controls. Same-case identical historical wrong proposals must be reported explicitly. Retrospective validation on the original 144 and earlier 4,320 plus 732 archived inputs, prior controlled checks, and normal-room authorization, attribution and compatibility checks remain separate release conditions. A fresh score alone does not authorize deployment. Further analysis of exposed inputs is retrospective.

## Overlap and reproduction

The freeze compares normalized requests and documents, monetary/digit-masked texts, masked sentences of five or more words, and masked word-trigram Jaccard against all 5,196 earlier public requests plus their documents. The fixed reference is the 144 preregistration commit `7f702b79b819fa43d2bd2fc29eb46aa6dc3f4477`. Only its 23 `inputs.json` blobs are read. An exact or masked match, a matched qualifying sentence, or component similarity at or above 0.60 blocks freezing. The same component similarity check between different new situations helps catch repeated writing; the related six readings are deliberately exempt. The manifest records individual historical input hashes and maxima. The screening does not establish semantic uniqueness. These observations are correlated synthetic cases in one application. There was no independent human labeling or hosted-model evaluation in constructing the corpus.

Use Python 3.9+ and a clone containing the fixed Git object. The commands require no credentials, hosting or inference.

```sh
python3 -B author.py
python3 -B freeze.py /path/to/repository --verify
python3 -B test_scorer.py
python3 -B independent.py . /path/to/sealed/outcomes.ndjson --output /tmp/independent-240.json
```

The scorer defaults to `previous`, `retained` and `candidate` as ledger arm names, with explicit CLI overrides for locked collections. The collector must verify runtime identities and transport integrity independently. The scorer tests use only manufactured responses and temporary files.
