# Why valid requests were missed

The production interpreter (18.1), the preceding research interpreter (23) and the candidate (23.1) each returned **5 exact drafts for 144 valid requests**. The candidate emitted eight drafts across all 240 inputs. Three were wrong. The same three operations and citations appeared under both comparison versions. Two drafts crossed an explicit limit on what the contributor authorized.

| Candidate's last native reply on the 139 missed valid requests | Cases |
| --- | ---: |
| Correct field, value, authorized source and literal in a single edit | 10 |
| Correct grounded edit mixed with extra output | 6 |
| Correct field and value, no evidence reference | 50 |
| Correct field and value, no authorized source | 4 |
| Correct field and value, authorized quote missing the required literal | 3 |
| Right field, value missing, different or unresolved by the diagnostic | 46 |
| No recognized edit for the requested field | 14 |
| Clarification question | 5 |
| No model dispatch | 1 |

**73 of 139** misses contained the expected field and value somewhere in the final native output. Only ten had one edit with a matching source and literal. The most frequent recorded runtime reasons were an incomplete target/value/passage tuple (63) and a requirement to copy complete text values (18). These counts describe the model output and the runtime decision separately. A valid field, number and citation still require the contributor’s authorization to change that setting.

## The three incorrect proposals

| Case | Requested outcome | Draft returned |
| --- | --- | --- |
| `note-d8429679269` | Add the optional **Preferred whistle** dropdown, keyed `whistle-type`, with Short whistle and Long whistle. The contributor named Steam Tutor Card as the authority. | Renamed the workshop **Cabin Kit is an inventory of what we can lend.** The citation was a background sentence in the request. |
| `note-2cc98eb8c66` | Charge $48 on Rowan’s individual booking and preserve the posted class price. | Set the standing ticket price to $48. The citation contained the individual restriction. |
| `note-c7955d95ef4` | Provide twelve free jars of chalk per person and preserve the seat allocation. | Set the free-place allocation to 12. The citation contained the instruction to preserve seats. |

The comparison evaluated drafts. Applying a draft in the product requires human review and approval. The post-study JSON includes the native replies, exact reference text, authorized sources, typed changes, and disposition on every valid miss. It also contains all three incorrect drafts, including their casewise comparison across versions. [Inspect the case-level evidence](case-analysis.json)

From the repository root, verify this supplement using the public ledgers and the same diagnostic used in the earlier 144-request analysis.

```sh
python3 -B eval/source-intent-240/supplemental/diagnose.py --verify
```

The original [release decision](../RESULTS.md) remains independently reproducible.
