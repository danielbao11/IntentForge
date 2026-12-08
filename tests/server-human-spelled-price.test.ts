import test from "node:test";
import assert from "node:assert/strict";
import {
  humanPriceChoices,
  humanTicketUnit,
} from "../packages/semantic-engine/human-price.ts";
import { quotedPriceChoices } from "../packages/semantic-engine/quoted-usd.ts";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi } from "./authority-client.ts";

test("a contributor selects an entire spelled dollar price and its complete cents", () => {
  const cases: Array<[string, number]> = [
    ["six dollars", 600],
    ["nineteen dollars even", 1900],
    ["thirty one dollars and zero cents", 3100],
    ["ninety-nine dollars and ninety-nine cents", 9999],
    ["zero dollars and one cent", 1],
    ["Twenty US dollars and seventeen US cents", 2017],
    ["twenty-two dollars and one cents", 2201],
    ["37 dollars even", 3700],
    ["zero dollars", 0],
  ];
  for (const [literal, cents] of cases) {
    const quote = "Quote " + literal + " per new paid place.";
    assert.deepEqual(
      humanPriceChoices(quote),
      [{ literal, cents, quote }],
      literal,
    );
  }
  const grouped =
    "Household admission is fifty-three dollars and fourteen cents.";
  assert.equal(humanTicketUnit(grouped, grouped, 5314), "group");
  const separate =
    "A ticket is forty dollars. A return visit costs five dollars.";
  assert.deepEqual(
    humanPriceChoices(separate).map((x) => x.cents),
    [4000, 500],
  );
  assert.deepEqual(
    quotedPriceChoices("fifty-three dollars and fourteen cents"),
    [],
  );
  assert.equal(
    humanPriceChoices("37 dollars even if supplies change.")[0].literal,
    "37 dollars",
  );
});

test("a partial, fractional, unbounded or foreign spelled price has no selectable suffix", () => {
  for (const quote of [
    "three hundred and fifteen dollars",
    "one thousand fifty-seven dollars",
    "twenty dollars and one hundred cents",
    "one point zero five dollars",
    "two and a half dollars",
    "twenty dollars and a half",
    "three quarters of twenty dollars",
    "twenty dollars and forty centimes",
    "twenty dollars and .735 cents",
    "twenty dollars and six tenths",
    "seventy dollars and twenty cents plus another fractional cent",
    "minus five dollars and seventeen cents",
    "-thirty dollars",
    "(twenty dollars)",
    "twenty-three dollars JMD",
    "JMD: thirteen dollars",
    "thirteen dollars (JPY)",
    "between twenty and thirty dollars",
    "twenty dollars to forty dollars",
    "ninety dollars plus two cents",
    "fourteen dollars and 3 cents",
    "one hundred point five dollars",
    "thirty dollars and -five cents",
    "fifty dollars and twelve cents per Canadian dollar",
  ])
    assert.deepEqual(humanPriceChoices(quote), [], quote);
});

test("the server pins the chosen form, accepts an older even-price label, and requires the group-rate decision", async () => {
  const store = createLocalStore();
  try {
    const api = createApi(createApp(store));
    const owner = (await api("/api/rooms", {})).body;
    const room = (route: string, data?: Record<string, unknown>) =>
      api("/api/rooms/" + owner.roomId + "/" + route, data, owner);
    function payload(request: string, literal: string) {
      return {
        request,
        baseHead: 1,
        sourceVersions: { brief: 1 },
        sourceIds: ["brief"],
        sourceId: "@request",
        quote: request,
        literal,
      };
    }
    const full = "Pair admission is sixty-four dollars and nine cents.";
    const body = payload(full, "sixty-four dollars and nine cents");
    assert.equal(
      (await room("confirmprice", body)).body.error.code,
      "review_ticket_unit",
    );
    assert.equal(
      (
        await room("confirmprice", {
          ...body,
          literal: "sixty-four dollars",
          assignIndividualRate: true,
        })
      ).body.error.code,
      "unquoted_price",
    );
    const first = await room("confirmprice", {
      ...body,
      assignIndividualRate: true,
    });
    assert.equal(first.status, 200);
    const phrase = "Charge 51 dollars even for each paid seat.";
    const older = await room("confirmprice", payload(phrase, "51 dollars"));
    assert.equal(older.status, 200);
    const state = (await room("state")).body;
    const chosen = state.proposals.find(
      (p: { id: string }) => p.id === first.body.proposalId,
    );
    assert.deepEqual(chosen.ops, [
      { op: "set", target: "priceCents", value: 6409 },
    ]);
    assert.equal(chosen.status, "pending");
    assert.equal(chosen.priceConfirmation.literal, body.literal);
    assert.equal(chosen.anchors[0].quote, full);
    assert.equal(state.spec.priceCents, 2500);
    assert.equal(state.head, 1);
  } finally {
    store.close();
  }
});
