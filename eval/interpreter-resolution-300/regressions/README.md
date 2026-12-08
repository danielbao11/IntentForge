# Disclosed regression checks

Each comparison rebuilds both interpreter source trees from the published Git archive and candidate patch. These assessments use previously disclosed native responses or controlled provider fixtures. They generate zero fresh model calls. The separate 300-case study measures the frozen candidate on unseen wording. [Fresh results](../RESULTS.md)

From a full checkout using Node 24 and Python 3, run the following command.

```sh
python3 -B eval/interpreter-resolution-300/regressions/check.py
```

## Archived responses

Ten earlier collections supplied 660 cases. The archived-input comparison assessed 660, counting 422 actionable cases. Exact actionable results were 314 → 314. Wrong proposals were 0 → 0. Previously exact cases lost numbered 0; newly wrong proposals numbered 0. The original suite-specific scoring functions were retained. [Per-collection counts](results.json)

The separate 72-case archived citation comparison found 3 → 3 exact actionable edits, 15 → 16 exact results overall, 0 losses and 0 new wrong proposals. These 732 cases reuse the relevant previously observed responses. Hosted model accuracy requires a separate evaluation.

## Previously disclosed development cases

| Cases | Valid edits, 18.1 → 19 | Exact, all cases | Newly wrong | Previously exact lost | Unmatched inputs |
| --- | ---: | ---: | ---: | ---: | ---: |
| interpreter-holdout-160 | 14 → 15 | 43 → 44 | 0 | 0 | 0 |
| interpreter-confirmation-200 | 14 → 18 | 56 → 61 | 0 | 0 | 0 |
| interpreter-citation-240 | 27 → 45 | 81 → 102 | 0 | 0 | 0 |

A stored native reply is available to an arm only for the original case, attempt index and exact serialized request body. Each previously incorrect proposal must preserve its full operations and citation signature to be treated as inherited. These 600 cases informed implementation decisions and remain development evidence. [Detailed case IDs](results.json)

## Controlled review

The controlled suite uses 40 distinct request texts. Seven range requests were probed at both endpoints, giving 47 request/target scenarios. Each was presented with three controlled replies, for 141 paired comparisons. Exact valid cases were 8 → 15 across 15 positive fixture pairs. Wrong proposals were 34 → 0, with 0 new wrong operations and 0 previously exact valid cases lost. This control targets operation correctness and literal request attribution. The frequency of these provider replies was unmeasured. [All controlled requests, replies and results](controlled-cases.json)

The 26-case older scope suite had 1 → 3 correct expected operations on 3 positives and 0 → 0 incorrect ticket-price proposals on 23 other inputs. The unrelated expense control is assessed separately in the results.

## Historical assertion failure

The unchanged 292-case equality oracle returned exit status 1. It preserved exactly 278/292 entire response objects. Its 14 differences involved 2 distinct requests. The historical expectation required identical outputs even for the malformed provider tuple contrasts. In the additional grade, 14/14 changed outputs contained a single 4,329-cent ticket-price proposal, a literal quote of the contributor’s request, and zero dispatches. Both criteria and the failing original result remain inspectable. [Original equality failures and additional grounding grades](results.json)

These suites overlap semantically. Their denominators are reported separately because pooling controlled probes, historical requests and development examples would overstate generalization.
