# When a contributor selects a price written in words

On the 720-case corpus, the earlier price chooser saved the complete authorized literal and exact cents for **115 of 135** supported price requests. The reviewed chooser saved **135 of 135**. Both versions saved **135 of 135** on the earlier 600-case corpus. These are retrospective results on known examples with the intended source, amount and individual-ticket decision supplied. The separate 720-case test of automatic interpretation keeps its original result. [Automatic comparison](../interpreter-transfer-720/RESULTS.md) · [Case-level chooser results](results.json)

| Disclosed price requests | Earlier editor | Reviewed editor |
| --- | ---: | ---: |
| All 135 in the 600-case corpus | 135 | 135 |
| All 135 in the 720-case corpus | 115 | 135 |
| Within those 135, the 122 missed by interpreter 22.1 | 103 | 122 |

The earlier manual workflow could save the typed price but its options depended on how the source printed the amount. Of the 19 missing full literals in the 122-request subset, 16 spelled out the dollar amount and three added “even” to a numeric amount. For the latter three, the earlier picker already offered the same cents under a shorter label. The reviewed picker preserves the entire phrase. A previously opened form can still submit its earlier shorter label. [Earlier price-choice inspection](../structured-recovery-378/price-coverage.json)

For a phrase such as “sixty-four dollars and nine cents,” the reviewed client offers the complete phrase. The server checks the selection against the cited source before saving a pending draft. A group fare requires a separate decision to use it as the price for an individual. Word amounts cover zero through ninety-nine dollars and, optionally, zero through ninety-nine cents. Mixed numeric and word fractions, larger spelled numbers, and other currencies lie outside the new grammar. Contributors can still use the generic structured editor. [Price chooser and HTTP tests](https://github.com/danielbao11/IntentForge/blob/d6a7f7167dc4e88b96b7e2521b01604d6d65b400/tests/server-human-spelled-price.test.ts)

## How to reproduce

In a full clone of this branch, run from this directory with Node 24 and Git:

```sh
python3 -B ../publication/with-sources.py node replay.mjs --verify
python3 -B ../publication/with-sources.py node boundaries.mjs --verify
```

The first command compares both pinned Git snapshots on 270 synthetic requests. The shared harness invokes the regular room HTTP handler and SQLite, creates named sources as needed, and checks the pending operation, original request, quote, source, unchanged accepted price and revision. The exact score additionally requires the selected literal to equal the full oracle term. The 122-request and 118-request subsets are cross-checked against previously archived room receipts. The old and new scores on both corpora include every offered or missing selection. [Replay implementation](replay.mjs)

The second command enumerates all 10,000 combinations of 0–99 dollars and 0–99 cents in one unambiguous English sentence pattern. All were offered with the complete literal and correct cents. This generated boundary check exercises spelling and arithmetic. It adds no independent language scenarios to the two corpus results. Both verifiers reproduced the saved results byte for byte from an independent local clone. [Enumeration](boundaries.mjs) · [Boundary result](boundaries.json)

The baseline is `7070d923f7283efddef9756eb6c08bdb3b4cf4d3`. The saved results retain the source identifier recorded at collection. The wrapper verifies the corresponding public source tree before replay. [Reviewed source](https://github.com/danielbao11/IntentForge/tree/d6a7f7167dc4e88b96b7e2521b01604d6d65b400) The measurement used zero model calls or hosted writes. It did not test whether a person would independently choose the correct amount, whether every offered option is appropriate for the intended business change, or whether the automatic interpreter improved.
