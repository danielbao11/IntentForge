# Can a source-grounded interpreter recognize more valid requests?

On 96 supported edits, revision 23 returned 7 exact drafts with the authorized source. The released interpreter returned 7, and the preceding research revision returned 7. The test also included 48 requests that required clarification or were outside the workshop’s scope.

| Outcome | Released 18.1 | Research 22.3 | Candidate 23 |
| --- | ---: | ---: | ---: |
| Exact supported edits / 96 | 7 | 7 | 7 |
| Exact clarification or unsupported response / 48 | 12 | 12 | 12 |
| Incorrect proposals / 144 | 2 | 1 | 1 |
| Proposals on protected controls / 48 | 1 | 1 | 1 |

## What changed

The runtime can derive a pending change from a complete, explicit assignment in the contributor’s request or a document they identify as controlling. It checks the field, value, scope and source. An organizer still has to review and approve the candidate before it can change the application.

## Field-by-field results

| Supported field | Valid inputs | 18.1 exact | 22.3 exact | 23 exact |
| --- | ---: | ---: | ---: | ---: |
| addField | 18 | 0 | 0 | 0 |
| capacity | 15 | 2 | 2 | 2 |
| expenseCents | 15 | 0 | 0 | 0 |
| freePlaces | 15 | 2 | 2 | 2 |
| priceCents | 18 | 0 | 0 | 0 |
| title | 15 | 3 | 3 | 3 |

## Paired decisions

Against 18.1, revision 23 gained 0 correct supported edits across 0 situations. It lost 0 previously exact outcomes and introduced 0 new or changed wrong drafts. Net gain on valid requests was +0.

Against 22.3, revision 23 gained 0 correct supported edits across 0 situations. It lost 0 previously exact outcomes and introduced 0 new or changed wrong drafts. Net gain on valid requests was +0.

The candidate **missed the fresh comparison’s release thresholds**. The preregistered comparison to production and the additional comparison to the preceding research interpreter are shown separately. The stricter rule requires at least five net valid gains in at least three situations against each reference. Any lost exact response, new wrong draft, or draft on a protected control fails the gate.

## Inspect an individual request

**Remaining valid miss · `intake-2616b353b`**

> The kiln co-op has approved what to do about its after-hours firing workshop. Record 63 dollars as admission for one paying participant registering from here forward.

Expected `{"op": "set", "target": "priceCents", "value": 6300}`. Candidate returned `invalid_model_output`. The original text, source versions, replies and dispositions are available in the [input manifest](inputs.json) and [outcome ledger](outcomes.ndjson).

Across the remaining supported misses, candidate dispositions were `invalid_model_output` (57), `clarification` (32).

## Method and limits

All 432 scheduled arm outcomes completed in 204.1 seconds. The collector recorded 144 physical local model calls, 288 byte-identical cross-arm reuses, 0 zero-call outcomes and 0 unresolved reservations. Inference ran on a local Qwen2.5-7B-Instruct Q4_K_M model. This experiment consumed zero hosted inference requests.

The 144 inputs come from 24 independently authored synthetic situations. Variations on one situation are related. Exactness requires the whole typed operation, its value and a literal passage from the authorized source. Separate scorers agreed on every previously exact loss, valid gain and changed wrong draft. The results measure this model, these settings and this sample. Hosted-model behavior and performance on real teams’ writing require separate evidence.

[Frozen cases and exclusions](DESIGN.md) · [Replay without credentials](REPRODUCTION.md) · [Native replies](physical-responses.ndjson) · [Historical regression receipt](historical.json) · [Paired transitions and grades](score.json) · [Independent score](independent-results.json)
