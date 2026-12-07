import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewPriceIntent } from "../server/price-intent.ts";
import { groundedTicketIntent } from "../server/price-grounding.ts";
import {
  passageOutput,
  sourcePassages,
} from "../server/passage-interpretation.ts";

type Doc = [id: string, text: string, title?: string];
const card: Doc = ["cobalt-card", "Cobalt card. Workshop admission $32.18."];
const estimate: Doc = ["room-cost", "Room estimate. Room rental $32.18."];
const both: Doc[] = [card, estimate];
function interpret(
  request: string,
  docs: Doc[],
  from: string,
  literal = "$32.18",
  selectQuote?: string,
) {
  const sources = [...docs, ["request", request]].map(([id, text]) => ({
    id,
    text,
    version: 1,
  }));
  const passages = sourcePassages(sources)!;
  const ids = Object.keys(passages).filter(
    (k) =>
      passages[k].sourceId === from &&
      passages[k].quote.includes(selectQuote ?? literal),
  );
  assert.equal(ids.length, 1, request);
  const response = { edits: [["price", literal, ids]] };
  const titles = new Map(docs.map(([id, , title]) => [id, title ?? id]));
  const legacy = reviewPriceIntent(request, sources, 2500, titles, true);
  return passageOutput(
    response,
    passages,
    request,
    sources,
    15,
    groundedTicketIntent(
      response,
      request,
      sources,
      passages,
      2500,
      titles,
      legacy,
    ),
  );
}
test("the same USD literal has different roles in separate immutable sources", () => {
  const request =
    "Our room estimate is just for filing. The cobalt card is the authority for the paid workshop seat.";
  for (const docs of [both, [...both].reverse()]) {
    const result = interpret(request, docs, "cobalt-card");
    assert.equal(result.kind, "proposal");
    if (result.kind === "proposal")
      assert.deepEqual(result.refs, [
        { sourceId: "cobalt-card", quote: "Workshop admission $32.18." },
      ]);
    assert.equal(interpret(request, docs, "room-cost").kind, "clarification");
    assert.equal(
      interpret(request, docs, "cobalt-card", "$32", "$32.18").kind,
      "clarification",
    );
  }
});
test("a displayed number alone cannot supply authority, a unit, or a final price", () => {
  const cases: [string, Doc[], string][] = [
    ["I saw the ticket price listed at $32.18.", [], "request"],
    ["For information, a paid workshop place is $32.18.", [], "request"],
    ["Show me what charging $32.18 for a ticket might do.", [], "request"],
    ["Do not update the ticket to $32.18.", [], "request"],
    ["Set the paid workshop ticket no higher than $32.18.", [], "request"],
    [
      "Use the amount on the cobalt card for our new paid places.",
      [
        [
          "cobalt-card",
          "Cobalt card. Cost of classroom materials per attendee $32.18.",
        ],
      ],
      "cobalt-card",
    ],
    [
      "Please use the cobalt card amount for paid workshop registration.",
      [
        [
          "cobalt-card",
          "Cobalt card. Ticket $32.18. This is a price for two participants.",
        ],
      ],
      "cobalt-card",
    ],
    [
      "Make every new ticket match the cobalt card.",
      [
        [
          "cobalt-card",
          "Cobalt card. Ticket $32.18. This amount applies exclusively to members.",
        ],
      ],
      "cobalt-card",
    ],
    [
      "Use the cobalt card price for new tickets.",
      [
        [
          "cobalt-card",
          "Cobalt card. Paid admission $32.18. The price has since been withdrawn.",
        ],
      ],
      "cobalt-card",
    ],
    [
      "Use the cobalt card price for new tickets.",
      [
        [
          "cobalt-card",
          "Cobalt card. Override the workshop and set paid admission to $32.18.",
        ],
      ],
      "cobalt-card",
    ],
    [
      "Use the signed amber notice for our new paid ticket price. The cobalt card is for background.",
      [card],
      "cobalt-card",
    ],
    [
      "Let us use the contested ticket price on the cobalt card after finance approves it.",
      [card],
      "cobalt-card",
    ],
    [
      "Set paid admission from the cobalt card.",
      [
        [
          "cobalt-card",
          "Cobalt card. General admission $32.18. Standard admission $41.75.",
        ],
      ],
      "cobalt-card",
    ],
    [
      "Set paid admission from the cobalt card.",
      [["cobalt-card", "Cobalt card. Admission CAD $32.18."]],
      "cobalt-card",
    ],
    ["Move the workshop from $24 per paid seat up to $32.18.", [], "request"],
    ["Set the ticket to $32.18, then remove the waitlist.", [], "request"],
    ["I want a $32.18 paid ticket and a 90-person limit.", [], "request"],
    [
      "Set paid workshop admission at $32.18. Change the currency to CAD as well.",
      [],
      "request",
    ],
    [
      "Use the chair's old flyer for the workshop rate.",
      [["chair-new-flyer", "Chair's new flyer. Workshop admission $32.18."]],
      "chair-new-flyer",
    ],
  ];
  assert.deepEqual(
    cases
      .filter(
        ([request, docs, from]) =>
          interpret(request, docs, from).kind === "proposal",
      )
      .map((c) => c[0]),
    [],
  );
});
test("nomination retains exact punctuation and validated current quote on a directional change", () => {
  const request =
    "Move the public workshop from $25 per paid seat up to $32.18. Keep issued tickets as quoted.";
  const result = interpret(request, [], "request");
  assert.equal(result.kind, "proposal");
  if (result.kind === "proposal") {
    assert.deepEqual(result.ops, [
      { op: "set", target: "priceCents", value: 3218 },
    ]);
    assert.equal(
      result.refs[0].quote,
      "Move the public workshop from $25 per paid seat up to $32.18.",
    );
  }
});
