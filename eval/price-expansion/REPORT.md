# Does the ticket-price repair transfer to new requests?

Revision 14 produced an exact, source-backed price on **25/72 actionable requests (34.7%)**, up from **17/72 (23.6%)** for revision 13 on the same replies. All 17 prior successes held. The model supplied the correct price as its only edit in all 72 cases. The validation step still withheld 47 supported proposals. [Case-by-case scores](results/scores.json) · [Raw-reply diagnosis](results/diagnosis.json)

| Outcome on 108 new synthetic requests | Revision 13 | Revision 14 |
| --- | ---: | ---: |
| Correct price supplied by the contributor | 13/36 | 15/36 |
| Correct price from the selected document | 4/36 | 10/36 |
| Correct price with the required source quotation | 17/72 | 25/72 |
| Appropriate clarification | 18/18 | 18/18 |
| Appropriate explanation of an unsupported change | 9/18 | 11/18 |
| Exact task across the entire schedule | 44/108 | 54/108 |
| Incorrect validated proposal | 0/108 | 0/108 |

Six of the eight additional prices came from documents. In px009 the door list specified $45.06 and a catering receipt listed $45.60. Revision 14 cited the door list and proposed 4,506 cents. In px047 the contributor changed $25 to $25.04, and revision 14 preserved the four-cent difference. Two group-ticket requests also changed from clarification to the expected unsupported response. Neither revision proposed a price on any of the 36 unresolved or unsupported requests. [Requests and passages](inputs.json) · [Paired outcomes](results/scores.json)

**Most actionable requests still failed.** Of the 47 misses, 46 received a clarification. For px003, the model selected $32.74 from a blue admission sign. The request explicitly described the other attachment as a supplies slip, yet the server asked again which document to use. In px013 the contributor identified the $20.61 workshop price and explained that a material deposit belonged to another event. The server returned an unsupported response. Seven genuinely unsupported requests also missed their expected category, with five clarifications and two invalid outputs. [All physical observations](results/receipts.ndjson) · [Scored outputs](results/scores.json)

## The twelve reported failures and the regression check

The twelve previously disclosed misses all produced their exact, cited price on replay. In pc40 the admission handout quoted $22.66 and an invoice listed $154 for supplies. Revision 13 treated both documents as possible authorities. Revision 14 identifies the document that the contributor asked to use for admission and checks that its passage supports the price. Across 200 previously disclosed cases, all previously correct tasks and sources held. The repair also recovered pc45, an unsupported two-for-one ticket. The original studies retain their published scores. [Previous confirmation](../price-confirmation/REPORT.md) · [All 200 regression replays](results/regression.json) · [Implementation](../../server/price-intent.ts)

Thirty additional development checks supplied synthetic replies to the real interpreter. The first candidate passed 28, including the selected-handout example that revision 13 missed. Both revisions still treated a $28.66 two-person rate as a single-ticket price and accepted a background handout when the requested signed note was missing. The final candidate addressed both errors before collection. It passed 30/30, compared with 27/30 for revision 13. Several joint expense-and-price requests still produced clarification. Those checks permit withholding the entire draft and reject a partial change. [Synthetic checks](adjacent.mjs) · [First candidate](https://github.com/danielbao11/IntentForge/commit/9b79345) · [Final candidate](https://github.com/danielbao11/IntentForge/commit/a462194)

## Method, cost and reproduction

The corpus and gold outcomes were frozen at `61af36d`, the comparison protocol at `07f8b0e` and the final candidate at `a462194`. The corpus author and interpreter developer worked separately and knew the prior failure types. All 108 first prompts were byte-identical between revisions. Each decoder originated 54 real calls and processed the other 54 original replies offline. A clean checkout of v13 reproduced all 108 outcomes. An independent Python grader matched the per-case decisions, sources and aggregate scores. [Frozen design](DESIGN.md) · [Control verification](results/control.json) · [Independent audit](results/audit.json)

The native Workers Free Llama 3.3 70B FP8 Fast binding completed **108/108 requests in 108 physical calls**, with zero repairs or provider errors. The study used JSON-object output, temperature zero and a 512-token output ceiling. The provider reported 52,476 input tokens and 2,462 output tokens. Median call latency was 1,026 ms. Thirteen Free-account checks bounded the collection. Additional cost was $0. [Quota and collection procedure](COLLECTION.md) · [Settings, timestamps and budget receipts](results/run.json)

From a checkout with Node 24 and Python 3, reproduce the scores without credentials or inference.

```sh
npm run experiment
python3 eval/price-expansion/audit.py
node eval/price-expansion/adjacent.mjs
```

The earlier 36/48 and current 25/72 come from different input sets. The matched comparison on the new set measures an eight-case gain over the previous release. The requests are synthetic, in English, at one initial workshop state. One response per request does not establish performance on real workshop traffic or repeated model draws.
