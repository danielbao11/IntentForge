# A larger held-out test of pricing instructions

The previous confirmation recovered 36 of 48 actionable prices. Its remaining twelve clarifications and all prior outcomes are now disclosed development evidence. This study freezes a separate collection of 108 synthetic English requests before the next interpreter is implemented. One evaluator wrote the requests, source documents and expected outcomes independently of the developer. Both knew the twelve failure descriptions and the intended pricing contract. No workshop users took part.

## Cases and assignment

The organizer starts with an accepted $25 price. There are 36 explicit requests to set a new absolute paid-ticket price, 36 instructions to take the new price from a document, 18 unresolved requests and 18 unsupported operations. A direct request may contain a past rate or an unrelated expense. A source lookup can require choosing the right document, or the right row within it. Distractors can also be legitimate competing rates with insufficient information. Other requests distinguish considering a price from adopting it or distinguish pricing from charging a card or changing past receipts. These proportions deliberately stress the decision boundary. They do not estimate the mix of actual traffic.

The inputs include only requests and source passages. Expected operations, amounts, source IDs and scoring categories remain separate. The author checked all 108 requests for uniqueness and for normalized exact matches against 228 distinct requests from the earlier interpretation, fresh, transfer, generalization, pricing and confirmation sets. The format shares vocabulary and task types with the earlier studies. An offline check of the released v13 adapter confirmed all 108 first inputs fit its 2,700-byte limit and each of the 72 intended amounts survived serialization. No inference was used for that check.

The published order is fixed. The author used Python's seeded shuffle (202612063) within each family. Each successive six-case block has two direct, two document, one unresolved and one unsupported request. For every second block, the family order rotates by one position, which allocates half of every family to each originating decoder. IDs px001–px108 identify the final fixed order.

| Frozen file | SHA-256 |
| --- | --- |
| [Inputs](inputs.json) | b7046094a243589ccb1feba89edf3c10817931958d5020d5f127ef46f167405d |
| [Expected outcomes](expected.json) | bf32cf780362ba7b41350aec2eae254f9f831848ef4caab5392c46ceacb328dc |

## Comparison and scoring

The control is released revision 13. The candidate is revision 14. Lock the interpreter and scoring program before inference and check all first-input bytes for equality and valid size across both revisions. A mismatch stops this matched-response study before dispatch. Alternate the originating decoder in the frozen order, beginning with revision 13. Collect a single provider response stream per case and run both decoders on the exact same response bytes. Count an unseen or differently prompted repair as unassessed.

The primary success count is the number of the 72 scheduled actionable cases that yield exactly one validated set of priceCents to the expected integer. Report separately how many also have an exact quotation supporting the full monetary token from the expected immutable source. Publish each family, all paired gains and losses, unassessed cases and every wrong validated proposal. On the remaining 36 cases grade valid clarification and unsupported outcomes by category, each over its own denominator of 18. The score does not assess the quality of the clarification text. Report a combined task score over all 108, alongside the counts for the pricing decision itself.

Use the verified Workers Free native Llama 3.3 70B FP8 Fast binding, JSON-object output, temperature zero and 512 maximum output tokens. Check the account and remaining allowance before each bounded segment of at most nine slots. Each real attempt requires its own reservation, including repairs. Reserve at most 116 physical attempts for this study, covering 108 first attempts and up to eight additional attempts. Stop on the free safety limit, unresolved dispatch or budget exhaustion, irrespective of score. Preserve all planned denominators and disclose incomplete coverage. Retain raw responses, model settings, measured latency, available token counts, input hashes, inference errors and effective limits. Public workshop quotas and previously published observations remain independent of this experiment.

This evaluates synthetic tasks at one initial room state, in one language, using one real response stream per request. A matched comparison can isolate the decoder change for those replies. It cannot estimate variation across repeated model calls, real team behavior or the incidence of rare wrong prices in production.
