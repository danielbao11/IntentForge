import assert from "node:assert/strict";
import test from "node:test";
import { priceScopeClarification } from "../server/price-scope-review.ts";

const amount = 3771;
const note = "request-review";
test("a shortened document citation keeps the product qualification in the original passage", () => {
  const request = "Use the rate on the booking sheet.";
  const decide = (text: string, quote: string) =>
    priceScopeClarification(
      request,
      amount,
      [{ sourceId: "memo", quote }],
      [
        { id: "memo", text },
        { id: note, text: request },
      ],
    );
  assert.ok(
    decide(
      "The price is $37.71. That amount is for the staff ticket.",
      "The price is $37.71.",
    ),
  );
  assert.ok(
    decide("Staff-only rate. Tickets cost $37.71.", "Tickets cost $37.71."),
  );
  assert.ok(decide("This ticket costs $37.71 for the staff ticket.", "$37.71"));
  assert.equal(
    decide(
      "The old rate was $37.71 for the staff ticket. Every future paid attendee pays $37.71.",
      "Every future paid attendee pays $37.71.",
    ),
    undefined,
  );
});
function check(request: string, quote = request, document = false) {
  const sourceId = document ? "memo" : note;
  return priceScopeClarification(
    request,
    amount,
    [{ sourceId, quote }],
    [
      ...(document ? [{ id: "memo", text: quote }] : []),
      { id: note, text: request },
    ],
  );
}

test("a matching price on a restricted product cannot establish the workshop's public individual rate", () => {
  for (const request of [
    "Set the regular ticket price to $37.71 for one scholarship recipient.",
    "The ticket quote is USD 37.71 for a two-person pass.",
    "Use $37.71 for the staff ticket.",
    "Set the ticket to $37.71 on already issued tickets.",
    "Set the ticket price to $37.71. The price includes two seats.",
    "Previous meeting minutes: set the ticket price to $37.71.",
    "Set the ticket price to $37.71. Keep the current price.",
  ])
    assert.ok(check(request), request);
  assert.ok(
    check(
      "Use the price in the staffing memo.",
      "Admission is $37.71 for the staff ticket.",
      true,
    ),
  );
});

test("the scope check distinguishes author adoption, existing bookings and unrelated evidence", () => {
  for (const request of [
    "The staff approved a new public ticket price of $37.71.",
    "Set the ticket price to $37.71. Keep the existing price for earlier bookings.",
    "Previous meeting minutes: individual tickets cost $37.71. Adopt that price for every new paid registration.",
    "The member fee was $19. Set the public ticket price to $37.71.",
  ])
    assert.equal(check(request), undefined, request);
  assert.equal(
    priceScopeClarification(
      "Set the public ticket price to $37.71.",
      amount,
      [{ sourceId: note, quote: "Set the public ticket price to $37.71." }],
      [
        { id: note, text: "Set the public ticket price to $37.71." },
        { id: "memo", text: "$37.71 for the staff ticket." },
      ],
    ),
    undefined,
  );
});
