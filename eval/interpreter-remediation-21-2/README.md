# Post-study target and identity correction

This follow-up reuses 24 previously disclosed synthetic requests arranged in 12 contrasting pairs. The original diagnostic exposed four incorrectly scoped proposals and one field with the wrong storage key in revision 21.1. The 21.2 changes were developed with those failures visible.

| SQLite outcome | 21.1 | 21.2 |
| --- | ---: | ---: |
| Correct proposals for valid requests | 5/12 | 6/12 |
| Correct control responses | 2/12 | 6/12 |
| Incorrect proposals on all requests | 5/24 | 0/24 |
| All exact responses | 7/24 | 12/24 |

The same provider fixture nominates the same operation within each pair. The four corrected controls cover an attendance change with authorization withheld, two externally directed title edits and a request about old records alone. On the corrected valid request, the compact dropdown protocol nominated the visible label and choices but did not encode its storage key. The correction verifies the declared key against the complete cited field description and the instruction to add it to future registrations.

From the corrective research checkout, run the following command with Node 24.

```sh
node eval/interpreter-remediation-21-2/check.mjs
```

The verifier creates and closes a separate file-backed SQLite room for each case and revision. It checks the author, original request, source versions, exact draft, unchanged accepted configuration and original attendee quote, then reopens each database to verify persistence. It compares all 48 outcomes with [the recorded cases](casewise.json). The synthetic provider only returns a predetermined nomination or bounded readback. No network connection, credentials or model generation is used.

Six valid cases still failed to produce the exact proposed operation. Six controls returned a safe response in a different category from the expected one. Performance on independently collected requests, and the frequency with which a real model would nominate these edits, remain open questions. This corrective revision has retrospective and controlled evidence only.

The regression receipt covers seven previously disclosed cohorts (2,160 inputs), 732 additional archived inputs and fixed-nomination controls. On the seven cohorts the revised implementation retained all previously exact results and introduced no new wrong draft relative to 18.1 or 21.1. [Numerators, exceptions and comparison arms](historical.json)
