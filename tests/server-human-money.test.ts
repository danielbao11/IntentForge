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

test("human price selection reads complete USD units exactly at every cent boundary", () => {
  for (const dollars of [0, 1, 36, 999, 1000, 99999, 100000])
    for (let pennies = 0; pennies < 100; pennies++) {
      const cents = dollars * 100 + pennies;
      for (const literal of [
        `${dollars} dollars and ${pennies} cents`,
        `${cents.toLocaleString("en-US")} US cents`,
        `USD ${dollars}.${String(pennies).padStart(2, "0")}`,
        `US$${dollars.toLocaleString("en-US")}.${String(pennies).padStart(2, "0")}`,
      ]) {
        const quote = `Future price: ${literal}.`;
        assert.deepEqual(
          humanPriceChoices(quote),
          cents > 10000000 ? [] : [{ literal, cents, quote }],
          quote,
        );
      }
    }
  for (const literal of [
    "36 dollars and 14 cents",
    "$36 and 14 cents",
    "36 US dollars 14 cents",
    "3614 cents",
    "3,614 US cents",
    "USD 3,614 cents",
    "3,614 USD cents",
    "USD 36.14",
    "US$ 36.14",
  ])
    assert.equal(humanPriceChoices(literal)[0]?.cents, 3614, literal);
  for (const malformed of [
    "36.1 dollars and 14 cents",
    "36 dollars and 114 cents",
    "36 dollars and 1.4 cents",
    "36 dollars and fourteen cents",
    "36 dollars and -14 cents",
    "36 dollars and +14 cents",
    "36 dollars plus 14 cents",
    "36 euros and 14 cents",
    "$3..614",
    "USD 3 614 dollars",
    "$3,614 US cents",
    "36.14 USD cents",
    "$3-614",
    "3,61 US cents",
    "1.2 US cents",
    "-$36.14",
    "- 36 dollars and 14 cents",
    "negative 3614 US cents",
    "minus USD 36.14",
    "($36.14)",
    "CAD $36.14",
    "AUD 3614 cents",
    "€36.14",
    "£36 dollars and 14 cents",
    "36.140 dollars",
    "USD 36,14",
    "123456789012345678901234567890 dollars",
  ])
    assert.deepEqual(humanPriceChoices(malformed), [], malformed);
  const repeated = "36 dollars; price is 36 dollars and 14 cents; 36 dollars";
  assert.deepEqual(humanPriceChoices(repeated), [
    {
      literal: "36 dollars and 14 cents",
      cents: 3614,
      quote: "price is 36 dollars and 14 cents",
    },
  ]);
  const pair =
    "Household price 36 dollars and 14 cents and an individual ticket is 3,615 US cents.";
  assert.equal(humanTicketUnit(pair, pair, 3614), "group");
  assert.equal(humanTicketUnit(pair, pair, 3615), undefined);
  const companion =
    "One 36 dollars and 14 cents ticket admits the holder plus one companion.";
  assert.equal(humanTicketUnit(companion, companion, 3614), "group");
  // The frozen automatic model-evidence path retains its historical behavior.
  assert.equal(quotedPriceChoices("36 dollars and 14 cents")[0].cents, 3600);
});

test("authority recomputes complete human literals from the selected revision and preserves collective scope", async () => {
  const store = createLocalStore();
  try {
    const api = createApi(createApp(store));
    const owner = (await api("/api/rooms", {})).body;
    const room = (route: string, data?: Record<string, unknown>) =>
      api("/api/rooms/" + owner.roomId + "/" + route, data, owner);
    const request = "Set the new ticket price to 36 dollars and 14 cents.";
    const personal = {
      request,
      baseHead: 1,
      sourceVersions: { brief: 1 },
      sourceIds: ["brief"],
      sourceId: "@request",
      quote: request,
      literal: "36 dollars and 14 cents",
    };
    for (const data of [
      { ...personal, literal: "36 dollars" },
      { ...personal, quote: "36 dollars", literal: "36 dollars" },
      { ...personal, literal: "14 cents" },
      { ...personal, literal: "$36.14" },
      {
        ...personal,
        request: "Set the new ticket price to -36 dollars and 14 cents.",
        quote: "Set the new ticket price to -36 dollars and 14 cents.",
      },
    ])
      assert.equal(
        (await room("confirmprice", data)).body.error.code,
        "unquoted_price",
      );
    const a = await room("confirmprice", personal);
    assert.equal(a.status, 200);
    const quote = "Household price 3,615 US cents.";
    assert.equal(
      (
        await room("source", {
          id: "board",
          version: 0,
          title: "Admission sign",
          text: quote,
        })
      ).status,
      200,
    );
    const linked = {
      ...personal,
      request: "Use the price on the admission sign.",
      sourceId: "board",
      sourceIds: ["board"],
      sourceVersions: { brief: 1, board: 1 },
      quote,
      literal: "3,615 US cents",
    };
    assert.equal(
      (await room("confirmprice", linked)).body.error.code,
      "review_ticket_unit",
    );
    assert.equal(
      (
        await room("confirmprice", {
          ...linked,
          sourceVersions: { brief: 1, board: 0 },
          assignIndividualRate: true,
        })
      ).body.error.code,
      "stale_source",
    );
    const b = await room("confirmprice", {
      ...linked,
      assignIndividualRate: true,
    });
    assert.equal(b.status, 200);
    const state = (await room("state")).body;
    for (const [response, body, amount] of [
      [a, personal, 3614],
      [b, linked, 3615],
    ] as const) {
      const p = state.proposals.find(
        (x: { id: string }) => x.id === response.body.proposalId,
      );
      assert.deepEqual(p.ops, [
        { op: "set", target: "priceCents", value: amount },
      ]);
      assert.equal(p.priceConfirmation.literal, body.literal);
      assert.equal(p.anchors[0].quote, body.quote);
      assert.equal(p.mode, "structured");
      assert.equal(p.inference, undefined);
      assert.equal(p.status, "pending");
      if (body === linked) {
        assert.equal(p.anchors[0].sourceId, "board");
        assert.equal(p.priceConfirmation.assignedIndividualRateFrom, "group");
      } else assert.match(p.anchors[0].sourceId, /^request-/);
    }
    assert.equal(state.spec.priceCents, 2500);
  } finally {
    store.close();
  }
});

test("quoted USD selections never reinterpret part of a signed, fractional, locale-formatted or non-USD amount", async () => {
  const store = createLocalStore();
  try {
    const api = createApi(createApp(store));
    const owner = (await api("/api/rooms", {})).body;
    const room = (path: string, data?: Record<string, unknown>) =>
      api("/api/rooms/" + owner.roomId + "/" + path, data, owner);
    for (const [phrase, oldPartial] of [
      ["36 dollars, 14 cents", "36 dollars"],
      ["36 dollars & 14 cents", "14 cents"],
      ["36 dollars and 14¢", "36 dollars"],
      ["36 dollars plus 14¢", "36 dollars"],
      ["1/2 dollar", "2 dollar"],
      ["36 and 14/100 dollars", "100 dollars"],
      ["USD 1\u202f234.56", "USD 1"],
      ["USD 1\u00a0234.56", "USD 1"],
      ["USD 1'234.56", "USD 1"],
      ["1’234.56 dollars", "234.56 dollars"],
      ["5\u202f000 cents", "000 cents"],
      ["$36.14-", "$36.14"],
      ["USD 4 thousand", "USD 4"],
      ["36 dollars and a half", "36 dollars"],
      ["JMD $25.16", "$25.16"],
      ["JMD\u00a0$25.16", "$25.16"],
      ["36 dollars (plus 14 cents)", "14 cents"],
      ["$-36 and 14 cents", "14 cents"],
      ["R$\u00a036 dollars", "36 dollars"],
      ["36 dollars and 14¾ cents", "36 dollars"],
      ["USD 36.14 CR", "USD 36.14"],
    ]) {
      const request = `Set the future ticket to ${phrase}.`;
      const choices = humanPriceChoices(request);
      assert.ok(
        choices.every((p) => p.literal !== oldPartial),
        request,
      );
      const body = {
        request,
        baseHead: 1,
        sourceIds: ["brief"],
        sourceId: "@request",
        sourceVersions: { brief: 1 },
        quote: request,
        literal: oldPartial,
      };
      assert.equal(
        (await room("confirmprice", body)).body.error.code,
        "unquoted_price",
        request,
      );
      if (
        [
          "36 dollars, 14 cents",
          "36 dollars & 14 cents",
          "36 dollars and 14¢",
        ].includes(phrase)
      ) {
        assert.deepEqual(choices, [
          { quote: request, literal: phrase, cents: 3614 },
        ]);
        const saved = await room("confirmprice", { ...body, literal: phrase });
        assert.equal(saved.status, 200);
        const st = (await room("state")).body;
        assert.equal(
          st.proposals.find(
            (p: { id: string }) => p.id === saved.body.proposalId,
          ).ops[0].value,
          3614,
        );
        assert.equal(st.spec.priceCents, 2500);
      } else assert.deepEqual(choices, [], request);
    }
    assert.equal(humanPriceChoices("JMD $25.16; $25.16").length, 0);
    assert.deepEqual(
      humanPriceChoices("VIP $31, standard $41").map((p) => p.cents),
      [3100, 4100],
    );
    assert.equal(
      humanTicketUnit(
        "Household rate 36 dollars, 14 cents.",
        "Household rate 36 dollars, 14 cents.",
        3614,
      ),
      "group",
    );
  } finally {
    store.close();
  }
});
