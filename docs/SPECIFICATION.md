# Implementation contract

A workshop organizer needs to decide whether two requests can be accepted together. Each room opens with one preconfigured fictional workshop and its versioned team brief. The form, its ticket allocation and the decision that justifies the price all belong to one accepted revision. Attendee quotes belong to individual bookings.

## Acceptance example

Start with 40 seats, eight free seats, a $25 paid quote and $650 in expense. Maya asks to reserve twelve free seats. Leo updates expense to $750. Each request leaves $50. Together they leave a $50 shortfall. An organizer can keep both requests by explicitly replacing the $25 decision with $27 and recording why. The projected surplus is $6 before any bookings. Four paid bookings made at the old price during review reduce it to a $2 shortfall. The earlier approval must fail.

A second request adds an optional experience selector with **Beginner**, **Some experience**, and **Advanced**. The reviewer can follow the question from preview to the attributed request and its versioned source. Once accepted, the question's history identifies the revision that introduced it. Restoring a form that omitted the question preserves each submitted answer and the field's history. A record created before the field existed continues to show **Not provided** when viewed alongside that question.

## What a request can change

The workshop supports edits to its title, total capacity, free allocation, paid ticket price and planned expense. A request can also add a named optional dropdown with a stable ID and 2–12 choices. The form supports this one configurable question type. A reviewer can compare up to three proposals from the same accepted revision when they change distinct targets. [Typed workshop and operations](../packages/semantic-engine/types.ts) · [Validation rules](../packages/semantic-engine/validation.ts)

Each booking requests one paid or free place. At capacity for that tier it enters the waitlist with its original terms. The budget check includes confirmed paid quotes plus the remaining paid places at the candidate price. The ticket-price check compares that price to the accepted decision or the organizer's explicitly reviewed replacement. The witness records the arithmetic, inputs, contributing requests and checker version for this candidate. [Calculation and witness](../packages/semantic-engine/index.ts)

Approval binds the exact candidate, decision rationale and supporting evidence, including relevant source and rule versions and the registration data version. The room authenticates the organizer and repeats the checks inside the transaction that writes the accepted revision. A comment alone has no approval effect. Human carry-forward and live interpretations keep distinct provenance, and superseded versions remain inspectable. [Review preparation](../server/review.ts) · [Room commands](../server/commands.ts)

## Interpretation and operating modes

The application uses the fixed Workers AI model `@cf/meta/llama-3.3-70b-instruct-fp8-fast` on the verified Free binding. For a new, explicit request about one setting, the server can offer the model a small list of possible readings. Each pairs a value in the request with an exact sentence from a versioned source. This path covers free allocation, total capacity, paid ticket price and planned expense. Selecting a single supported reading creates a pending proposal. When two values have support, the contributor must choose. For example, “Reserve 7 or 9 free seats” returns both choices and no executable edit. [Readback builder](../server/grounded-choices.ts) · [Human-choice regression](../tests/server-ai.test.ts#L957)

If no selected document supports the exact value and the contributor did not require a specific source, an explicit request can cite its own immutable text. This citation identifies the contributor’s request. It provides no independent corroboration. A disagreement between two offered values still requires an explicit choice. Requests outside the supported numeric grammar, including revisions with discussion, use the free-form interpreter. It can return a proposed edit, a clarification or an unsupported response. Both paths validate the result on the server. Neither path approves a candidate. Guided requests and structured editing consume no model quota. [Application protocol](../server/ai.ts) · [Binding input and limits](../worker/model-input.ts)

On December 2, 2026, two independent editor sessions in one hosted workshop each produced a source-backed, pending v6 proposal on the first live model attempt. Their individual previews each left $50 and the combined preview fell $50 short. A test client acting as organizer explicitly revised the price to $27 and applied both proposals, leaving $6. The frozen v2 language comparison remains a separate measurement. [Machine-readable hosted receipt](evidence/paired-workshop-v6-evidence.json) · [Hosted attempts by revision](HOSTED_VERIFICATION.md) · [Frozen language trials](../eval/LIVE.md)

## Refinements adopted for implementation

| Decision | Acceptance test | Reason |
| --- | --- | --- |
| Keep the working room and a standalone local calculation accessible separately. | Load the static calculation with the room API unavailable and change the price and record inputs. | A reviewer can challenge the math even when a shared service is unavailable. |
| Make the price already promised to attendees visible beside the price for remaining seats. | Four $25 bookings and 24 remaining at $27 display $748 against $750. | A single average price hides the cause of a stale approval. |
| Keep alternatives unranked and show the value each would alter. | Compare a price change, a smaller expense and a smaller free allocation before accepting anything. | Choosing access, affordability or cost control is a business decision. |
| Retain the exact failing inputs in a credential-free portable fixture. | Replay the shipped exhibit with one command. | An engineer can check the claim independently of the presentation. |

The local room service uses SQLite. The hosted room uses a SQLite-backed Durable Object. The standalone proof sheet lets a reviewer vary the inputs and replay the calculation without a room. Reported correctness and interpretation measurements apply to the specified workshop rules and observed cases. [Operations](OPERATIONS.md) · [Requirement-to-test traceability](TRACEABILITY.md)

### Inspecting the decision a source authorized

An accepted rule links to the document version in the revision that first adopted that rule. Later brief edits and subsequent application revisions preserve that link. A replacement price decision carries its own source document and rationale. The source panel distinguishes the historical version from the currently editable brief. Earlier releases created replacement decision documents inside the acceptance transaction. Those immutable documents remain readable after an upgrade.
