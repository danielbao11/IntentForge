# Why did the interpreter ask again when the ticket price was already there?

Revision 12 recovered five previously missed prices. On a separate set of **36 new actionable pricing requests**, it produced **2 correct proposals**, exactly as many as revision 11. The repair gained one correct price and lost another. The model's raw replies contained the expected dollar amount in a price edit on **all 36**. The remaining bottleneck was converting those replies into proposals grounded in what the organizer had actually requested. [Scores for every request](results/scores.json) · [Unedited model replies](results/receipts.ndjson)

| Frozen task | Revision 11 | Revision 12 |
| --- | ---: | ---: |
| New price stated directly | 0/18 | 0/18 |
| New price specified by a document | 2/18 | 2/18 |
| Appropriate clarification for unresolved pricing | 11/12 | 11/12 |
| Appropriate explanation for an unsupported action | 1/12 | 1/12 |
| Exact task across all requests | 14/60 | 14/60 |
| Exact price with the required quotation | 2/36 | 2/36 |
| Incorrect validated proposal | 0/60 | 0/60 |

Across the 36 requests for a supported price change, revision 11 asked for clarification 23 times and rejected 11 outputs as invalid. Revision 12 asked for clarification 29 times and rejected five outputs as invalid. The two prices accepted by each revision account for the remaining cases. Across all 60 inputs the count of structurally valid responses went from 45 to 51. That increase yielded no net gain in exact tasks. [Outcomes and origins of every response](results/scores.json)

Of the 36 correct raw price edits, 35 were the only edit in the first model response. One response also interpreted historical spending as a request to update the planned expense. A raw price match alone would miss that extra edit. [Per-request diagnostic](results/diagnosis.json)

### Where the repair helped and where it regressed

* **Gain, pr41.** The organizer asked to use a bulletin's published admission price. The model supplied $15.70 and cited the bulletin. Revision 11 asked which value to use. Revision 12 produced the exact price and quoted the source.
* **Loss, pr55.** The organizer asked to use the new admission rate from the organizer's memo for tickets sold from today. The model supplied $16.80 and cited the relevant passage. Revision 11 generated the correct cited change. Revision 12's rate lookup asked the organizer to identify the rate and source again.
* **Shared failure, pr54.** The request said a paid seat should cost $18.95 starting with the next sale. The model returned a price edit for $18.95. Both revisions asked for clarification. Candidate changes were still being gated by recognition of particular sentence patterns and source relationships.
* **Context, pr05.** The organizer mentioned $180 already spent on paper and instructed the group to charge $26.75 for admission. The model returned both an expense edit and a price edit. The amount alone cannot establish authorization for every change in a model reply. Both interpreters withheld the proposal. [Requests and sources](inputs.json) · [Frozen expected behavior](expected.json)

### Why the five original requests failed

Four of the previous study's five pricing misses reached the monetary validator, where the old release matched entire requests against a narrow set of accepted phrasings. The fifth failed when the decoder tried to connect an instruction to a rate card. On replay of the five original replies, revision 12 produced all five exact proposals. These examples informed the implementation. [Development replay](results/regression.json) · [Earlier generalization study](../generalization/REPORT.md)

| Disclosed case | What prevented a proposal on v11 |
| --- | --- |
| g14, $24.25 from a rate card | The model cited the lookup instruction and its attached rate. The decoder rejected that pair of passages. |
| g21, $32.08 going forward | An earlier sentence described a historical $40 price. The validator treated it as a competing assignment. |
| g28, $7.50 per paid ticket | A sentence about an invoice and the phrase “on new bookings” did not fit the assignment grammar. |
| g30, $36.75 for the next registrant | Keeping prior quotes and naming the next registrant triggered a redundant question about the final amount. |
| g34, $19.20 for future tickets | The effective-time phrase occurred inside the price declaration. The validator rejected the sentence structure. |

The development replay used 68 previously seen replies with zero physical calls. V11 and v12 respectively matched 16/16 and 16/16 on the earlier fresh inputs, 12/12 and 12/12 on the transfer inputs, and 24/40 and 29/40 on the earlier generalization inputs. Those 68 replies exposed no losses. Only the new test found the regression on the organizer's memo. The original studies retain their own recorded results. [Replay procedure](regression.mjs)

### Collection and reproduction

The case manifest, expected outcomes and criteria were frozen at `b5e9dbe`. The scorer and quota rules were fixed at `587a40e`, and v12 was committed at `6bb4af2` before inference. All 60 v11 and v12 initial messages matched byte for byte. Each version originated 30 of the real requests. The other decoder was assessed on the same provider reply. A clean checkout of the previous public release reproduced all 60 baseline inputs and decodes. The independent Python grader reproduced each exact task and source score. [Preregistered design](DESIGN.md) · [Control checkout verification](results/control.json) · [Settings, budget checkpoints and hashes](results/run.json)

The study used the existing Workers Free account and the native `@cf/meta/llama-3.3-70b-instruct-fp8-fast` binding on December 6, 2026. All 60 scheduled requests completed with 60 physical calls, zero repairs and zero provider errors. The provider reported 28,177 prompt tokens and 1,287 output tokens. Median measured call latency was 1,011.5 ms. Temperature was zero, with JSON-object output and a 512-token maximum. The additional monetary cost was $0. [Collection protocol](COLLECTION.md)

Run from the repository root with Node 24. The optional independent grader uses Python 3's standard library. Reproduction reads the saved receipts and consumes zero model quota.

```sh
node eval/pricing/score.mjs eval/pricing/results/receipts.ndjson eval/pricing/results/run.json
python3 eval/pricing/audit.py
node eval/pricing/diagnose.mjs pricing
node eval/pricing/regression.mjs
```

The cases deliberately stress one workshop pricing contract. The study measures correctness on one observed draw per request. It does not establish performance on user traffic, the usefulness of every clarification or the probability of a false proposal on other inputs.
