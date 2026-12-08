# Can a contributor select the complete price already in the request?

On a separate fresh 135-price set, the corrected chooser saved the exact amount on 135/135 assignments, compared with 109/135 for v1.1.4. [Fresh confirmation and all results](FRESH-METHOD.md)

The 480-request language study contained 124 valid price assignments. An explicit choice from a quoted passage is a different workflow. This audit asks whether the actual application offers the expected USD amount and whether its SQLite-backed room saves that exact price for review.

The audit uses the original study's price cases, expected currency literals and source identities. For each case, an oracle selects the intended source and a displayed choice containing the entire expected literal with the expected integer-cent value. It submits that choice through the ordinary room API, including an explicit assignment to an individual ticket when the product asks for one. A missing option and a rejected submission each remain in the denominator. Both versions use a fresh workshop per case. The application must retain the original words, store the correct price in a pending draft, and keep the accepted $25 price. The room has no model binding.

The report breaks out the 111 requests that interpreter 21 missed and the 47 where the native model already had the correct price in a single edit without a citation. This retrospective audit uses disclosed cases. Its oracle knows the intended price, source and beneficiary. It cannot establish that people would find or select the right option, or that the automatic interpreter became more accurate.

| Oracle-selected source and price | v1.1.4 | Corrected chooser |
| --- | ---: | ---: |
| All valid price requests | 99/124 | 124/124 |
| Prices missed by automatic interpreter 21 | 88/111 | 111/111 |
| Misses with the correct model amount and no citation | 36/47 | 47/47 |

Every offered exact choice in both versions was stored correctly. For example, v1.1.4 offered “36 dollars” from “36 dollars and 14 cents” and saved a pending $36.00 when selected. The corrected chooser offers and stores the complete $36.14. The accepted price stays $25 until a separate approval. [Desktop and mobile captures](../../docs/visual-qa/price-confirmation) · [All outcomes](results.json) · [SQLite regressions](../../tests/server-human-money.test.ts)

From a full Git clone of this research branch, with Node 24, Git and tar, run the audit without credentials or model calls.

```sh
node eval/price-choice-recovery/replay.mjs --verify
```
