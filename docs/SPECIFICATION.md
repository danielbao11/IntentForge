# Implementation contract

A workshop organizer needs to decide whether two requests can be accepted together. The form, its ticket allocation and the decision that justifies the price all belong to one accepted revision. Attendee quotes belong to individual bookings.

## Acceptance example

Start with 40 seats, eight free seats, a $25 paid quote and $650 in expense. Maya asks to reserve twelve free seats. Leo updates expense to $750. Each request leaves $50. Together they leave a $50 shortfall. An organizer can keep both requests by explicitly replacing the $25 decision with $27 and recording why. The projected surplus is $6 before any bookings. Four paid bookings made at the old price during review reduce it to a $2 shortfall. The earlier approval must fail.

A second request adds an optional experience selector. Submitted values must survive a reload. A record created before the new field must continue to show that no answer was provided.

## Refinements adopted for implementation

| Decision | Acceptance test | Reason |
| --- | --- | --- |
| Keep the working room and a standalone local calculation accessible separately. | Load the static calculation with the room API unavailable and change the price and record inputs. | A reviewer can challenge the math even when a shared service is unavailable. |
| Make the price already promised to attendees visible beside the price for remaining seats. | Four $25 bookings and 24 remaining at $27 display $748 against $750. | A single average price hides the cause of a stale approval. |
| Keep alternatives unranked and show the value each would alter. | Compare a price change, a smaller expense and a smaller free allocation before accepting anything. | Choosing access, affordability or cost control is a business decision. |
| Retain the exact failing inputs in a credential-free portable fixture. | Replay the shipped exhibit with one command. | An engineer can check the claim independently of the presentation. |

Scope covers bounded changes to a fictional workshop. The initial operating mode is local shared SQLite with guided proposals. Cloud deployment, quotas consumed, live interpretation accuracy and independent human review each require their own evidence.
