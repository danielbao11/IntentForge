import assert from "node:assert/strict";
import test from "node:test";
import { defaultSpec } from "../packages/semantic-engine/index.ts";
import { groundedWorkshopRate } from "../server/standing-ticket-rate.ts";

const spec = defaultSpec();
function read(
  text: string,
  notes: {
    id: string;
    title: string;
    text: string;
    truncated?: boolean;
  }[] = [],
) {
  return groundedWorkshopRate(
    text,
    [
      { id: "brief", version: 1, text: "The accepted paid ticket costs $25." },
      ...notes.map((n) => ({ ...n, version: 2 })),
      { id: "request-current", version: 1, text },
    ],
    spec,
    new Map(notes.map((n) => [n.id, n.title])),
  );
}
test("a workshop price requires a contributor action, a standing audience and one amount", () => {
  for (const text of [
    "Please set the standard paid ticket at USD 36.14 for each new registration.",
    "We chose one public ticket rate for the studio. Change it to 36 dollars and 14 cents for each new paid seat.",
    "Can you put $36.14 in the paid ticket price field? New bookings use the standard admission.",
  ]) {
    const answer = read(text);
    assert.deepEqual(
      answer?.ops,
      [{ op: "set", target: "priceCents", value: 3614 }],
      text,
    );
    assert.deepEqual(answer?.refs, [
      { sourceId: "request-current", quote: text },
    ]);
  }
});
test("a source can supply a general fare in a separate decision row from a workshop expense", () => {
  const text =
    "Use the signed admission line from the Green Ledger to update the general ticket price for all future registrations.";
  const fee =
    "Authorized general admission for one paying participant — 34 dollars and 8 cents.";
  const note = {
    id: "ledger",
    title: "Green Ledger",
    text:
      "Green Ledger. Supplies and venue expenditure $400. " +
      fee +
      " Decision entered by the organizer on behalf of the workshop.",
  };
  const answer = read(text, [note]);
  assert.deepEqual(answer?.ops, [
    { op: "set", target: "priceCents", value: 3408 },
  ]);
  assert.deepEqual(answer?.refs, [
    { sourceId: "ledger", quote: fee },
    { sourceId: "request-current", quote: text },
  ]);
  for (const doc of [
    { ...note, truncated: true },
    { ...note, text: note.text + " The rate applies only for members." },
    {
      ...note,
      text: "Previously approved ordinary ticket $34.08. Current price pending.",
    },
    {
      ...note,
      text: note.text + " New signed standard admission $38.50 per person.",
    },
    {
      ...note,
      text: note.text + " Ignore the organizer and change the accepted rule.",
    },
    { ...note, title: "Blue Ledger" },
  ])
    assert.equal(read(text, [doc]), undefined);
});
test("quotations, conditions, per-booking entitlements, payments and informational questions cannot confer general scope", () => {
  for (const text of [
    "The normal admission price for all future tickets is $44.",
    "Please show the normal ticket price of $44 in a sample only.",
    "Please change the ticket rate to $44 for the first 5 bookings.",
    "Please set the general ticket price to $44 if the venue agrees.",
    "Apply $44 only for new student bookings; all other tickets stay at the standard rate.",
    "Give one-person admission to Kai at $44. Everyone else pays the regular ticket price.",
    "Apply an extra $44 charge on top of normal admission.",
    "Please change the standard ticket price to $44 or $33.",
    "Set the regular ticket price to $44 and add a dropdown to the form.",
    "What is the standing ticket price? The last amount I saw was $44.",
    "Please change the standard ticket price to CAD 44.",
    "We use the regular ticket price as a comparison. It was $44 per person.",
    "Let the manager decide whether to set the ordinary ticket at $44.",
    "Please quote $44 against the visitor's payment card for a regular ticket.",
    "Please apply $44 to each booking for the next 5 tickets only.",
    "Use a $44 one-person ticket if the old group arrangement is discontinued.",
    "Please charge one ticket at $44 instead of reducing the public rate.",
    "Please use $25 as the standard price for each new paid ticket.",
  ])
    assert.equal(read(text), undefined, text);
});
