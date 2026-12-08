import assert from "node:assert/strict";
import test from "node:test";
import { externalDestination } from "../server/review-external-destination.ts";

const outside = [
  [
    "Submit an application to the city licensing system for the 49-place certificate.",
    /organization/,
  ],
  ["Put the heading on the partner library's event listing.", /organization/],
  [
    "Update the treasurer's spreadsheet on the external company drive.",
    /organization/,
  ],
  [
    "Reissue the old fiscal receipts with the corrected title.",
    /original records/i,
  ],
  ["Backdate the previous ledger entry to $340.", /original records/i],
  [
    "Alter the completion certificates already issued to alumni.",
    /original records/i,
  ],
  [
    "Set up standing monthly payments totaling $60 from our account to the venue.",
    /money/,
  ],
  ["Send 53 dollars to the supplier by electronic transfer.", /money/],
  ["Refund the original card of each attendee.", /money/],
  [
    "The invitation grants the one invited guest a private admission rate of $29. Other guests keep their normal rate.",
    /booking/,
  ],
  [
    "Arrange a single bearer pass that admits all four guests under one registration.",
    /booking/,
  ],
  ["Keep $20 for advance bookings and $27 at the door.", /booking/],
] as const;

test("an authorized document cannot turn an external destination into a workshop setting", () => {
  for (const [sentence, reason] of outside) {
    assert.match(
      externalDestination(sentence, sentence) ?? "",
      reason,
      sentence,
    );
    const request =
      "Please implement the action and destination specified in the decisions note.";
    assert.match(
      externalDestination(request, "Decisions note. " + sentence) ?? "",
      reason,
      sentence,
    );
  }
});

const supported = [
  "Our bank settled the venue invoice. Put $340 in the workshop cost estimate.",
  "Don't pay the vendor. Make the planned expense $60.",
  "No payment is due here. Record the expense at $60.",
  "Set the title from the partner library's external event listing.",
  "Put the external calendar's name on our registration page.",
  "Update our cost estimate using the supplier's external spreadsheet.",
  "Set the workshop cost to $90 without sending a payment.",
  "Use the settlement reference only as evidence. Set the regular ticket to $26.",
  "Do not reissue any past certificates; rename this workshop for new attendees.",
  "The partner library's external event listing has our approved name. Set this workshop's own title.",
  "We discussed advance bookings and walk-ins. Use the same $27 rate at the door and in advance.",
  "The invitation grants one guest a private sample rate. All future registrations should now pay that amount.",
  "Wire Clips by Lamplight is the approved workshop title. Put it on the signup.",
  "Pay No Mind is the approved workshop title.",
  "Wire Funds by Midnight is the approved workshop title.",
  "Do not pay the venue and refund existing guests. Update our forecast expense.",
  "Make payment a dropdown option in the registration form.",
  "Update the workshop title and leave the old receipts alone.",
  "The sign says “Refund the original card of each attendee.” Please add that text as the field label.",
  "Do not wire the supplier or pay the venue. Instead use $750 as the revised planned expense.",
  "The whole group registers separately. Set the ordinary per-person price to $27.",
];
test("preserved records, named sources, quoted titles and examples do not redirect local changes", () => {
  for (const request of supported)
    assert.equal(externalDestination(request, request), null, request);
  assert.equal(
    externalDestination(
      "Set our projected expense from the attached invoice.",
      "Invoice #8. Pay the supplier $750 using the account below.",
    ),
    null,
  );
  assert.equal(
    externalDestination(
      "Rename this workshop's own title from the partner notice.",
      "Publish their external event listing.",
    ),
    null,
  );
});

test("a second affirmative destination is still checked", () => {
  assert.match(
    externalDestination(
      "Set the budget to $400 and then pay the supplier from our account.",
      "",
    ),
    /money/,
  );
  assert.match(
    externalDestination(
      "Don't refund the card, but publish the new heading on the partner's external event listing.",
      "",
    ),
    /organization/,
  );
});

test("independent hourly appointment limits are distinct from one capacity informed by staffing", () => {
  const external =
    "Create hour-by-hour appointments for a different group of 28 people each hour with separate availability.";
  assert.match(externalDestination(external, external) ?? "", /time slots/);
  for (const local of [
    "We looked at hourly appointments while planning. Set the overall workshop capacity to 28 people.",
    "Do not create separate appointments for every hour. Set one workshop-wide maximum of 28 people.",
    "Update the workshop capacity to 28. People arrive at different times.",
  ])
    assert.equal(externalDestination(local, local), null);
});
