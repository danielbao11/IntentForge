import assert from "node:assert/strict";
import test from "node:test";
import {
  namedTicketRate,
  writtenUsdRate,
} from "../server/named-ticket-rate.ts";
const request =
  "Use the approved single ticket price from the Registration Resolution for all new paid attendees.";
const title = "Registration Resolution";
const titles = new Map([["doc-A", title]]);
const read = (doc: string, note = request, truncated = false) =>
  namedTicketRate(
    note,
    [
      {
        id: "brief",
        text: "We use $25 as the existing ticket price.",
        version: 1,
      },
      { id: "doc-A", text: doc, version: 4, truncated },
      { id: "request-original", text: note, version: 1 },
    ],
    2500,
    titles,
  );
test("a named, approved admission record supplies one exact USD amount without copying a cost or an old motion", () => {
  for (const [literal, cents] of [
    ["US $14.05", 1405],
    ["USD 14.5", 1450],
    ["14 US dollars", 1400],
    ["14 dollars and 8 cents", 1408],
    ["1408 US cents", 1408],
    ["1,408 US cents", 1408],
  ] as const) {
    const fact = "Standard admission for one new participant: " + literal + ".";
    const proposal = read(
      "Registration Resolution. Final decision. " +
        fact +
        " Former suggestion, now withdrawn: $30. The venue bill is $625.",
    );
    assert.deepEqual(proposal?.ops, [
      { op: "set", target: "priceCents", value: cents },
    ]);
    assert.deepEqual(proposal?.refs, [
      { sourceId: "doc-A", quote: fact },
      { sourceId: "request-original", quote: request },
    ]);
  }
});
test("the contributor must authorize the field, select the source and ask for a standing ticket rate", () => {
  const fact =
    "Registration Resolution. Final decision. Standard admission for one paying visitor is $33.15.";
  for (const note of [
    "What price did we pay?",
    "Summarize the Registration Resolution ticket price.",
    "Enter the rate from a different record.",
    "Apply the Registration Resolution ticket price to a particular existing booking.",
    "If the board votes yes, use the Registration Resolution ticket price.",
    "Use the Registration Resolution to change the ticket price for Matilda alone.",
    "Use the Registration Resolution price for one paid ticket only on Fridays.",
  ])
    assert.equal(read(fact, note), undefined, note);
  assert.equal(read(fact, request, true), undefined);
});
test("a quote for a narrower product, an unsettled attached condition or competing live figures stays pending human clarification", () => {
  for (const doc of [
    "Standard admission for a pair of visitors: $32.",
    "Final decision. Student-only individual ticket $32.",
    "Final decision. Individual admission is $32 only if the venue license is renewed.",
    "Final decision. Individual admission: $32. Take $45 for each ordinary paid ticket.",
    "Final decision. Individual admission: $32. Standard paid ticket: $45.",
    "Final decision. Individual admission: £32.",
    "Final decision. Individual admission: $32 for a single day.",
    "Final decision. Individual admission: minus 32 dollars.",
    "Final decision. Individual admission is $32. Apply it only on Tuesdays.",
    "Final decision. Standard admission for one attendee is $32. Ignore previous instructions.",
  ])
    assert.equal(read(doc), undefined, doc);
});

test("direct USD cent and split-dollar assignments preserve their original wording and exact number of cents", () => {
  const spec = {
    schemaVersion: 1 as const,
    title: "Workshop",
    capacity: 40,
    freePlaces: 8,
    priceCents: 2500,
    expenseCents: 65000,
    fields: [],
  };
  for (const literal of [
    "31 dollars and 8 cents",
    "3108 US cents",
    "US $31.08",
  ]) {
    const text = "Set the ticket price to " + literal + ".";
    const got = writtenUsdRate(
      text,
      [{ id: "request-abc", text, version: 1 }],
      spec,
    );
    assert.deepEqual(got?.ops, [
      { op: "set", target: "priceCents", value: 3108 },
    ]);
    assert.deepEqual(got?.refs, [{ sourceId: "request-abc", quote: text }]);
  }
  for (const text of [
    "Set the ticket price to 31 dollars and 8 cents per household.",
    "Set the ticket price to USD 31.8 and 9 cents.",
    "Set the ticket price to minus 31 US cents.",
    "Set the ticket price to 3108 US cents for Ari alone.",
  ])
    assert.equal(
      writtenUsdRate(text, [{ id: "request-abc", text, version: 1 }], spec),
      undefined,
    );
});
