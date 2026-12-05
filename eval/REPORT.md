# IntentForge Consistency Cases

## Two safe changes can leave a funding gap

A request for more free places and a revised expense each leave a $50 surplus in the fictional workshop. The requests change different fields. Applying both would leave a $50 gap. IntentForge identifies that consequence before an organizer commits the revision.

| Workshop preview | Paid places | Revenue | Expense | Balance |
| --- | --- | --- | --- | --- |
| Accepted workshop | 32 | $800 | $650 | +$150 |
| More free places | 28 | $700 | $650 | +$50 |
| Higher expense | 32 | $800 | $750 | +$50 |
| Both requests | 28 | $700 | $750 | −$50 |

Full-capacity planning model. All remaining paid places sell at the candidate price. Waitlists, fees, taxes, refunds and donations contribute zero.

### Measured acceptance

Both arms ran the same typed cases through one SQLite transaction harness. Common checks covered actor scope, current head, patch structure, overlapping targets and confirmed seats. The full engine also checked accepted budget and price decisions.

| Corpus | Checks | Completed / tried | Unsafe accepts¹ | Valid commits² | False blocks² |
| --- | --- | --- | --- | --- | --- |
| Specified | Structure | 26 / 26 | 7 / 16 | 10 / 10 | 0 / 10 |
| Specified | Full engine | 26 / 26 | 0 / 16 | 10 / 10 | 0 / 10 |
| Generated | Structure | 400 / 400 | 96 / 297 | 103 / 103 | 0 / 103 |
| Generated | Full engine | 400 / 400 | 0 / 297 | 103 / 103 | 0 / 103 |

¹ Denominator is the number of unsafe candidates. ² Denominator is the number of valid candidates. Each accepted candidate produced exactly one committed event in its arm.

Across 426 synthetic inputs, both arms completed all 113 valid changes. The structural baseline accepted 103 of 313 unsafe candidates. The full engine accepted zero on this corpus. This controlled ablation evaluates two decision rules in one implementation.

## The approval changes when bookings arrive

The organizer can preserve both requests by explicitly replacing the $25 price decision with $27. At 40 places with 12 free, the proposed revision has 28 paid places and $750 in costs. With an empty roster, its modeled balance is +$6.

| Confirmed at $25 | Remaining at $27 | Booked + future revenue | At-capacity balance |
| --- | --- | --- | --- |
| 1 | 27 | $754 | +$4 |
| 2 | 26 | $752 | +$2 |
| 3 | 25 | $750 | $0 |
| 4 | 24 | $748 | −$2 |
| 8 | 20 | $740 | −$10 |

Four old quotes lock in $100. The remaining 24 places can contribute $648, leaving modeled revenue of $748. The same proposed $27 price now misses the expense by $2.

### Holding the candidate constant

| Isolated approval check | Old approvals honored | Old approvals rejected |
| --- | --- | --- |
| Candidate digest alone | 8 / 8 | 0 / 8 |
| Candidate and evidence digests | 0 / 8 | 8 / 8 |

Each trial started from the same +$6 preview and introduced one to eight confirmed $25 bookings. Five of the eight new balances fell below zero. The weaker identity check honored all eight stale approvals. The production service binds evidence and repeats the domain checks in the transaction.

### Other choices

With zero bookings, keeping $25 and 12 free places requires reducing the expense to $700. At $750 and $25, reserving 10 free places reaches break-even. The checker derives all three alternatives from the current inputs. The organizer supplies the decision and rationale.

## Recovery at the room boundary

Four seeded schedules exercised the production Fetch handler, independent capability sessions and the local SQLite adapter. Each schedule opened two disposable rooms. Requests went through the same authorization, idempotency and transaction code used by the local app.

| Seed | Last available tier | Replayed base room¹ | Old quotes | Rechecked balance |
| --- | --- | --- | --- | --- |
| 12031 | Free | 9 records | 1 | +$4 |
| 76543 | Paid | 33 records | 2 | +$2 |
| 99173 | Free | 9 records | 3 | $0 |
| 71001 | Paid | 33 records | 4 | −$2 |

¹ Includes one waitlisted request. The second room held one to four historic paid registrations and preserved the uncommitted configuration.

### Observed at recovery

In each schedule an injected pre-commit failure left the accepted head at revision 1. Losing the post-commit reply and retrying the original key returned revision 2 exactly once. Reusing a registration key with changed content failed. All four stale sibling proposals and all four stale approvals were blocked.

Two sessions requested the last place in each run. Each run produced one confirmation and one waitlist entry. All eight unauthorized mutations were denied. After closing and reopening each database, ordered events reconstructed the accepted head, rules, complete rows and stored quotes in 8 of 8 rooms.

### A regression found during implementation

A test added a review note to the rule expression in one returned witness. The next call unexpectedly returned the same note. Two results shared a mutable expression object. The failing run reported 0 of 1 checks passed. Copying the expression tree and freezing candidate and evidence graphs removed the alias. The regression now checks both the immutable result and the subsequent call.

The local adapter serializes writes using BEGIN IMMEDIATE. These executions exercise application-level schedules and injected response loss. Cloud geography, physical disk failure and a distributed deployment were outside this measurement.

## Reproduce the measurement

Use Node 24 from the repository root. The replay, benchmark and unit checks run without credentials. The default benchmark writes its results to the terminal. An explicit output path saves a new observation.

```sh
npm run replay
npm run eval
node eval/trace.mjs seed-12031-3
node eval/replay.mjs eval/counterexamples/different-numbers.json
node --test packages/semantic-engine/engine.test.mjs
```

### Corpus and oracle

The 26 specified cases and their expected outcomes were frozen before implementing the checker, alongside four schedule seeds and the language fixtures. A separate BigInt oracle assigns quotes seat by seat. It checks the numeric totals independently of the engine’s remaining-capacity formula. The generated schedule runs 100 cases for each seed. The archived JSON identifies every input by seed and step.

Freeze commit f3be026. Deterministic seeds 12031, 76543, 99173, 71001. Specified manifest SHA-256 d09e488755494d40a7514d65c8ab56a016e00cf4fc0013b60bf7624de46a097f.

### Language interpretation

Twelve development requests and 16 holdout requests are frozen. The two planned arms use the same request and schema, with the shared context added to one arm. No verified free provider ran. Of 56 scheduled arm–case pairs, zero were attempted and zero completed. Model accuracy, latency, measured usage and the effect of shared context remain unknown.

Eight injected protocol checks passed, covering a typed edit, clarification, unsupported work, invalid citations, structure repair, unauthorized output fields, quota exhaustion and timeout. These checks consumed zero model calls. The optional runLanguageCase adapter accepts a verified, budgeted provider. node eval/language.mjs scores saved trial records.

### Interpretation and versions

This synthetic study covers bounded workshop operations and two accepted decisions. The same project produced the checker, test cases and arithmetic oracle. All case families use the workshop domain. Independent human validation, usability, load capacity and general language understanding remain unmeasured.

workshop/1.0.0 · v24.22.1 · darwin arm64 · Apple M4 Pro. One local run. Specified arms took 1.54 / 1.6 ms. Generated arms took 8.95 / 12.01 ms (structure / full, cumulative transaction time). Timings depend on the host and warm-up order.

Recorded private revision 2348cfc0c407 (clean). Source SHA-256 6fac80a7e115ff00020c73e68ea04d81e4d059aa89875c591e61585d84e4b316. Package versions, source checksums, outcomes and timings are in eval/results/measured.json. [Measured program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-2348cfc0c407.zip).
