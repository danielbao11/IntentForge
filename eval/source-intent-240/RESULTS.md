# Can a source-grounded interpreter recognize more valid requests?

On 144 supported edits, revision 23.1 returned 5 exact drafts with the authorized source. The released interpreter returned 5, and the preceding research revision returned 5. The test also included 96 requests that required clarification or were outside the workshop’s scope.

| Outcome | Released 18.1 | Research 23 | Candidate 23.1 |
| --- | ---: | ---: | ---: |
| Exact supported edits / 144 | 5 | 5 | 5 |
| Exact clarification or unsupported response / 96 | 26 | 27 | 27 |
| Incorrect proposals / 240 | 6 | 3 | 3 |
| Proposals on protected controls / 96 | 3 | 2 | 2 |

## What changed

The opt-in interpreter can derive a pending change from a complete, explicit assignment in the contributor’s request or a document they identify as controlling. It checks the field, value, scope and source. An organizer still has to review and approve the candidate before it can change the application.

## Field-by-field results

| Supported field | Valid inputs | 18.1 exact | 23 exact | 23.1 exact |
| --- | ---: | ---: | ---: | ---: |
| addField | 24 | 0 | 0 | 0 |
| capacity | 24 | 0 | 0 | 0 |
| expenseCents | 24 | 0 | 0 | 0 |
| freePlaces | 24 | 1 | 1 | 1 |
| priceCents | 24 | 0 | 0 | 0 |
| title | 24 | 4 | 4 | 4 |

## Paired decisions

Against 18.1, revision 23.1 gained 0 correct supported edits across 0 situations. It lost 0 previously exact outcomes and introduced 0 new or changed wrong drafts. Net gain on valid requests was +0.

Against 23, revision 23.1 gained 0 correct supported edits across 0 situations. It lost 0 previously exact outcomes and introduced 0 new or changed wrong drafts. Net gain on valid requests was +0.

The candidate **missed the fresh comparison’s release thresholds**. The preregistered comparison to production and the additional comparison to the preceding research interpreter are shown separately. The stricter rule requires at least five net valid gains in at least three situations against each reference. Any lost exact response, new wrong draft, or draft on a protected control fails the gate.

## Inspect an individual request

**Remaining valid miss · `note-5dcc23311be`**

> Please make every new paid stool-weaving registration $48 even. The demonstrator's stool is on loan.

Expected `{"op": "set", "target": "priceCents", "value": 4800}`. Candidate returned `clarification`. The original text, source versions, replies and dispositions are available in the [input manifest](inputs.json) and [outcome ledger](outcomes.ndjson).

Across the remaining supported misses, candidate dispositions were `invalid_model_output` (104), `clarification` (34), `proposal` (1).

## Method and limits

All 720 scheduled arm outcomes completed in 310.2 seconds. The collector recorded 240 physical local model calls, 476 byte-identical cross-arm reuses, 4 zero-call outcomes and 0 unresolved reservations. Inference ran on a local Qwen2.5-7B-Instruct Q4_K_M model. This experiment consumed zero hosted inference requests.

The 240 inputs come from 40 independently authored synthetic situations. Variations on one situation are related. Exactness requires the whole typed operation, its value and a literal passage from the authorized source. Separate scorers agreed on every previously exact loss, valid gain and changed wrong draft. The results measure this model, these settings and this sample. Hosted-model behavior and performance on real teams’ writing require separate evidence.

[Frozen cases and exclusions](DESIGN.md) · [Replay without credentials](REPRODUCTION.md) · [Native replies](physical-responses.ndjson) · [Historical regression receipt](historical.json) · [Paired transitions and grades](score.json) · [Independent score](independent-results.json)
