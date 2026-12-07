# Can a price expressed in cents retain its source?

**On 64 previously unseen synthetic workshop requests, revision 17.2 passed the frozen scoring rule on 16, up from 12 for 17.1.** It produced three price proposals. All three had the correct amount and supporting document. Of the 40 requests that called for a price change, it missed the other 37, including all 20 with a price stated directly in the request. The case author withheld the inputs and gold answers from the interpreter developer and froze them before the candidate source lock and model observations. [Design](DESIGN.md) · [Inputs](inputs.json) · [Expected decisions, amounts and citations](expected.json)

## What changed

The workshop interpreter asks for a proposed price and the passage that supports it. The earlier Qwen study found that the model often supplied integer cents under the internal field name. Revision 17.2 can interpret that representation when the cited passage and permissible operation support it. The question was whether this change yielded more usable proposals on fresh requests without accepting a wrong amount or source. [Earlier 120-case study](../price-transfer-17/REPORT.md) · [Production interpreter](../../server/ai.ts)

| Request | Cases | Exact 17.1 | Exact 17.2 |
|---|---:|---:|---:|
| Explicit individual price in the request | 20 | 0 | 0 |
| Price from a designated document | 20 | 0 | 3 |
| Unresolved price requiring clarification | 12 | 10 | 11 |
| Unsupported pricing operation | 12 | 2 | 2 |
| **Total** | **64** | **12** | **16** |

All 64 pairs were assessable. Twelve succeeded in both arms, four succeeded only in 17.2, and 48 failed in both. Revision 17.1 returned 35 invalid application outputs and 17.2 returned 27. An invalid model output counted as a miss even when the interpreter safely declined to propose a change. No proposal was executed. [Case-by-case outputs and pairings](results/local-scores.json) · [Independent Python grades](results/local-audit.json)

### What earns a match

The other 13 matches were 11 clarification responses and two refusals. For these cases, the scorer checks that the response is structurally valid and has the expected category. It gives the same credit to a useful question and an unhelpful one. [Scoring rule](../matched-pricing/score.mjs) · [Independent grade](results/local-audit.json)

In `u64-041`, “Does the $63.53 figure cover admission only, snacks only, or both?” identifies the unresolved decision. In `u64-016`, the contributor asks about a possible venue deposit and gets “What is the current ticket price in cents?” The input already specifies the current $25 price. Both questions passed. In `u64-049`, the refusal repeats the request to credit previously charged cards without explaining that the workshop cannot issue credits. Whether a contributor can resolve their request after reading a reply remains unmeasured. [Requests](inputs.json) · [Starting workshop](../fresh/protocol.mjs) · [Full replies](results/local-scores.json)

## What the individual replies show

- **Three sourced prices became usable.** For `u64-002`, the model returned `["priceCents",9616,"P4"]`. The cited eligibility booklet specified “Visiting the workshop $96.16 per person.” Revision 17.2 proposed exactly 9,616 cents with that source. It also cited $93.32 from the lobby directory proof in `u64-013` and $65.40 from the class invitation in `u64-036`. [Actual replies](results/local-receipts.ndjson) · [Decoded operations](results/local-scores.json)
- **One clarification became correct.** For `u64-007`, the model referred to the existing $25 setting. Revision 17.2 asked which passage established the new price. A plausible value from the baseline did not authorize a change. [Case and oracle](expected.json) · [Decoded decisions](results/local-scores.json)
- **The direct-request boundary remains weak.** For `u64-001`, Qwen returned `["priceCents",6724]` for a request explicitly setting a $67.24 ticket. It omitted the passage, and the interpreter asked for clarification. Across all 20 direct cases, 18 first edits included the correct integer cents. Fifteen of those 18 had no third element and the remaining three still failed the full contract. Of the 20 final outputs, 11 were invalid, seven were clarifications and two were unsupported. On the 20 document cases, 12 first edits included the correct integer and nine of those had a third element. Only three passed all checks. [Counts by family](results/local-diagnosis.json)
- **Unsupported operations also need work.** Revision 17.2 correctly refused two out of 12. Seven yielded invalid application outputs and three asked a question. For `u64-009`, the model mixed an expense edit with a request to implement refunds. The application declined to accept that output. [Raw receipts](results/local-receipts.ndjson) · [Family counts](results/local-diagnosis.json)

## Evidence and reproduction

An independent case author knew the prior failure category and wrote new language, competing source passages and an oracle. Seed 2026120791 sets the interleaving, document order, two distinct amounts per case and version numbers. The repair was already under discussion when the cases and oracle were frozen on December 7 at 07:20:05 UTC in commit `f7809c4`. Their inputs, answers and design were moved unchanged at `16b3ab8`. The baseline is `4983104`. The candidate source was locked at 07:23:45 UTC in `ac6213e`, before any of the 64 model responses were collected. A clean checkout of the released baseline reproduced the 64 first-step decisions, input digests and 64 decoded outputs. [Seeded generator](freeze.py) · [Historical control](results/local-control.json) · [File digests](hashes.json)

Both arms requested identical model inputs on all 64 cases. Each originated 32 real replies. The other arm consumed the same recorded reply only after checking the exact input hash. Neither arm decided a case before calling the model. Exactly 64 physical calls completed, with zero repairs, provider errors or unresolved reservations. The model was local Qwen2.5-7B-Instruct Q4_K_M in llama.cpp b13043, JSON-object output, temperature zero, seed 2026120703 and 512 maximum completion tokens. Median call latency was 1,129.5 ms. Usage was available on all calls, totaling 30,785 prompt tokens and 1,329 completion tokens. The collector used local hardware and made zero remote calls. [Runtime and allowance](results/local-run.json) · [Collector](collect.mjs)

With Node 24, Python 3 and repository dependencies installed, the following commands verify the frozen inputs and score the archived observations without a model or credentials.

```sh
python3 -B eval/price-transport-17-2/freeze.py --verify
node eval/price-transport-17-2/reproduce.mjs
python3 -B eval/price-transport-17-2/audit.py
python3 -B eval/price-transport-17-2/diagnose.py
npm run experiment
```

These 64 cases provide one observation per model input, on one local quantization, in one domain and language. The experiment was designed to stress known boundaries. Its scores do not estimate production prevalence, reliability across providers, or user success. The study did not test the hosted Workers AI model. The earlier 120-case work records the Cloudflare allocation failure and the separate replay of known Qwen replies. [Earlier research and provider status](../price-transfer-17/REPORT.md)
