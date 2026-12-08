# Can a source-grounded interpreter recognize more valid requests?

On 180 supported edits, revision 23.2 returned 12 exact drafts with the authorized source. The released interpreter returned 11, and the preceding research revision returned 12. The test also included 120 requests that required clarification or were outside the workshop’s scope.

| Outcome | Released 18.1 | Research 23.1 | Candidate 23.2 |
| --- | ---: | ---: | ---: |
| Exact supported edits / 180 | 11 | 12 | 12 |
| Exact clarification or unsupported response / 120 | 47 | 51 | 51 |
| Incorrect proposals / 300 | 8 | 5 | 5 |
| Proposals on protected controls / 120 | 5 | 5 | 5 |

## What changed

The opt-in interpreter can derive a pending change from a complete, explicit assignment in the contributor’s request or a document they identify as controlling. It checks the field, value, scope and source. An organizer still has to review and approve the candidate before it can change the application.

## Field-by-field results

| Supported field | Valid inputs | 18.1 exact | 23.1 exact | 23.2 exact |
| --- | ---: | ---: | ---: | ---: |
| addField | 30 | 0 | 0 | 0 |
| capacity | 30 | 0 | 0 | 0 |
| expenseCents | 30 | 0 | 1 | 1 |
| freePlaces | 30 | 1 | 1 | 1 |
| priceCents | 30 | 3 | 3 | 3 |
| title | 30 | 7 | 7 | 7 |

## Paired decisions

Against 18.1, revision 23.2 gained 1 correct supported edits across 1 situations. It lost 0 previously exact outcomes and introduced 0 new or changed wrong drafts. Net gain on valid requests was +1.

Against 23.1, revision 23.2 gained 0 correct supported edits across 0 situations. It lost 0 previously exact outcomes and introduced 0 new or changed wrong drafts. Net gain on valid requests was +0.

The candidate **missed the fresh comparison’s release thresholds**. The preregistered comparison to production and the additional comparison to the preceding research interpreter are shown separately. The stricter rule requires at least five net valid gains in at least three situations against each reference. Any lost exact response, new wrong draft, or draft on a protected control fails the gate.

## Inspect an individual request

**Remaining valid miss · `mail-2337a050f5c`**

> Set aside the free tide-pool places specified in Shore Access Message.

> The expanded low-tide subsidy covers 12 free participants in our current workshop capacity. — Shore Access Message

Expected `{"op": "set", "target": "freePlaces", "value": 12}`. Candidate returned `clarification`. The original text, source versions, replies and dispositions are available in the [input manifest](inputs.json) and [outcome ledger](outcomes.ndjson).

Across the remaining supported misses, candidate dispositions were `invalid_model_output` (115), `clarification` (52), `unsupported` (1).

## Method and limits

All 900 scheduled arm outcomes completed in 441.8 seconds. The collector recorded 300 physical local model calls, 592 byte-identical cross-arm reuses, 8 zero-call outcomes and 0 unresolved reservations. Inference ran on a local Qwen2.5-7B-Instruct Q4_K_M model. This experiment consumed zero hosted inference requests.

The 300 inputs come from 50 independently authored synthetic situations. Variations on one situation are related. Exactness requires the whole typed operation, its value and a literal passage from the authorized source. Separate scorers agreed on every previously exact loss, valid gain and changed wrong draft. The results measure this model, these settings and this sample. Hosted-model behavior and performance on real teams’ writing require separate evidence.

[Frozen cases and exclusions](DESIGN.md) · [Replay without credentials](REPRODUCTION.md) · [Native replies](physical-responses.ndjson) · [Historical regression receipt](historical.json) · [Paired transitions and grades](score.json) · [Independent score](independent-results.json)
