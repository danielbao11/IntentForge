# Retesting the disclosed source-field requests

Revision 23.4.1 recovered all ten valid fields from the previously disclosed 20-case challenge. Each pending change had the requested custom key, ordered options, contributor and a verbatim citation from the governing document version. It explicitly held all ten protected requests. Five required clarification and five requested unsupported changes. All prior registrations retained the original answer and $25 quote. [Paired score](results/score.json) · [23.4 ledger](results/previous-20.json) · [23.4.1 ledger](results/candidate-20.json)

| Outcome | 23.4 | 23.4.1 |
| --- | ---: | ---: |
| Disclosed valid field requests with exact, cited pending drafts | 0/10 | 10/10 |
| Disclosed controls receiving an explicit hold | 0/10 | 10/10 |
| Disclosed controls yielding an incorrect pending change | 0/10 | 0/10 |
| Older fixed nominations yielding an exact valid pending change | 14/32 | 14/32 |
| Older protected nominations explicitly held | 32/32 | 32/32 |
| Older protected nominations incorrectly drafted | 0/32 | 0/32 |

The 20 rooms had no provider configured. The 64-case comparison used the earlier synthetic nomination fixture, with two requests resolved ahead of dispatch in both revisions. Neither experiment used live inference. The harness first regenerated all 84 previously published 23.4 observations and checked them against the original records. The current counts measure the repair on known inputs. The [original prospective results](../README.md) and [separate 40-case confirmation](../../named-dropdown-40/) answer different questions. [Full older-room ledger](results/fixed-64.json)

From a full Git checkout of the research branch, run:

```sh
python3 -B eval/named-dropdown-20/retrospective-23-4-1/replay.py --verify
```

The verifier extracts both executable source trees from Git, runs both case sets through the ordinary room API, reopens the SQLite databases, and compares four generated files byte for byte.
