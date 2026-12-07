# Transferring workshop price interpretation to 120 new requests

This experiment compares the deployed 16.2 interpreter with revision 17 on 120 synthetic English workshop requests. The intended operations, amounts, source IDs, starting configuration and scoring rules were frozen before the candidate changed. The language author knew the earlier failure categories and worked separately from the interpreter developer. These are constructed decision boundaries, with no real participant records. [Frozen design](DESIGN.md) · [Complete cases](inputs.json) · [Independent oracle](expected.json)

## Controlled responses

**Revision 17 produced 55/120 exact outcomes, compared with 53/120 for 16.2. Each made two incorrect price proposals.** The fixture used only model-visible text. It selected the last monetary literal in the request or, if unavailable, the first monetary literal in the first applicable document passage. With no monetary literal it asked a fixed clarification. A fixture can pick a supplier's price simply because its document comes first. That makes this a controlled test of the decoder's treatment of uncertain model output. [Frozen fixture policy](DESIGN.md) · [Outputs, citations and fixture messages](results/controlled.json)

| Family | Scheduled | Exact 16.2 | Exact 17 |
|---|---:|---:|---:|
| Price stated in request | 40 | 20 | 21 |
| Price in a designated document | 40 | 8 | 9 |
| Unresolved instruction | 20 | 19 | 19 |
| Unsupported operation | 20 | 6 | 6 |
| **All** | **120** | **53** | **55** |

Every exact price proposal included the complete monetary token from the designated immutable source, 28/80 for 16.2 and 30/80 for 17. Both succeeded on 53 cases, only 17 succeeded on two, and both missed 65. No previously correct case was lost. The gains were `t17-012`, which selected $51.14 for a paying visitor from the sample register, and `t17-030`, which set $44.02 for the next person to sign up. For `t17-024` both proposed charging an individual $14.91 for an explicitly shared household ticket. For `t17-052` both assigned the stated whole-team total of $20.60 to one seat. Quoting the correct sentence did not resolve the unit of sale. No proposal was applied. [Independent grading and error IDs](results/controlled-audit.json)

## Native conditions

The separately preregistered local comparison uses the official Qwen2.5-7B-Instruct Q4_K_M weights through llama.cpp. It compares both production decoders against each identical, actually observed local reply. [Local design](LOCAL-DESIGN.md)

**The genuinely observed local model comparison showed no improvement.** Both decoders scored 21/120 on the same Qwen outputs. Each returned zero correctly sourced prices out of 80, the appropriate clarification on 15/20 unresolved cases, and unsupported on 6/20 unsupported cases. Both produced 50 valid application outputs, no incorrect proposals and 70 invalid application outputs. The same 21 cases passed in both arms. A clean 16.2 checkout independently reproduced all 120 historical decodes. [Local scores](results/local-scores.json) · [Raw local replies](results/local-receipts.ndjson) · [Independent audit](results/local-audit.json) · [Historical readback](results/local-control.json)

Qwen often encoded a price as the application's internal integer-cent field, while the passage protocol requires the dollar text and its supporting passage. On 62/80 actionable requests its only edit was named `priceCents`. On 51 first edits the integer happened to match the intended cents. Only 18 of those 51 first edits supplied a third element for a passage, and 46/80 first edits omitted that element entirely. Its presence alone does not prove that a citation is correct. None of the actionable replies included the exact expected dollar literal as a `price` edit. For example, `t17-001` returned `["priceCents",5773,"P3"]`. Validating the JSON syntax and verifying the requested operation are separate checks. [Diagnostic for all actionable cases](results/local-diagnosis.json)

A single local llama.cpp b13043 process hosted the official Qwen2.5-7B-Instruct Q4_K_M shards at model revision `bb5d59e06d9551d752d08b292a50eb208b07ab1f`. It returned all 120 replies, 60 physically originated under each version. There were no structural repairs, service errors or unresolved debits. The median measured call took 1,113.5 ms. Usage was reported for 120/120 calls and totaled 57,676 prompt tokens and 2,487 output tokens. No external inference or billing was involved. Qwen and the Workers AI model are different model conditions. [Runtime digests, settings, schedule and budget](results/local-run.json)

The Cloudflare condition has **0/120 attempted**. On the same UTC day, account analytics attributed three prior failed production requests to Workers AI code 4006 and zero neurons for those errors. The collector made no fresh request against the constrained account. The account's measured daily total and the conservative accounting estimate serve different purposes. The latter carries 3,774 neurons across the 172 known preceding attempts. The Cloudflare study has no accuracy or latency measurement. [Provider diagnosis](../../docs/evidence/2026-12-07-workers-ai-allocation.json) · [Cloudflare study status](results/workers-status.json)

## Shared admissions after the study

Revision 17.1 was developed after the controlled cases were opened. Replaying them with this revision improved the controlled result from 55 to 57/120 and corrected both wrong shared-ticket proposals. Replaying the same Qwen observations moved the result from 21 to 23/120, with no correct actionable prices. Both replays gained only `t17-024` and `t17-052`, with no losses. On three known shared-admission cases, including those two, 17.1 decided scope before a model response was needed. These known-case checks used zero new provider calls. [Controlled changes](results/post-study-17.1-controlled.json) · [Local-response changes](results/post-study-17.1-local.json)

## Cited integer cents after the study

Revision 17.2 accepted an additional transport representation subject to passage and operation validation. On the original 120 local replies, the post-study result rose from 23 to 32/120, with nine correctly cited prices out of 80 versus zero before. All nine gains changed the citation set. On the controlled fixture the result rose from 57 to 59/120, with 32 correctly cited prices versus 30 before. Both gains changed the citation set. Every original case was paired in both conditions. Neither condition lost a previously correct case or produced an incorrect proposal. This retrospective used no new inference. The separate blinded 64-case study tested the same frozen candidate on new inputs and independently collected model replies. [120 local replays](results/post-study-17.2-local.json) · [120 controlled replays](results/post-study-17.2-controlled.json) · [Fresh 64-case results](../price-transport-17-2/REPORT.md)

## Method and reproduction

The historical control at `9af912cb965b7004efcae45b3352741c73ba383d` reproduced all original controlled answers and first-step decisions. The candidate is `9967f117fdd41df9a89a43b40f2ebd89bdbcce45`. All 120 cases reached the provider boundary in both original revisions, with identical first-input digests. The harness also supports an arm completing before inference. When only one arm needs a response it becomes the physical origin. When neither needs one, both outcomes can be recorded with zero reservations. An unseen or differently prompted repair cannot borrow a different response. [Historical control](results/control.json) · [Collector and reproduction details](OPERATOR.md)

From the repository root with Node 24, Python 3 and dependencies installed, run the following commands. Routine offline reproduction never uses a model or requires credentials.

```sh
npm run experiment
python3 -B eval/price-transfer-17/audit.py eval/price-transfer-17/results/controlled.json
python3 -B eval/price-transfer-17/audit.py eval/price-transfer-17/results/local-scores.json
python3 -B eval/price-transfer-17/diagnose.py
```

The study covers one narrow domain, one language and one initial $25 ticket price. The data deliberately varies source order, numerical distractors, unrelated costs, deferred decisions and the unit of sale. The family counts are design choices, not estimates of how people use the application. Results from the controlled, local Qwen and hosted Cloudflare conditions are reported separately.
