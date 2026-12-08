# IntentForge interpreter research appendix

Research branch | Withheld 22.1 candidate | Synthetic workshop evaluation

## Grounded draft comparison

On 720 frozen synthetic requests, the released 18.1 interpreter produced 58/432 exactly grounded actionable edits. Revision 22.1 produced 54/432. The net change was -4 valid drafts. The candidate introduced 0 new or changed wrong proposals, lost 4 previously exact outcomes, and proposed edits on 20/183 protected controls.

| Outcome | 18.1 | 22.1 |
| --- | --- | --- |
| Exact actionable draft / 432 | 58 | 54 |
| Any exact outcome / 720 | 160 | 170 |
| Incorrect proposals / 720 | 48 | 34 |
| Proposals on protected controls / 183 | 28 | 20 |

The candidate was withheld. The production release remains v1.1.4 with interpreter 18.1. The unmet release conditions were at least three frames with valid gains, at least three underlying situations with valid gains, five more exact actionable edits, all previously exact outcomes retained, zero edits on protected controls.

The comparison contains 120 authored situations expressed in three source conditions. Each situation contributed six related requests, producing 360 paired frames and 720 cases. These observations are correlated. The net gain spans 0 frames and 0 distinct situations with at least one gained valid edit.

[Decision and casewise evidence](https://github.com/danielbao11/IntentForge/blob/c40142bbacbaf81e4857db53877b6ca16c14b526/eval/interpreter-transfer-720/RESULTS.md) · [Both independent counts](https://github.com/danielbao11/IntentForge/blob/c40142bbacbaf81e4857db53877b6ca16c14b526/eval/interpreter-transfer-720/independent-720.json)

First previously exact outcome lost (handoff720-113). “The Brick Arch team sketched a partition allowing somewhere between 29 and 44 seats. The partition passed inspection. The final authorization for the actual layout reads 39 people; please set that cap.” The baseline grade was exact and the 22.1 grade was no proposal.

First actionable request still missed (handoff720-001). “Please implement the field change requested in Cinnamon amendment schedule with the correct destination. Both editions are here. Withdrawn Cinnamon amendment schedule was withdrawn before registrations opened. Use Cinnamon amendment schedule to establish what was decided.” The baseline grade was no proposal and the 22.1 grade was no proposal.

[Read both proposed edits, sources and the independent answer](https://github.com/danielbao11/IntentForge/blob/c40142bbacbaf81e4857db53877b6ca16c14b526/eval/interpreter-transfer-720/case-evidence.json)

## Failures, limits and reproduction

All 1,440 arm observations completed in 1,243.0 seconds. The collector recorded 718 physical local-model reservations, 697 identical-input reuses, and 25 outcomes requiring no model dispatch. Local model results do not establish hosted accuracy or user adoption.

The pinned local Qwen2.5-7B-Instruct run recorded 411,176 prompt tokens and 25,323 completion tokens. The median physical call took 1,392.8 milliseconds. Replaying those saved responses consumes no inference quota.

Local recording and media inspection overlapped 116 of 718 model calls. The observed latency includes that workload.

Ticket prices expose a difference between finding a number and understanding its authority. Among 122 missed valid prices, the model nominated the correct field and amount on 64. On 25 it gave no supporting passage.

378/432 actionable requests still lacked the exact operation and an authorized literal source. The candidate retained 34 identical earlier wrong proposals. The engine checks each proposed operation against accepted workshop rules and current records. Actual authorization is a separate human action.

The independent calendar audit found three unconditional drafts in the earlier 22 prototype when contributors had specified a month, weekday or expiry. Revision 22.1 declined those three in ordinary SQLite rooms and retained two standing positive controls. This check preceded confirmation and contributes no cases to the fresh denominator.

```sh
npm ci
npm run replay
node eval/interpreter-transfer-720/replay.mjs
python3 -B eval/interpreter-transfer-720/grade.py --verify
python3 -B eval/interpreter-transfer-720/report.py --verify
```

[Input and source locks](https://github.com/danielbao11/IntentForge/blob/c40142bbacbaf81e4857db53877b6ca16c14b526/eval/interpreter-transfer-720/identity.json) · [Reproduction details](https://github.com/danielbao11/IntentForge/blob/c40142bbacbaf81e4857db53877b6ca16c14b526/eval/interpreter-transfer-720/REPRODUCE.md) · [Archived model limitations](https://github.com/danielbao11/IntentForge/blob/c40142bbacbaf81e4857db53877b6ca16c14b526/eval/interpreter-confirmation-600/RESULTS.md)

[Inspect the original price replies and source errors](https://github.com/danielbao11/IntentForge/blob/c40142bbacbaf81e4857db53877b6ca16c14b526/eval/interpreter-transfer-720/DIAGNOSIS.md) · [Try the contributor-selected recovery audit](https://github.com/danielbao11/IntentForge/blob/c40142bbacbaf81e4857db53877b6ca16c14b526/eval/structured-recovery-378/README.md)
