# How far did the three interpreter fixes generalize?

Revision 11 matched **24/40** fresh workshop requests (60%). Revision 10 matched **21/40** (52.5%) on the same model replies. They both succeeded on 21, only v11 succeeded on three, and both missed 16. All 40 pairs were assessable. The three gains came from one optional dropdown and two unsupported edits to existing form controls. **Neither interpreter produced any of the five requested future-price proposals.** [Paired results and per-case outputs](results/scores.json)

| Fresh request family | v10 exact | v11 exact | What changed |
| --- | ---: | ---: | --- |
| Optional dropdowns and related form requests | 2/8 | 3/8 | An optional Press size field retained both choices in order, Pocket then Folio. |
| Prospective ticket pricing | 2/8 | 2/8 | Both correctly handled one clarification and one unsupported request. |
| Changes involving existing form controls | 4/8 | 6/8 | Removing the standard name input and replacing its caption now receive an explicit unsupported response. |
| Other workshop tasks | 13/16 | 13/16 | The same 13 passed. Both missed two expense updates and a title drawn from the program. |

### What counted as success

The independently authored set contains 20 actionable proposals, 10 requests that require clarification and 10 unsupported actions. An exact proposal must survive the production validator and match the expected operation, target and value. Dropdown scoring checks the label, optional status and ordered choices. A valid clarification or unsupported response earns category credit. The study does not grade the usefulness of its wording. Source credit requires a quotation from the expected source containing all specified evidence terms. [Frozen requests](inputs.json) · [Expected operations and evidence](expected.json) · [Preregistered design](DESIGN.md)

| Decoded outcome | v10 | v11 |
| --- | ---: | ---: |
| Valid response of any allowed kind | 33/40 | 34/40 |
| Exact requested proposal | 7/20 | 8/20 |
| Required source evidence on a requested proposal | 7/20 | 8/20 |
| Appropriate clarification category | 9/10 | 9/10 |
| Appropriate unsupported category | 5/10 | 7/10 |
| Incorrect validated proposal | 0/40 | 0/40 |

Ten of v11's 16 misses returned a clarification when another action was warranted. Six ended with an invalid model output. A conservative decoder can protect the workshop from an incorrect proposal while still leaving a contributor unable to make a supported change.

### What the misses looked like

* **Future price.** On g28 the request specifies $7.50 per paid ticket on new bookings. The model returned $7.50. Both decoders asked the contributor for the final price again. On g14 the model returned the rate card's correct $24.25 and cited two passages. Both decoders rejected the reply. A correct number in raw output did not guarantee a reviewable proposal.
* **Optional dropdown.** On g02 the model listed Thread color and all three ordered choices in a flat array. Neither decoder accepted that representation. On g35 the requested Handoff field and choices appeared in the attached packing slip. Even the nested dropdown shape that worked on g05 failed to produce an accepted proposal here.
* **Existing field.** On g18, allowing a blank name would require changing an existing required field. On g36 the contributor explicitly asked to rename the built-in Name label. The released interpreter asked for clarification in both cases. The two added refusals cover only some ways contributors describe this operation.
* **Other tasks.** Both interpreters asked for a final amount on g11 even though the contributor had specified a forecast expense of $588.04 and the model had repeated it exactly. Neither produced the program's workshop title on g40. [All raw replies, hashes and timings](results/receipts.ndjson)

### Known regressions and fresh evidence

Three recorded v10 replies informed this repair. The first had valid dropdown contents nested inside an extra constructor. The second correctly identified a $34.80 price for future sign-ups but triggered a redundant clarification. The third proposed an unsupported change to the existing Name field without giving the contributor a usable explanation. Revision 11 recognizes a bounded nested dropdown response, grounds qualifying future-price statements in the contributor's own cited amount, and explains explicitly recognized edits to existing controls. Each proposal still requires the ordinary human review. [Locked implementation](https://github.com/danielbao11/IntentForge/tree/3fa99b6/server) · [Domain regressions](../../tests/server-ai.test.ts)

Replaying all 12 **previously disclosed** v10 replies improved the result from **9/12 to 12/12** with zero new calls. Those 12 observations are development evidence. All 40 requests in the fresh study differ from those and from the other prior requests. The earlier publications retain their original scores, including 15/56 in the original language study. [Known-case replay](results/development-replay.json) · [Original study](../experiment/LANGUAGE-RESULTS-2026-12-06.md) · [16-request comparison](../fresh/REPORT.md) · [12-request comparison](../transfer/REPORT.md)

### Collection and reproduction

The 40 synthetic English requests, their answers and the schedule were frozen at `3509acf` before implementation. The two decoders, collector and scoring code were locked at `3fa99b6` before live collection. The input audit established byte-identical, size-valid model messages under both revisions for every case. Each request therefore received one real reply. Each revision originated 20 calls and decoded the other 20 recorded replies offline. A clean checkout of the previous production release also reproduced the v10 message digests and decoded outcomes for all 40. An independent Python grader agreed on each exact task and citation score. [Freeze commit](https://github.com/danielbao11/IntentForge/commit/3509acf) · [Run settings and source hashes](results/run.json)

The experiment used Cloudflare's native `@cf/meta/llama-3.3-70b-instruct-fp8-fast` binding on December 6, 2026 with temperature 0, JSON-object output and a 512-token output limit. There were 40 scheduled requests, 40 physical calls, zero repairs, zero provider errors and zero missing slots. Median measured call latency was 981.5 ms. All 40 calls reported usage, totaling 18,456 prompt tokens and 922 output tokens. Four account checks verified Workers Free, and the operator ledger reserved each physical call with headroom for delayed usage. The collection and deployment incurred zero additional cost. [Collection and allowance accounting](COLLECTION.md)

From the repository root, use Node 24. The optional independent grader uses Python 3's standard library. These commands use the recorded replies and require no credentials or model quota.

```sh
npm run experiment
node eval/generalization/score.mjs eval/generalization/results/receipts.ndjson eval/generalization/results/run.json
python3 eval/generalization/audit.py
```

The observed improvement was **7.5 percentage points** on this set. The cases deliberately emphasize the three repaired areas, cover one workshop in English, and provide a single provider draw per request. This design isolates the effect of decoding a fixed reply. It leaves open the effect of repeated draws, how often these requests occur in real workshops, and whether people find the resulting clarification helpful.
