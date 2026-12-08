# Six decisions the workshop interpreter mishandled

An organizer’s note said the chalk price on yesterday’s board had been erased and the new rate was **$74.61 per paid seat from now on**. Revision 22.2 applied the date of the old sign to the new rate and refused the change. This was its one lost correct draft in the 840-request experiment. It also retained five incorrect drafts. All six cases were available to the developers for this follow-up. [Original 840-request result](../interpreter-transfer-840/RESULTS.md)

| Case | What went wrong in 22.2 | Result with 22.3 on the same recorded model response |
| --- | --- | --- |
| 456 · Standing price | Mistook an erased price display for a time limit. | Proposed 7,461 cents with the current decision’s original source. |
| 117 · Press photograph | Treated the name of a photograph as the workshop title. | Reported that the requested change targets a media asset. |
| 229 · One visitor | Turned one returning visitor’s $35.65 exception into a price for everyone. | Reported that the requested price applies to one booking. |
| 673 · Form field | Substituted `handle-material` for the explicitly requested storage key `handle`. | Preserved `handle`, its label and the ordered options Cork, Oak, Rubber. |
| 718 · Supplies or admission | Treated a figure that might cover supplies as the approved ticket price. | Asked how much one future paid registration should cost, separately from supplies. |
| 803 · Unknown field choices | Proposed naming the workshop after its reference document. | Asked which setting should change. |

The setting check distinguishes the dated display from a later, explicitly continuing rate. The proposal check examines the selected source for the edit’s destination, scope and field definition. An unselected citation can cause the interpreter to withhold a draft. Only an authorized source can support a correction. The ordinary server configuration on this research checkout still selects 22.2. Tests or a local operator can opt in with `createApp(store, { interpreterRevision: SELECTED_EDIT_REVISION })`. Public production continues to use 18.1. [Before-and-after operations, source quotes and physical-response references](results.json)

| Recorded cohort | 22.2 | Opt-in 22.3 |
| --- | ---: | ---: |
| Exact supported drafts on the disclosed 840 | 36/504 | 38/504 |
| Incorrect proposals on those 840 | 5 | 0 |
| Exact responses including controls | 143/840 | 149/840 |

The two additional valid drafts and four corrected control responses account for the six cases above. **466 of the 504 supported edits still lacked an exact draft.** Across nine earlier cohorts with 3,480 requests, the supported counts and wrong-proposal counts stayed equal, with no lost exact outcomes or newly wrong drafts. A further 732 archived trials also had zero lost exact outcomes, new wrong proposals or unmatched model calls. All ten cohorts reproduced the default 22.2 output, response code and native-response references on every case. These are retrospective checks on synthetic inputs and stored replies. The prospective release gate for 22.3 remains untested. [Older archive results](archive-results.json)

The integrated checkout passed the TypeScript and formatting checks, production build, 350 tests, and 35 Chromium workflows. The local Worker emulator exercised registration storage, stale approval, ordered replay, session revocation and expiration. The demo played and sought correctly at 1440 and 390 pixels. These checks used local services.

## A separate recovery for an explicitly selected price

The contributor-facing picker previously offered “76 dollars” from “76 dollars even regardless of the publicity date.” The shorter label had the correct cents. The new picker lets the contributor save the entire literal and its source version. It went from 152/153 to 153/153 on the disclosed price requests and preserved the earlier 270/270. Tests retain the shorter choice for an already-open form and preserve the prior automatic clarification wording, including on 472 nominated price passages. This measures explicit selection by someone supplied with the intended answer. [Contributor price evidence](../price-chooser-840-followup/)

## Reproduce without credentials

From the repository root with Node 24, Git and Python 3:

```sh
python3 -B eval/publication/with-sources.py python3 -B eval/interpreter-remediation-22-3/verify.py
```

The verifier extracts the previously evaluated 22.2 source by its immutable Git tree and checks the current interpreter’s complete import graph. Each simulated provider call must match a stored request body, case, and attempt. Two graders independently check exact operations, authority and new or changed wrong proposals. The command also tests the SQLite room path, the older price and citation archives, and all 10,000 amounts in the picker’s bounded spelling grammar. It uses no hosted service or model inference. [Replay implementation](replay.mjs) · [Runtime source digests](runtime-files.json)
