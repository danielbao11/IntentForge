# When two valid edits break a workshop budget

**IntentForge Consistency Cases · Engineering experiment · 6 December 2026**

An organizer reviews requests for more free places and a higher venue expense. Both edits pass the same workshop budget rule in isolation. A structural merge can commit both fields and leave the workshop underfunded.

| Change on the same base | Modeled balance at capacity |
| --- | --- |
| Accepted workshop | +$150 |
| Maya · 8 → 12 free places | +$50 |
| Leo · $650 → $750 expense | +$50 |
| Both requests · 28 paid places × $25 − $750 | −$50 |

### What the experiment found

Across 506 synthetic inputs, 138 pairs met the definition of two independently valid changes. The structural baseline committed all 65 combinations that violated a rule. The full engine blocked all 65. Both committed all 73 compatible combinations.

Each request carries its author, typed edits, source identifiers and base revision. A pure TypeScript checker calculates the candidate, accepted-rule comparisons and a consequence witness. The organizer can review the source and explicitly supersede the ticket-price decision. The room authority rechecks the exact candidate and evidence inside the transaction that advances the head.

The result supports the narrow hypothesis that a versioned funding rule catches a class of cross-field failure left open by schema and revision checks. It depends on the team having encoded the right rule and having current records. Neither the frequency of real conflicts nor the quality of human decisions was measured.

### Relation to earlier work

Bailis and colleagues formalize when valid states from a common ancestor can merge while preserving an invariant. This study supplies concrete witnesses for one funding rule. It offers no general confluence decision procedure. Fu and Simons describe typed, reviewable edits to shared artifacts. IntentForge adds an inspectable application consequence and binds the organizer’s approval to the records used to calculate it. [Coordination Avoidance in Database Systems](https://www.vldb.org/pvldb/vol8/p185-bailis.pdf) · [Fluid Framework position paper](https://github.com/microsoft/FluidFramework/blob/main/docs/content/whitepapers/collaborative-human-ai-artifacts.mdx)

[Replay the flagship witness](../counterexamples/flagship.json) · [Inspect the accepted decision and approval contract](../../docs/adr/002-exact-review.md)

## Count the interactions separately

Both arms receive identical typed inputs. They share the SQLite transaction, owner check, stored head, patch schema, overlapping-field and existing-allocation safeguards. The full arm also evaluates the accepted budget and price decisions and builds its witness. Every acceptance must append one event. A refused edit must append zero.

| Synthetic family | Run | Eligible | Joint failures | Joint passes |
| --- | --- | --- | --- | --- |
| Specified | 26/26 | 6 | 3 | 3 |
| Seeded | 400/400 | 68 | 30 | 38 |
| Numeric grid | 80/80 | 64 | 32 | 32 |

Eligibility requires a valid common base, two distinct effective single-field edits, each edit passing independently on the same records and rules, and a structurally admissible combination. Explicit decision replacements were excluded. Of 400 seeded cases, 318 had at least one individually invalid edit and 14 contained a no-op. Counting them as composition failures would inflate the result. The original 313 unsafe cases comprise 210 structural rejections and 103 structurally admissible rule failures.

| Original 426 inputs | Unsafe accepts / unsafe | Valid commits / valid | False blocks / valid |
| --- | --- | --- | --- |
| Structural | 103 / 313 | 113 / 113 | 0 / 113 |
| Full engine | 0 / 313 | 113 / 113 | 0 / 113 |

A separate oracle visits seats, adds historical quotes with BigInt arithmetic and prices remaining paid seats one by one. Frozen hand expectations and grid expectations are checked against that oracle. On 296 combined witnesses, the checks cover balances, rule operands, versions, source IDs and per-proposal attribution. Reversing proposal order preserved both verdicts on 489 inputs.

### One cent changes the decision

In a 12-place workshop with three free places and three earlier quotes ($17, $32 and $22.50), reducing capacity to ten leaves +$27. Raising cost to $179.51 alone leaves +$53.99. Together the result is −$0.01. At $179.50 the result is $0 and both arms commit. The grid deliberately samples this boundary. Its failure rate has no population interpretation.

[Case-level verdicts and exclusions](../results/interaction-cases.ndjson) · [Grid definitions](../cases/interaction-grid.json) · [Independent oracle](../oracle.mjs) · [One-cent witness](../counterexamples/capacity-expense-cent.json)

## The candidate stayed the same. The evidence changed.

Superseding the $25 price decision with $27 gives the combined candidate 28 paid places and $750 in costs. Each booking at the old price removes $2 from the projected surplus. Four produce $100 of existing revenue plus 24 × $27 = $748. Old registrations keep their quotes.

| Old $25 bookings | Fresh balance | Candidate-only + fresh rules | Room accepting old approval |
| --- | --- | --- | --- |
| 0 | +$6 | Allow | 200 · accepted |
| 1 | +$4 | Allow | 409 · stale evidence |
| 3 | $0 | Allow | 409 · stale evidence |
| 4 | −$2 | Block | 409 · stale evidence |
| 8 | −$10 | Block | 409 · stale evidence |

Each case used a fresh SQLite room and the actual preview, approval, booking and apply routes. The weaker identity predicate was evaluated offline on the very same responses. It matched the old candidate in 8/8 paid-booking cases. With fresh rule validation retained, it could proceed in 3/8. Exact binding matched 0/8. The room also rejected the old approval after one free booking, even though the balance stayed at +$6. This conservative rule can require additional human review.

### What survived concurrent writes and response loss

5/5 targeted integration checks passed. Separate SQLite connections competed for the last paid and free places. Each race produced one confirmation and one waitlist entry. Competing approvals yielded one HTTP 200 and one 409. Closing and reopening the databases preserved 33 and nine records. Replaying 43 and 19 ordered events verified the reopened heads and registration histories.

A failure before commit left head 1. A fault injected after commit made the client see HTTP 500. Retrying the same command returned 200 at head 2. A changed payload with the same key was refused. A registration inserted during an event-page read first appeared on the next cursor. Four seeded schedules also reopened eight rooms.

29 local Chromium workflows passed. A separate local Worker run used two editor sessions, reproduced +$50 for each isolated proposal, −$50, +$6 and −$2, and observed HTTP 409 after the four bookings. A disconnected viewer replayed one missed registration. The expiry test observed HTTP 410 after the room alarm.

[Approval and writer observations](../results/approval-systems-2026-12-06.json) · [Changed-record witness](../counterexamples/four-older-quotes.json) · [Browser and Worker checks](../results/boundary-checks-2026-12-06.json)

## Six paired requests leave the context question open

Both arms received the request, configuration, role, output schema and model settings. One also received the shared brief and accepted rules. Expected answers stayed in the local scorer. A response can have valid structure, express the wrong intent or cite the wrong source. Each outcome has its own denominator.

| Observed arm | Slots run | Schema valid | Task match | Right source¹ |
| --- | --- | --- | --- | --- |
| shared-brief | 6 / 28 | 2 / 6 | 2 / 6 | 1 / 5 |
| request-only | 6 / 28 | 4 / 6 | 3 / 6 | 2 / 5 |

¹ Source denominator counts expected proposals, including missing proposals. All 3 correct references came from explicit requests. Neither arm supplied the required citation on the brief-lookup request. Both arms asked for clarification on the ambiguous allocation (2/2). Clarification scoring checks the response kind. The wording and alternatives still need human assessment. The six invalid raw bodies were discarded. Offline scoring preserves their recorded rejection reasons but cannot revalidate those bodies.

Both arms proposed the requested $27 ticket. For a request to allow 48 people, only the request-only arm succeeded. The shared-brief output contained unexpected fields. For the $750 brief lookup, asking for the missing amount can be reasonable when the model cannot see the brief. The frozen task still scores that response as a miss.

The provider returned 12/12 times across three collection dates. Of 56 scheduled slots, 44 remain unrun. Development contributed 8/24 slots and holdout 4/32. Of six complete pairs, two matched in both arms, three in neither, and one only without the brief. Fixed arm order, one sample per slot, variable input lengths and unknown backend model revisions limit inference.

### Cost and latency

Frozen prompt workshop-interpreter/2 · Llama 3.3 70B FP8 Fast · temperature 0 · JSON object · 512 output-token ceiling. Across 12 attempts the measured median was 2,517 ms (range 876–5,871). Receipts reported 4,144 input and 823 output tokens. No repair ran. These are attempt timings including validation.

On December 6 the account showed Workers Free. Four physical attempts reserved 800 estimated neurons in total. The evaluator denied the next slot before dispatch at its four-attempt limit. The delayed daily account meter rose from 0 to 84.92/10,000 by 09:27 UTC. Individual neuron charges were unavailable. These scores cover the frozen v2 interpreter. Eight separate offline protocol checks exercised bounded repair, invalid references, ambiguity, unsupported requests and quota or provider failure.

[Trial receipts, scoring and limitations](../LIVE.md) · [Per-arm and split metrics](../results/language-summary-2026-12-06.json) · [Provider pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

## Replay the result from a clean checkout

The measured application source is release v1.1.1 (5b495fa). Research checkout f9195ee contains the harness and redacted model receipts. The deterministic rerun required only Node 24.1.0 with SQLite 3.49.1, on Apple M4 Pro (darwin/arm64). The released checker identified itself as workshop/1.1.0. No provider credentials or package installation are needed for this command.

```sh
git clone https://github.com/danielbao11/IntentForge.git
cd IntentForge
git checkout f9195eeef4f6ea1845baecab70c7bc2646b33f59
npm run experiment
```

The command creates a fresh local output directory, reruns both comparison arms and the room checks, verifies the three exported witnesses, and rescores the recorded provider responses. It checks the complete case-ledger digest. To save the run at a chosen path, append a new directory name after two hyphens. In a fresh checkout the verdict ledger and language scores matched the published artifacts.

The original 26 specified cases and four 100-case sequences retain their published hashes. Mulberry32 seeds were 12031, 76543, 99173, 71001. The 80-case grid and its expectations were fixed before arm scoring. Historical cases were already known. The grid tests an explicit boundary and received no subsequent engine tuning. AI assistance contributed to case authoring and implementation. Independent arithmetic and frozen inputs reduce shared errors. External human adjudication remains outstanding.

Aggregate SQLite execute time over the 400 original generated inputs was 11.49 ms for the baseline and 16.17 ms for the full engine in one sequential local run. This includes transaction and checker work. It cannot establish a production latency difference. The archive includes timings, configurations, hashes and all individual outcomes.

### A defect in the experiment itself

The original harness seeded the database head from the submitted head. It could test a stale proposal base, yet could never simulate a newer stored head. Supplying the two versions independently exercised the missing rejection in both arms. The regression checks both the refusal and the absence of a commit. [Before/after reproduction](harness-regression.md)

Open questions include whether organizers understand the witness, how often they prefer fresh review after a financially neutral change, and how well the interpreter handles unfamiliar domains. The evidence covers synthetic workshop tasks, bounded inputs and local fault schedules.

[Source and manifest digests](../results/provenance-2026-12-06.json) · [Full comparison record](../results/comparison-2026-12-06.json) · [Research checkout](https://github.com/danielbao11/IntentForge/tree/f9195eeef4f6ea1845baecab70c7bc2646b33f59)
