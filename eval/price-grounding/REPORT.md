# Fresh price grounding under changed wording and evidence

**Revision 15 returned the exact requested outcome on 78/120 fresh synthetic workshop requests, compared with 55/120 for v14.** It produced a correctly cited price on 47/80 actionable requests, up from 27/80. Both decoders produced zero incorrect proposals. V15 still missed 42 requests, including 33 that supplied enough information to set a price. [Independent audit](results/audit.json) · [Every scored result](results/scores.json)

| Frozen request family | Scheduled | Exact v14 | Exact v15 |
|---|---:|---:|---:|
| One ticket price in the contributor's request | 40 | 16 | 25 |
| One ticket price in a designated document | 40 | 11 | 22 |
| An unresolved price requiring clarification | 20 | 18 | 18 |
| An unsupported operation | 20 | 10 | 13 |
| **All** | **120** | **55** | **78** |

## Comparison and evidence

The pre-collection checkpoint records zero calls before the free plan was verified. The case author froze the inputs and independent expected outcomes at `2a86024`, before the candidate implementation at `12f70a93f8b8e749a096b9c1595281a0839f5916`. Each case had one real Cloudflare Workers AI response. The first-call inputs matched byte for byte. The physical origin alternated between decoders, 60 requests each. Both decoders processed each identical recorded response. A clean checkout of historical v14 (`545fc5d`) reproduced the control's 120 inputs and 120 outputs. Independently sampling the model twice would answer a different question. [Pre-collection status](results/pre-collection-status.json) · [Frozen design](DESIGN.md) · [Model receipts](results/receipts.ndjson) · [Clean checkout verification](results/control.json)

Both versions succeeded on 55 requests. V15 alone succeeded on another 23. Both missed 42, with no lost successes and no missing pairs. On the 60 replies originating under v14, the two decoders scored 29 and 41. On the 60 originating under v15, they scored 26 and 37. A positive requires the exact integer-cent operation. The separate evidence check requires the whole monetary token in a literal quotation from the designated immutable source. All 47 exact v15 proposals met that check. V15 returned schema-valid outputs on 118/120. [Paired outcomes, citations and families](results/scores.json)

## Why the interpreter still misses

The model copied the correct price literal into its first proposed price edit on **78/80** actionable cases. In 77 it was the sole edit. V14 withheld 51 of those 78 prices and v15 withheld 31. Copying the amount leaves other questions open, including which passage supports it and whether another operation was requested. This diagnostic does not grade source correctness. [First-response diagnosis](results/diagnosis.json)

- **Selecting an authorized document improved.** In `pg023`, the final desk order priced entry at $19.08, while an obsolete proof said $20.88. The contributor explicitly selected the final order. V14 requested clarification. V15 proposed 1,908 cents with the quotation from `desk-final`. [Inputs](inputs.json) · [Outputs](results/scores.json)
- **An explicit direct price can still trigger a question.** In `pg010`, the request says “Fill the paid-seat amount on the registration page with $9.58.” The provider supplied the exact price from the request passage. V15 returned a clarification. On all 33 missed actionable requests, v15 produced 31 clarifications and two unsupported responses. [Raw replies](results/receipts.ndjson) · [Decoded answers](results/scores.json)
- **Two source reads picked the current price.** In `pg042` and `pg105`, the provider chose $25 although the requested source gave $24.18 and $11.67 respectively. V15 withheld both amounts. These failures differ from `pg010`, where the correct amount reached the decoder. [Expected operations and source references](expected.json) · [Recorded replies](results/receipts.ndjson)
- **Declining an edit can still be the wrong outcome.** The two unresolved cases `pg091` and `pg099` were marked unsupported. Five unsupported cases were sent back for clarification, including `pg004` asking to settle an admission charge in sterling. Two more returned no valid application output, `pg052` (separate insurance add-on) and `pg088` (group bonus). All nine failed the expected-kind check. [Full failures and failure codes](results/scores.json)

## Resources and scope

The collector made 120 attempts in six 20-request checkpoints on December 7, 2026 UTC. Every dispatch had its own durable reservation. There were zero repair attempts, provider errors or unresolved reservations. Median measured model-call latency was 1,024.5 ms. The provider reported 57,632 prompt tokens and 2,571 output tokens across all 120 attempts. At the configured rates, the sum of per-attempt upward-rounded usage estimates was 2,125 neurons. The highest worst-case account projection at a checkpoint was 5,768 against a local ceiling of 9,700. These are accounting estimates. All checks recorded Workers Free. [Observed call statistics](results/scores.json) · [Budget audit](results/budget-audit.json) · [Run configuration](results/run.json)

The corpus deliberately samples workshop pricing boundaries. Every case starts with the same accepted $25 rate. It contains no user sessions, no repeated independent draws per request and no tests of a second model or language. Ambiguous cases all originated under v14 and unsupported cases under v15 due to the alternating schedule. Both decoders still saw all 120 responses. The 23 gains demonstrate improvement on this frozen corpus. They do not establish a general user accuracy rate or a guarantee of safe future proposals. The independently frozen 48-case reserve remains unrun. [Reserve design](../price-grounding-reserve/DESIGN.md)

## Related tests

Replaying 308 previously disclosed cases gave 237/308 exact results under v14 and 308/308 under v15, with zero losses of previously correct answers or citations. In the archived `pc40` handout case both versions proposed 2,266 cents from the handout and excluded the $154 supplies invoice. The independent fresh result above quantifies how often that performance transferred to new requests. Separately, v15 passed 156/156 controlled synthetic price and citation transformations, compared with 154/156 for v14. These distinct tests have their own denominators. [Historical replay](results/regression.json) · [Metamorphic report](../price-grounding-metamorphic/REPORT.md) · [Original expansion report](../price-expansion/REPORT.md)

## Reproduction

From the repository root with Node 24 and dependencies installed, run the following. These commands use saved responses and require no credentials or inference.

```sh
npm run experiment
python3 -B eval/price-grounding/audit.py
python3 -B eval/price-grounding/evidence.py
```

To also check all frozen source hashes, add `--source-ref 12f70a93f8b8e749a096b9c1595281a0839f5916` to the last command in a clone containing that commit. With a separate clean checkout of `545fc5d00589b2274df43fc611458ff472d80e8d`, independently verify the historical control with the command below. [Operator procedure](COLLECTION.md) · [Manifest and oracle](expected.json) · [Machine-readable status](results/collection-status.json)

```sh
node eval/price-grounding/control.mjs "$clean_v14_checkout" eval/price-grounding/results/receipts.ndjson
```
