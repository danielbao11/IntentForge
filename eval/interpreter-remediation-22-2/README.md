# A decision needs the right source, destination and effective scope

This is a **post-study correction** using the disclosed 720-request study and its saved native responses. The original blinded comparison withheld interpreter 22.1. On those same 432 valid requests, revision 22.2 produced 65 exactly sourced drafts, up from 54 in 22.1 and 58 in the shipped 18.1 interpreter. The 34 wrong drafts made by 22.1 fell to zero. There were still **367 valid requests without an exact draft**. The correction's performance on these examples is a diagnostic result; deployment requires independent evidence. [Original decision and native responses](../interpreter-transfer-720/RESULTS.md) · [All three typed results per request](casewise-720.ndjson)

| Disclosed workload | Shipped 18.1 | Withheld 22.1 | Corrected 22.2 |
| --- | ---: | ---: | ---: |
| Exactly sourced valid edits / 432 | 58 | 54 | 65 |
| Exact results of any kind / 720 | 160 | 170 | 207 |
| Wrong proposals / 720 | 48 | 34 | 0 |

**A later signed capacity can supersede an earlier interval.** The service had treated an earlier layout range or staffing contingency as still pending, even when the same controlling document issued a single workshop limit. The correction requires a scalar capacity, a settled decision in the applicable record and an instruction to use it. The four previously correct capacities that 22.1 lost were recovered. Earlier counts, an unresolved prerequisite, a different audience or a withdrawal cannot establish that proof. [Cases 113, 374, 492 and 561, with both original arms](../interpreter-transfer-720/case-evidence.json) · [Room and evidence regressions](../../tests/server-delegated-decision.test.ts)

**A quoted fact can belong to the wrong decision.** The two versions of the Chestnut ruling mention the same revised $580.79 budget. One cancels that forecast. The other signs it as the complete expense. The old interpreter drafted the canceled figure in one case and cited only “Update the figure” in the other. The correction asks for a decision on the canceled forecast and cites the complete signed amount on its valid counterpart. It also preserves explicit stored keys for optional dropdowns and checks which named source the contributor actually selected. [Updated outputs and citations](casewise-720.ndjson)

**The requested destination matters.** A request to refund a paid attendee, reissue a receipt, publish a partner's listing or create independently bookable hourly slots cannot be implemented by setting one workshop amount or title. The interpreter now checks the action and destination in both the request and its controlling record. In the 183 protected cases it produced zero proposals, down from 20. In separate SQLite tests it retained the old quotes, permissions, idempotent retries and organizer approval. [Destination tests](../../tests/server-review-external-destination.test.ts) · [SQLite receipts](controlled/sqlite.json)

**An amount can still need a question.** If a single native price nomination fails validation, a complete matching literal from the original source can identify what the contributor needs to clarify. Nine archived 720-case responses now produce a question naming that amount and its source. This path emits no operation. A separate human can choose a quote for a pending draft and an organizer must approve the terms before they take effect. [Clarification-only tests](../../tests/server-cited-price-question.test.ts)

## Reproduce from a full research checkout

Use Node 24, Python 3, Git and tar. Run from the research checkout whose default interpreter is 22.2. The first command reconstructs the two original arms on the 600- and 720-case archives. Every reused native reply must match the original case, attempt index, model settings and serialized input; it then checks the corrected outcomes against the original oracle. It also runs the seven preceding cohorts and two historical pricing archives. The second command uses fixed provider responses and real SQLite room requests. All commands run locally without inference credentials.

```sh
python3 -B eval/interpreter-remediation-22-2/verify.py
python3 -B eval/interpreter-remediation-22-2/controlled/check.py
node --test tests/server-delegated-decision.test.ts tests/server-cited-price-question.test.ts tests/server-review-external-destination.test.ts
```

Across 3,480 disclosed inputs on nine cohorts, no previously exact outcome was lost and no wrong draft was introduced against either 18.1 or 22.1. The remaining 732 pricing archive comparisons covered 660 and 72 cases, each with zero lost exact or newly wrong outcomes against 22.1. Several corpora use families of related synthetic requests; these totals are regression counts. Earlier blind results remain unchanged. [Per-cohort denominators, case IDs and pricing-archive grades](summary.json) · [Runtime and receipt hashes](historical.json)

From a full clone, `python3 -B eval/interpreter-remediation-22-2/verify-frozen.py` replays both the historical and room-control evidence against the public runtime that entered the independent replication. Its source tree includes the separately tested contributor price chooser. [Public runtime](https://github.com/danielbao11/IntentForge/tree/59a9437b46e31e74d77953c45724a524f577f057) · [Independent replication design](../interpreter-transfer-840/DESIGN.md)
