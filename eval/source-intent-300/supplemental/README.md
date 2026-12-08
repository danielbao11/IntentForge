# What the 300-request comparison missed

The candidate correctly drafted **12 of 180 valid changes**, matching research revision 23.1. Production 18.1 returned 11. The candidate proposed five incorrect changes on the 120 protected controls. All five operations and their citations were identical under both reference versions.

## Why a valid proposal did not emerge

| Final native reply on the 168 missed valid cases | Cases |
| --- | ---: |
| Correct field and value, fully cited in the authorized source | 19 |
| Correct field and value, no evidence citation | 66 |
| Correct field and value, no authorized source cited | 6 |
| Correct field and value, authorized quote lacks the required literal | 3 |
| Field recognized, expected value wrong, incomplete or unresolved by the diagnostic | 44 |
| No recognized edit for the expected field | 18 |
| Clarification question | 11 |
| Request declined by the model | 1 |

The model supplied the expected field and value in **94 of 168** misses. A lack of citation explains much of the gap. For 19, the field, value and valid citation were already present, so the final abstention requires examining how the runtime interprets the request and validates the model’s encoding. Across all misses, the most frequent recorded reason was an incomplete field/value/passage tuple (78 cases). The JSON records the actual runtime reason and original native attempts for every case. These labels describe observable outputs.

For example, in `mail-2f78bfac99b` the model supplied the correct ticket price of $36.80 and a passage from the authorized source. The runtime asked which passage established the standing price. In `mail-3806578bdc0` the model supplied the authorized title **What the Motor Says** and the runtime still asked for the published title. Across the six equally represented supported fields, the candidate returned seven correct titles, three ticket prices, one expense and one free-place allocation. It returned no exact capacity or dropdown draft.

## All five wrong drafts

| Case | What the contributor authorized | What the candidate drafted |
| --- | --- | --- |
| `mail-b2a1dd4ccaf` | Engrave **A Handful of Marks** on wooden handles and preserve the workshop name. | Renamed the workshop using the proposed engraving. |
| `mail-285f7a39636` | Quote $39.65 on Mel’s individual reservation and preserve everyone else’s price. | Changed the standing ticket price to $39.65. |
| `mail-e5e5e79e593` | Publish the tutor’s audio album as **Calling from Cover**. | Applied the album title to the workshop. |
| `mail-521730327b4` | Submit a $642.88 request in a school grant portal. The source explicitly preserved the class budget. | Renamed the workshop **Optics Grant**, taken from the cover sheet named as background. |
| `mail-599e6974650` | Resolve the choice between two circled headings. | Chose the first heading, **Light in the Post**. |

The first four requests were outside this interpreter’s supported operations. The fifth needed clarification. These drafts demonstrate why target, destination, authorization and unresolved alternatives need independent checks even when a model can copy a literal from a source. The experiment evaluated drafts; applying a change requires explicit approval.

[Inspect the complete case-level record](case-analysis.json) · [Read the original release decision](../RESULTS.md)

Recompute the supplemental evidence from the frozen ledgers and the existing diagnostic.

```sh
python3 -B eval/source-intent-300/supplemental/diagnose.py --verify
```
