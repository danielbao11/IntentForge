import test from "node:test";
import assert from "node:assert/strict";
import { groundedPriceSelection } from "../server/grounded-price-selection.ts";
import { reviewPriceIntent } from "../server/price-intent.ts";

const request =
  "The organizer approved a single paid ticket price of USD 38.44. Please put that amount on the booking form.";
const value = 3844;
const tuple = { edits: [["priceCents", value]] };
const brief = {
  id: "brief",
  version: 1,
  text: "The accepted paid ticket costs $25.",
};
const original = { id: "original", version: 1, text: request };
const reading = reviewPriceIntent(
  request,
  [brief, original],
  2500,
  new Map(),
  true,
);
const proof = {
  cents: value,
  literal: "USD 38.44",
  sourceId: original.id,
  quote: request,
};
test("an omitted citation needs agreement between the native edit, price reader and contributor's literal USD amount", () => {
  assert.ok(reading && "evidence" in reading);
  assert.deepEqual(
    groundedPriceSelection(tuple, request, [brief, original], 2500, reading),
    proof,
  );
  for (const raw of [
    null,
    {},
    { edits: [["expenseCents", value]] },
    { edits: [["priceCents", "3844"]] },
    { edits: [["priceCents", 3845]] },
    { edits: [["priceCents", value, "P7"]] },
    { ...tuple, outside: "A second interpretation" },
    { edits: [...tuple.edits, ...tuple.edits] },
  ])
    assert.equal(
      groundedPriceSelection(raw, request, [brief, original], 2500, reading),
      undefined,
    );
  for (const stale of [
    { ...original, truncated: true },
    { ...original, text: "Set a ticket to USD 38.44." },
  ]) {
    assert.equal(
      groundedPriceSelection(tuple, request, [brief, stale], 2500, reading),
      undefined,
    );
  }
  assert.equal(
    groundedPriceSelection(
      tuple,
      request,
      [
        brief,
        { id: "memo", version: 1, text: "A second price source" },
        original,
      ],
      2500,
      reading,
    ),
    undefined,
  );
  assert.equal(
    groundedPriceSelection(tuple, request, [brief, original], value, reading),
    undefined,
  );
  assert.equal(
    groundedPriceSelection(tuple, request, [brief, original], 2500, {
      question: "Who is this price for?",
    }),
    undefined,
  );
});
test("even an apparent source-reader agreement cannot turn a conditional, scoped or withdrawn figure into the general fare", () => {
  for (const note of [
    "Only if the lease is signed.",
    "Put it on the t-shirt.",
    "It applies on Thursdays.",
    "That is for Franco and nobody else.",
    "The instruction is a quotation from the archived agenda.",
    "It covers a pair.",
    "Apply it to the staff ticket.",
    "It would be a sample screen.",
    "I'd like a translation of that sentence.",
    "Set the capacity to 38 as well.",
    "We were given a second price of USD 45.00.",
    "We're keeping the current ticket price unchanged for now.",
    "It is for one scholarship recipient.",
    "It's an example from the other workshop.",
  ]) {
    const text = "Set the ticket price to USD 38.44. " + note;
    const src = { ...original, text };
    assert.equal(
      groundedPriceSelection(tuple, text, [brief, src], 2500, {
        evidence: { ...proof, quote: request },
      }),
      undefined,
      note,
    );
  }
});

test("a price cannot be generalized from a named person, a season or a recurring day", () => {
  for (const tail of [
    "for Ari",
    "during the fall",
    "per ticket on Thursdays",
    "for each new registrant under eighteen",
  ]) {
    const text = "Set the general ticket price to USD 38.44 " + tail + ".";
    assert.equal(
      groundedPriceSelection(
        tuple,
        text,
        [brief, { ...original, text }],
        2500,
        { evidence: { ...proof, quote: text } },
      ),
      undefined,
    );
  }
});

test("a standing tariff and a quote for a specific person or booking require different decisions", () => {
  const select = (text: string) =>
    groundedPriceSelection(tuple, text, [brief, { ...original, text }], 2500, {
      evidence: { ...proof, quote: text },
    });
  for (const text of [
    "Set the next ticket to USD 38.44.",
    "Set this one paid booking to USD 38.44.",
    "Set the price for Sasha to USD 38.44.",
    "Set Oren's personal ticket price to USD 38.44.",
    "Set our first registration to USD 38.44.",
  ])
    assert.equal(select(text), undefined, text);
  const all =
    "Set the standard rate for all new tickets to USD 38.44 going forward.";
  assert.equal(select(all)?.cents, value);
});
