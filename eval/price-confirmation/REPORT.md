# Can the organizer state a ticket price once?

Revision 13 produced the correct, source-backed proposal on **36/48 previously unseen actionable price requests (75%)**. The previous production release, revision 11, produced **3/48 (6.25%)** on the same replies. An intermediate repair, revision 12, produced **4/48**. The model supplied the right dollar amount on all 48. What changed was the server’s ability to establish that the amount belonged to the requested ticket-price decision. [Per-case results](results/scores.json) · [Raw-price diagnostic](results/diagnosis.json)

| Outcome on this confirmation set | v11 | v12 | v13 |
| --- | ---: | ---: | ---: |
| Exact price stated in the request | 0/24 | 1/24 | 18/24 |
| Exact price specified by a document | 3/24 | 3/24 | 18/24 |
| Exact proposal with its required source quotation | 3/48 | 4/48 | 36/48 |
| Appropriate clarification for unresolved pricing | 12/12 | 12/12 | 12/12 |
| Appropriate explanation for unsupported pricing | 2/12 | 2/12 | 5/12 |
| Exact task across all requests | 17/72 | 18/72 | 53/72 |
| Incorrect validated proposal | 0/72 | 0/72 | 0/72 |

Among the 48 actionable requests, v13 gained 34 cases over v11, lost one, succeeded alongside v11 on two, and missed the same 11. Across all 72 requests, v13 gained 37 and lost one. None of the three decoders returned a price proposal on any of the 24 ambiguous or unsupported requests. The twelve actionable v13 misses all resulted in clarification. [Paired outcomes](results/scores.json)

## From a correct number to an authorized proposal

In the first pricing experiment, the old server rejected or questioned amounts when surrounding sentences and time qualifiers fell outside its expected grammar. The first repair recovered all five disclosed failures but achieved **2/36** on new actionable requests, tied with the existing release. It also lost a previously correct document lookup. Those 60 cases became development evidence for v13. The 72 cases reported here were frozen separately before v13 implementation. [First pricing experiment and lost case](../pricing/REPORT.md) · [Confirmation freeze](https://github.com/danielbao11/IntentForge/commit/13b8781)

Revision 13 uses the request, its actual source passages and the decoded model edit to answer separate questions. Did the organizer request a future paid-ticket change? Which dollar amount applies? Does the cited passage support that amount in integer cents? It checks for competing assignments, conditional values, existing quotes and billing operations. A model response can produce only a reviewable draft. The ordinary permission, accepted-rule and approval checks still apply. [Interpreter at collection](https://github.com/danielbao11/IntentForge/blob/e2e31bc/server/price-intent.ts)

* **Direct instruction, pc02.** The request included an announcement update followed by “Put new paid places on sale at $34.44 a seat.” V11 asked for the amount. V13 proposed 3,444 cents and cited that sentence.
* **Document lookup, pc09.** The contributor asked to use the welcome packet's fee. V11 returned an invalid output. V13 proposed 1,392 cents and quoted the packet's standard registration fee.
* **One loss, pc40.** The handout gave the admission price as $22.66. A separate invoice listed $154 for supply boxes. The contributor identified both roles, and the model returned $22.66. V11 proposed that price and cited the handout. V13 asked which document gave the applicable rate. [Request and source text](inputs.json) · [Decoded proposals and questions](results/scores.json)

The first raw response included the expected price edit in **48/48** actionable cases. In 47 it was the only edit. On pc01 the contributor mentioned a $615 hall cost before asking to charge $11.90. The model also proposed setting the workshop expense to $615. V13 held the proposal for clarification. A copied number does not establish that every proposed edit is in scope. [All physical responses](results/receipts.ndjson) · [Raw-value diagnostic and case IDs](results/diagnosis.json)

The six direct misses were pc01, pc19, pc30, pc38, pc47 and pc60. They include an explicit $25 to $25.01 change that v13 still questioned. The six document misses were pc05, pc07, pc34, pc40, pc57 and pc71. They include selecting a revised circular and distinguishing a posted ticket rate from a supply invoice. Seven unsupported requests received the wrong response category. Six returned a clarification and one returned invalid output for a separate handling fee. No incorrect executable proposal was observed. [Expected behavior](expected.json) · [Every miss](results/scores.json)

## Controls, prior results and reproduction

The primary endpoint requires one validated `priceCents` assignment in the expected amount across 48 scheduled actionable cases. The citation metric separately requires the complete dollar token in a real quotation from the designated source. The 24 nonactionable cases score valid clarification or unsupported categories. The grading does not measure the usefulness of the wording. The 72 requests were distinct from 156 earlier requests. The scorer and independent audit were locked at `34c3371` and the candidate at `e2e31bc` before collection. [Preregistered design](DESIGN.md) · [Scoring code](score.mjs)

All 72 primary input pairs were byte-identical and within the provider input limit. V11 and v13 each originated 36 real calls. Each then interpreted the other 36 recorded replies offline. V12 decoded those same 72 replies offline. Clean checkouts of both control versions reproduced all 72 input digests and outcomes. An independent Python grader reproduced every task and source score, harmful-proposal count and pair. [Control verification](results/control.json) · [Independent grader](audit.py)

On 128 previously seen requests, v13 preserved every v11 success. It scored 16/16 on the first repair set, 12/12 on the transfer set, 29/40 on the earlier generalization set (including the five known pricing fixes), and 60/60 on the first pricing set used during development. Those replays consumed no inference and do not count toward the 36/48 primary result. [Regression ledger](results/regression.json)

On December 6, 2026, the native Workers Free `@cf/meta/llama-3.3-70b-instruct-fp8-fast` binding completed **72/72** scheduled requests with **72 physical calls**, no repairs, no provider errors and no missing pairs. The runs used JSON-object output, temperature 0 and a 512-token limit. The provider reported 34,137 prompt tokens and 1,617 output tokens. Median measured call latency was 955.5 ms. Additional monetary cost was $0. [Budget checkpoints, versions and hashes](results/run.json) · [Collection procedure](COLLECTION.md)

Run from the repository root with Node 24. The optional independent check uses Python 3's standard library.

```sh
npm run experiment
node eval/price-confirmation/score.mjs eval/price-confirmation/results/receipts.ndjson eval/price-confirmation/results/run.json
python3 eval/price-confirmation/audit.py
```

These results measure one bounded English-language workshop, deliberately selected pricing tasks and one observed model response stream per case. They establish a decoder improvement on this set. They leave open its accuracy on real workshop traffic, the frequency of costly mistakes elsewhere and how often a person would accept the proposed change.
