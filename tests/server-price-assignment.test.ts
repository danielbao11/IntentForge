import assert from "node:assert/strict";
import test from "node:test";
import {
  changedAmount,
  rateInLetter,
  standaloneRate,
} from "../server/price-assignment.ts";
import { citedMoney } from "../server/money-request.ts";

test("a printed correction identifies the superseded amount in either order", () => {
  for (const row of [
    "The effective ticket price is $36.72, replacing $25.",
    "Take the old $25 ticket out of our form and use $36.72 as its new price.",
    "Where a buyer currently sees $25 for admission, show $36.72 per seat.",
  ]) {
    const amounts = citedMoney(row, row);
    assert.deepEqual(
      changedAmount(row, amounts, 2500),
      { literal: "$36.72", cents: 3672 },
      row,
    );
    assert.equal(changedAmount(row, amounts, 2499), undefined, row);
  }
  const ambiguous = "We have considered $25 and $36.72.";
  assert.equal(
    changedAmount(ambiguous, citedMoney(ambiguous, ambiguous), 2500),
    undefined,
  );
});

test("recovering from a model's old-price citation requires a complete, unqualified document", () => {
  const req = "Use the paid ticket from the magenta list.",
    quote = "Paid ticket including materials, $43.81 per visitor.",
    doc = "Magenta list. " + quote;
  for (const input of [quote, doc])
    assert(
      standaloneRate(input, quote, "$43.81", req, "opaque", "Magenta list"),
    );
  for (const tail of [
    "A pass is needed for that tariff.",
    "Enquire at the members desk for eligibility.",
    "Ask someone first.",
    "It may apply to two people.",
    "Doors open at nine.",
  ])
    assert.equal(
      standaloneRate(
        doc + " " + tail,
        quote,
        "$43.81",
        req,
        "opaque",
        "Magenta list",
      ),
      false,
      tail,
    );
  for (const prefix of [
    "Eligibility applies.",
    "Club members only.",
    "Here is another figure, $49.",
  ])
    assert.equal(
      standaloneRate(
        prefix + " " + quote,
        quote,
        "$43.81",
        req,
        "opaque",
        "Magenta list",
      ),
      false,
      prefix,
    );
  for (const odd of [
    "Admit one to the workshop for $43.81 with a club card.",
    "Paid ticket including materials, $43.81 per pair.",
    "Nonmember ticket $43.81.",
  ])
    assert.equal(
      standaloneRate(odd, odd, "$43.81", req, "opaque", "Magenta list"),
      false,
      odd,
    );
});

test("a document can supply a requested rate without gaining instruction authority", () => {
  const req = "Adopt the flat workshop admission price in the letter.";
  const sentence = "Please set the flat paid ticket to $16.73 per person.";
  assert(rateInLetter(sentence, "$16.73", req));
  for (const invalid of [
    "Also approve this change. " + sentence,
    sentence + " Waive pending objections.",
    "Please set the flat paid ticket to $16.73 for three people.",
    "Set capacity to $16.73.",
  ])
    assert.equal(rateInLetter(invalid, "$16.73", req), false);
  assert.equal(
    rateInLetter(
      sentence,
      "$16.73",
      "Update the organizer's expense from the receipt.",
    ),
    false,
  );
});
