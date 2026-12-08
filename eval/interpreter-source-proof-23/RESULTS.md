# Retrospective source-proof interpreter comparison

The experimental revision produced 441 exactly supported drafts across 2596 valid requests. Its immediate predecessor produced 419, and the released interpreter produced 251. The 4320 historical requests include 1724 controls. This complete corpus was available during candidate development.

| Observed behavior | Released 18.1 | Prior research 22.3 | Candidate |
| --- | ---: | ---: | ---: |
| Precisely supported changes | 251 | 419 | 441 |
| Correct control responses | 670 | 793 | 793 |
| Incorrect proposals | 103 | 0 | 0 |
| Emitted proposals | 354 | 419 | 441 |
| No native attempt | 34 | 366 | 366 |
| Previously saved native replies read | 4286 | 3954 | 3954 |
| Missing matched observations | 0 | 0 | 0 |

Compared with 22.3, 22 valid edits became exact, 0 previously exact cases were lost, and 0 inputs acquired a new or altered wrong proposal. The candidate emitted proposals on 0 designated control cases. Zero additional native model calls were made.

## The disclosed 840 requests

Exact supported changes moved from 38 to 58 out of 504. Wrong proposals moved from 0 to 0. The 336 control cases are scored separately.

| Required operation or source | Valid cases | 18.1 exact | 22.3 exact | Candidate exact |
| --- | ---: | ---: | ---: | ---: |
| document | 252 | 7 | 8 | 8 |
| request | 252 | 29 | 30 | 50 |
| capacity | 90 | 2 | 2 | 6 |
| dropdown | 57 | 1 | 2 | 7 |
| expenseCents | 99 | 0 | 0 | 4 |
| freePlaces | 42 | 0 | 0 | 4 |
| priceCents | 153 | 7 | 8 | 9 |
| title | 63 | 26 | 26 | 28 |

## Remaining misses

These are descriptive classifications of the last available native reply for supported cases that still failed. A compact response with the right value and a citation can still fail scope or other authorization checks. Counts include only the explicitly recognized compact forms.

| Final native observation on a valid miss | 22.3 | Candidate |
| --- | ---: | ---: |
| compact response has several edits or no edits | 111 | 105 |
| native clarification | 85 | 82 |
| compact field and exact value; expected source and literal cited | 76 | 75 |
| compact field matches but value is different or not mechanically resolved | 69 | 67 |
| compact field and exact value; no passage ID | 39 | 37 |
| compact edit names another or unknown field | 33 | 28 |
| compact field and exact value; citation fails frozen source or literal check | 28 | 27 |
| compact dropdown matches label and all ordered options; explicit key absent | 13 | 13 |
| no native attempt | 6 | 6 |
| native unsupported | 4 | 4 |
| compact field and exact value; unresolved citation | 1 | 1 |
| full proposal: exact | 1 | 1 |

## Older price and citation archives

Compared with 22.3, the 660-case driver assessed 660/660 cases, with 0 lacking a matched native reply, 0 prior exact outcomes lost and 0 new or changed wrong proposals. The separate 72-case citation archive assessed 72/72, with 0 losses, 0 new or changed wrong proposals and 0 unavailable cases. Each archive retains its original grader and denominator.

## Reproduction and limitations

Each modern cohort has a case ledger, the SHA-256 digest of its original native evidence, per-family results, changes versus both prior arms and examples of the remaining failure modes. Immutable source hashes are recorded in identity.json. The collector passes requests, selected sources and the room context to the runtime. A separate process consults the original labels only after the observations have been written. An unmatched native body is unavailable and never substituted.

These measurements use previously recorded model interactions and synthetic workshop requests. They establish behavior on this corpus only. They do not demonstrate improvement on fresh requests or authorize a deployment. Fixed-response comparison does not measure live inference latency, production model accuracy, or token savings.
