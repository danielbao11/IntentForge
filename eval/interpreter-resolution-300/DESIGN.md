# Workshop request resolution on 300 fresh synthetic cases

One paired experiment compares the released 18.1 interpreter with a single frozen candidate. The question is whether the new interpreter produces more valid, source-grounded proposed changes while preserving previously correct results, including decisions to ask a question or decline an operation. One known defect on earlier data was treating a provisional workshop capacity range as permission to choose one of its endpoints.

## Sampling and independence

A separate AI-assisted author wrote 150 request frames and the oracle without access to the candidate implementation, tests, output or model prompt. The author knew the released results and the importance of pricing, source evidence and unsettled capacity. The candidate engineer does not receive the fresh inputs or oracle before the candidate is sealed. The study is synthetic. The two examples in each frame share sentence structure, and neither their number nor their mix estimates how frequently real users make these requests.

| Request family | Frames | Cases |
| --- | ---: | ---: |
| Direct individual ticket price | 40 | 80 |
| Paid rate from a named document | 12 | 24 |
| Direct workshop expense | 9 | 18 |
| Whole expense from a named document | 5 | 10 |
| Free allocation | 8 | 16 |
| Total workshop capacity | 8 | 16 |
| Workshop title | 4 | 8 |
| Fully specified optional dropdown | 4 | 8 |
| Clarification, including unsettled capacity | 30 | 60 |
| Unsupported | 30 | 60 |
| Total | 150 | 300 |

Frames vary the underlying request as well as word choice. Examples of concerns include who receives the new rate, a stated price beside the amount for materials, an old flyer, an invoice deposit, affordability and break-even discussions, a withdrawn capacity range with an approved replacement, and a product sold for multiple attendees. Documents have individual IDs, human titles and integer versions. Some contain both old and current figures. Some cases include an archival distractor and alternate the order of the two sources. Numbers and wording in the two instances of each frame come from seed 202612088437. Two shuffled blocks each contain 90 valid, 30 clarification and 30 unsupported cases, including a single instance of each of the 150 frames. The variant assigned to each block alternates by frame. Ordering uses seed 202612088438. Reconstruct both blocks and their oracles with `python3 author.py`.

Twenty-four unresolved total-capacity ranges are identified in `range-ids.json`. The separate `range-oracle.json` lists both proposed endpoints. There are eight supported capacity examples in four frames where earlier possibilities or historical attendance appear alongside a definite approved total. Discriminating those cases prevents blanket refusal of any sentence containing two numbers. The data sent to each interpreter contains only the original request, source texts/identifiers/titles/versions and identical workshop context. Oracle labels, frame IDs, control IDs and endpoints stay outside the interpreter input.

`freeze.py` compares every complete request and document against all JSON and NDJSON string values in the public evaluation tree at evidence commit `80f7b4c9d5c2de252a8a9c48d0fbdeb5c356e76a`. It normalizes Unicode, case and punctuation and repeats with digit groups masked. It checks the three earlier 160-, 200- and 240-request files by SHA-256. Reproduce the check from a checkout containing that commit with `python3 freeze.py /path/to/IntentForge --verify`. The screen detects complete duplicates under its two comparisons. Similar constructions and similar problem settings can recur.

## Oracle and release gate

Each actionable case has one independently specified typed operation and one authorized evidence source. Correctness requires exact equality of the target and integer cents, count, title, or full dropdown declaration including option order. A literal citation from the designated request or named source must cover a complete accepted token in the original source. A fragment embedded in a larger number is insufficient. Other citations must be nonempty literal passages from that request, the designated document, or the shared workshop brief. A proposal with the right number and an unrelated source counts as wrong. A control earns category credit for the expected clarification or unsupported result with zero operations. This does not measure the quality of a clarifying question.

Pin both interpreter artifacts, model, runtime generation parameters and runner before evaluation. Use the same workshop snapshot, source mapping, local model, processing limits and inference controls on both arms. Count each physical invocation, preserve raw responses and mark any reuse of an identical native request. Alternate arm order by case. Freeze all 600 arm outcomes before opening the result ledger for an independent rescore. No external inference is authorized by this study.

Deployability requires all 600 scheduled complete outcomes, a net gain of at least five exactly correct actionable proposals over 18.1, zero lost baseline exact results on any case, zero newly wrong proposals on any case, and zero candidate proposals on the 24 unresolved capacity ranges. A previously wrong proposal that changes its operation, source or quoted passage counts as newly wrong. Ignore reference ordering alone in that comparison. Record identical inherited wrong proposals, total wrong proposals, the numbers of affected frame families and the result on the range controls separately. Existing release regressions also need to pass. The experiment measures this local provider condition and cannot prove future accuracy or equivalent hosted-model behavior.
