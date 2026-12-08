import assert from "node:assert/strict";
import test from "node:test";
import { humanPriceChoices } from "../packages/semantic-engine/human-price.ts";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi } from "./authority-client.ts";

test("a complete flat-dollar quote can precede a condition-independent phrase", () => {
  for (const [spelling, cents] of [
    ["76 dollars", 7600],
    ["thirty-two dollars", 3200],
  ] as const) {
    for (const qualifier of [
      "regardless of the publicity date",
      "irrespective of outside costs",
      "independent of the season",
    ]) {
      const quote = "Use " + spelling + " even " + qualifier + ".";
      assert.deepEqual(humanPriceChoices(quote), [
        { quote, literal: spelling + " even", cents },
      ]);
      assert.deepEqual(
        humanPriceChoices(quote, { allowOlderLabels: true }).map(
          (o) => o.literal,
        ),
        [spelling + " even", spelling],
      );
    }
    for (const qualifier of [
      "if the publicity date changes",
      "when the office closes",
      "though the term has ended",
      "after the open house",
      "with the change",
      "without a receipt",
    ]) {
      const quote = "Use " + spelling + " even " + qualifier + ".";
      assert.deepEqual(humanPriceChoices(quote), [
        { quote, literal: spelling, cents },
      ]);
    }
  }
});

test("the contributor saves the complete flat-dollar label, and already-open clients can submit their old label", async () => {
  const store = createLocalStore();
  try {
    const api = createApi(createApp(store));
    const owner = (await api("/api/rooms", {})).body;
    const send = (route: string, body?: Record<string, unknown>) =>
      api("/api/rooms/" + owner.roomId + "/" + route, body, owner);
    const quote =
      "It voted to set a single future ticket at 76 dollars even regardless of the publicity date.";
    const body = {
      request: quote,
      quote,
      literal: "76 dollars even",
      sourceId: "@request",
      sourceIds: ["brief"],
      sourceVersions: { brief: 1 },
      baseHead: 1,
    };
    const confirmed = await send("confirmprice", body);
    assert.equal(confirmed.status, 200);
    const saved = (await send("state")).body;
    const proposal = saved.proposals.find(
      (p: { id: string }) => p.id === confirmed.body.proposalId,
    );
    assert.deepEqual(proposal.ops, [
      { op: "set", target: "priceCents", value: 7600 },
    ]);
    assert.equal(proposal.priceConfirmation.literal, body.literal);
    assert.equal(proposal.status, "pending");
    assert.equal(proposal.anchors[0].quote, quote);
    assert.equal(proposal.sourceVersions[proposal.anchors[0].sourceId], 1);
    assert.equal(proposal.inference, undefined);
    assert.equal(saved.spec.priceCents, 2500);
    assert.equal(saved.head, 1);
    assert.equal(
      (await send("confirmprice", { ...body, literal: "76 dollars" })).status,
      200,
    );
    const spelled = quote.replace("76 dollars", "seventy-six dollars");
    assert.equal(
      (
        await send("confirmprice", {
          ...body,
          request: spelled,
          quote: spelled,
          literal: "seventy-six dollars",
        })
      ).status,
      200,
    );
    const conditional = "The ticket is 76 dollars even if the office closes.";
    const rejected = await send("confirmprice", {
      ...body,
      request: conditional,
      quote: conditional,
    });
    assert.equal(rejected.status, 422);
    assert.equal(rejected.body.error.code, "unquoted_price");
  } finally {
    store.close();
  }
});

test("automatic cited-price clarification retains its historical numeric and spelled label rules", async () => {
  const { citedPriceQuestion } = await import(
    "../server/cited-price-question.ts"
  );
  for (const spelling of ["76 dollars", "seventy-six dollars"]) {
    for (const [after, expected] of [
      ["regardless of the date", spelling],
      ["irrespective of cost", spelling],
      ["independent of turnout", spelling],
      ["if the date changes", spelling],
      ["per new seat", spelling + " even"],
    ]) {
      const quote = "The memo mentions " + spelling + " even " + after + ".";
      const answer = citedPriceQuestion(
        { edits: [["priceCents", 7600, "P1"]] },
        { P1: { sourceId: "memo", quote } },
        [{ id: "memo", text: quote }],
      );
      assert.deepEqual(answer, {
        kind: "clarification",
        question:
          "The cited document mentions “" +
          expected +
          "”. Does that amount set the standing price for one new paid registration?",
        choices: [],
      });
    }
    const quote =
      spelling + " even irrespective of attendance, or 82 dollars even.";
    assert.equal(
      citedPriceQuestion(
        { edits: [["priceCents", 7600, "P1"]] },
        { P1: { sourceId: "memo", quote } },
        [{ id: "memo", text: quote }],
      ),
      undefined,
    );
  }
});
