# What a contributor can save after an interpreter miss

Interpreter 22.2 produced the exact draft for 36 of the 504 supported requests in the original 840-request comparison. This follow-up supplied the authoritatively labeled edit and its source for **all 468 valid misses**. It also submitted the selected source amount for **all 153 valid price requests**, including those the interpreter got right. [Original model comparison](../interpreter-transfer-840/RESULTS.md)

| Contributor action and success criterion | Shipped v1.1.4 | Research 22.2 |
| --- | ---: | ---: |
| Supply the typed edit on an automatic miss and save it as a pending draft | 468/468 | 468/468 |
| Save that typed edit with the complete selected sentence in the intended source version | 0/468 | 468/468 |
| Select the complete printed amount and save the correct cents and passage on any valid price request | 77/153 | 152/153 |
| Same price test, restricted to the automatic price misses above | 72/146 | 145/146 |

The generic editor received the expected operation, including the original field key and ordered options for an optional dropdown. Both editors received the original request and linked sources. Only the research editor exposes a way to choose a specific source sentence for a generic edit. The independent selector used the final complete sentence or line containing the entire oracle term in the authorized source. It kept decimal points inside amounts. A sentence alone can still depend on surrounding text to establish the decision.

The dedicated chooser test required the complete printed literal, integer cents, the correct document version or original request, the selected passage and the pending edit. It checked every option the real chooser offered. A shorter label with the same cents counts as a miss and appears in the case-level evidence when available. Where required, the simulated contributor explicitly assigned the chosen amount to an individual ticket.

| Incomplete submissions | Shipped v1.1.4 | Research 22.2 |
| --- | --- | --- |
| Generic editor, incorrect or missing typed operation | none | none |
| Dedicated chooser, complete literal and version | 76 complete literal not offered | 1 complete literal not offered |

The single research price-chooser miss was `workshop840-696`. The authorized source says “76 dollars even regardless of the publicity date.” The chooser offered “76 dollars” at the correct 7,600 cents. It omitted “even” from the selectable label, so the full-literal test recorded no submission. The generic editor saved this case with its full selected sentence. Nine other research chooser submissions used a valid anchored excerpt that differed from the independently selected whole sentence. [Casewise selections](results.json)

Each of the 1,242 simulations created a separate file-backed SQLite room. An owner approved a setup field and registered a fictional attendee at $25 with the answer “Advanced.” An independently invited editor then proposed the measured change. After any named source was advanced to its next version, the script closed and reopened the database. All 1,242 runs preserved the earlier attendee quote and answer, accepted configuration, head, approvals, decisions and prior drafts. The measured edits stayed pending. [Casewise operations, source selections and failure reasons](results.json)

This is a descriptive test on disclosed synthetic cases. The answer key supplied the contributor’s decision. The result measures storage and selection fidelity. It does not estimate whether people would choose correctly, complete these tasks unassisted, or find the editor usable. It adds zero automatic successes to the original model study.

## Reproduce

Use a full clone of the research branch with Node 24 and Git. From the repository root run:

```sh
node eval/structured-recovery-840/replay.mjs --verify
```

The runner extracts the actual room service for shipped tag v1.1.4 at `0f875bbb6fe11d8189fc02d7d8dad0e31529e8f8` and the research snapshot at `59a9437b46e31e74d77953c45724a524f577f057`. It verifies the frozen input and oracle digests, uses the completed score for membership, and compares the normalized casewise evidence byte for byte. No model, credentials or hosted writes are required. [Replay](replay.mjs) · [Room and passage checks](room.mjs) · [Earlier 720-case recovery method](../structured-recovery-378/README.md)
