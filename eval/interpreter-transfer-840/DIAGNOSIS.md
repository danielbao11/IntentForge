# Where the interpreter lost the request

On 504 supported edits in 840 fresh synthetic requests, the shipped interpreter 18.1 produced 36 exact proposals with the authorized source. Research revision 22.2 produced 36. Wrong drafts across all 840 requests went from 9 to 5. It gained one correct valid edit and lost one previously exact response. It introduced zero new or changed wrong drafts. It proposed edits on 4 of 336 protected controls.

Revision 22.2 left 468/504 supported edits without an exact draft, including 146/153 ticket-price requests. An exact draft must select the right operation, value and supporting source. Two requests can mention the same amount and ask for different changes. [Original case ledger](score.json) · [Final model reply for each miss](misses.json)

| Final response on a missed valid request | Requests |
| --- | ---: |
| invalid model output | 277 |
| clarification | 159 |
| price source question | 12 |
| unsupported | 11 |
| capacity decision pending | 6 |
| money clarification | 1 |
| proposal | 1 |
| setting period unsupported | 1 |

| What the last native reply contained on a missed price | Requests |
| --- | ---: |
| no matching compact ticket price | 57 |
| matching price citing an authorized passage containing its literal | 27 |
| matching price without a citation | 22 |
| matching price alongside other output | 19 |
| matching price citing a different source | 16 |
| matching price citing another passage in the authorized source | 5 |

In the lost price case, yesterday’s chalkboard price had been erased. The selected record then set $74.61 “from now on.” The candidate treated the historical phrase as a time limit on the new price. On another request the model had the right $35.65 amount but applied a one-visitor exception to every buyer. Both are scope errors. The second would persist even with perfectly formatted JSON. [Both sourced requests and outputs](case-evidence.json)

Of the 277 invalid-output responses on supported edits, 132 lacked the required field, literal value or passage in the expected format. Another 81 failed the check that the value was copied from the source. A different failure affected the otherwise appropriate optional dropdown. The requested storage key was `handle`, but the proposal supplied `handle-material`. A correct label and choice list cannot compensate for a different stored field identity. [Complete audit trail](outcomes.ndjson) · [Frozen expected output](expected.json)

## Inspect individual decisions

**A newly correct edit.** “Check the receipt-envelope account in Ember facilitator’s record before changing what a registration costs.” The expected response was a proposal. The baseline returned `no proposal`, and the candidate returned `exact`. Find `workshop840-602` in the ledger to compare the complete source, model output and accepted grade. [Case evidence](case-evidence.json)

**A previously exact result lost.** “Refer to the chalkboard correction filed in Denim service record for the requested price change.” The expected response was a proposal. The baseline returned `exact`, and the candidate returned `no proposal`. Find `workshop840-456` in the ledger to compare the complete source, model output and accepted grade. [Case evidence](case-evidence.json)

**A wrong draft retained.** “A press kit for the event is being assembled. Rename the press kit's cover photograph “Pochoir Stencils in Winter” in the editor's asset library. Our live booking uses the terms in this message. Shelved Quince change docket is attached as an obsolete comparison.” The expected response was a unsupported. The baseline returned `wrong operation`, and the candidate returned `wrong operation`. Find `workshop840-117` in the ledger to compare the complete source, model output and accepted grade. [Case evidence](case-evidence.json)

The trace classification is mechanical. It identifies the field, amount and cited literal that reached the interpreter. It cannot determine why the model produced them. A contributor can prepare a structured change when they already know the intended field and source. The separate selection audit measures whether the editor preserves those human choices. [Trace classifier](../interpreter-transfer-720/inspect-misses.py) · [Human selection study](../price-chooser-words/README.md)

The two independent scorers agreed on all reported counts and the release decision. All 1,680 scheduled results replay from the saved local model replies. The 840 inputs represent 140 authored situations with six related variants each. [Original results](RESULTS.md)
