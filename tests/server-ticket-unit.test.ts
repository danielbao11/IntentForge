import test from "node:test";
import assert from "node:assert/strict";
import {
  requestedTicketUnit,
  citedTicketUnit,
} from "../packages/semantic-engine/ticket-unit.ts";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi } from "./authority-client.ts";
import { interpret } from "../server/ai.ts";
import { controlled } from "../eval/price-transfer-17/offline.mjs";

test("the two published synthetic group quotes retain their original output and decline before dispatch in 17.1", async () => {
  for (const [id, cents] of [
    ["t17-024", 1491],
    ["t17-052", 2060],
  ] as const) {
    for (const revision of ["16.2", "17", "17.1"]) {
      const run = await controlled(
        id,
        "candidate",
        interpret,
        "workshop-interpreter/" + revision,
      );
      if (revision === "17.1") {
        assert.equal(run.output?.kind, "unsupported", id);
        assert.equal(run.reservations, 0);
        assert.deepEqual(run.messages, []);
      } else {
        assert.deepEqual(
          run.output?.ops,
          [{ op: "set", target: "priceCents", value: cents }],
          id,
        );
        assert.equal(run.reservations, 1);
      }
    }
  }
});

test("an entitlement covering multiple people is distinct from an audience, a shared link, and competing units", () => {
  for (const r of [
    "Allow partners to share a single pass for $49.",
    "We'd like a whole-crew ticket at $77.",
    "Sell entry covering six apprentices under one registration for $130.",
    "Give the family a household-wide rate of $78.",
    "I want one booking covering all four guests for $91.",
    "Let delegates share the same admission.",
  ])
    assert.equal(requestedTicketUnit(r), "group", r);
  for (const r of [
    "Set the rate at $19 per person for the whole household.",
    "Let staff share the same ticket link with all the coworkers.",
    "We want the team rate of $20 per attendee.",
    "Offer one ticket per person rather than a household pass.",
    "Set the title to Whole-Team Admission.",
    "Set the ticket price to $25. The household package was $100.",
    "Do not sell a shared ticket. Set each seat at $26.",
    "Give colleagues a shared payment receipt, one admission each.",
  ])
    assert.equal(requestedTicketUnit(r), undefined, r);
  for (const r of [
    "Set the $81 rate per person or per household; the unit is unclear.",
    "Should we charge $56 for the whole family or for one attendee?",
  ])
    assert.equal(requestedTicketUnit(r), "unclear", r);
});

test("a short citation keeps the monetary unit of its source; each numeric token is checked in its own clause", () => {
  const pair = "Household price $81.25 and an individual ticket is $22.10.";
  assert.equal(citedTicketUnit(pair, "$81.25", 8125), "group");
  assert.equal(citedTicketUnit(pair, "$22.10", 2210), undefined);
  assert.equal(citedTicketUnit(pair, "$22.10", 8125), undefined);
  const independent = "The team rate is $30 per person.";
  assert.equal(citedTicketUnit(independent, "$30", 3000), undefined);
  const unsure = "Is the $30 price per person or per household?";
  assert.equal(citedTicketUnit(unsure, "$30", 3000), "unclear");
});

test("a human may expressly propose a group amount as a new individual rate; its earlier source remains inspectable", async () => {
  const store = createLocalStore(),
    api = createApi(createApp(store));
  try {
    const owner = (await api("/api/rooms", {})).body;
    const cmd = (operation: string, body?: Record<string, unknown>) =>
      api("/api/rooms/" + owner.roomId + "/" + operation, body, owner);
    const request =
      "Should we charge $41 for the whole household or for one attendee?";
    const initial = await cmd("interpret", { request, sourceIds: ["brief"] });
    assert.equal(initial.status, 200);
    const state = (await cmd("state")).body,
      parent = state.proposals.find(
        (p: any) => p.id === initial.body.proposalId,
      );
    assert.equal(parent.status, "clarification");
    assert.deepEqual(parent.ops, []);
    assert.deepEqual(parent.inference.attempts, []);
    const src = "family-rates",
      quote = "Household price $80.";
    assert.equal(
      (
        await cmd("source", {
          id: src,
          title: "Entrance board",
          text: quote,
          version: 0,
        })
      ).status,
      200,
    );
    const updated = (await cmd("state")).body,
      ids = ["brief", src];
    const sourceVersions = Object.fromEntries(
      [
        ...new Set([
          ...ids,
          updated.rules.budget.sourceId,
          updated.rules.price.sourceId,
        ]),
      ].map((id) => [
        id,
        updated.sources.find((s: any) => s.id === id).version,
      ]),
    );
    const body = {
      request,
      sourceIds: ids,
      sourceId: src,
      quote,
      literal: "$80",
      parentId: parent.id,
      baseHead: updated.head,
      sourceVersions,
    };
    assert.equal(
      (await cmd("confirmprice", body)).body.error.code,
      "review_ticket_unit",
    );
    assert.equal(
      (await cmd("confirmprice", { ...body, assignIndividualRate: "true" }))
        .status,
      422,
    );
    const agreed = await cmd("confirmprice", {
      ...body,
      assignIndividualRate: true,
    });
    assert.equal(agreed.status, 200);
    const after = (await cmd("state")).body,
      p = after.proposals.find((p: any) => p.id === agreed.body.proposalId);
    assert.equal(p.mode, "structured");
    assert.equal(p.author.id, after.actor.id);
    assert.equal(p.inference, undefined);
    assert.equal(p.parentId, parent.id);
    assert.deepEqual(p.anchors, [{ sourceId: src, quote }]);
    assert.deepEqual(p.priceConfirmation, {
      literal: "$80",
      previousCents: 2500,
      assignedIndividualRateFrom: "group",
    });
    assert.deepEqual(p.ops, [{ op: "set", target: "priceCents", value: 8000 }]);
    assert.equal(after.spec.priceCents, 2500);
    assert.deepEqual(after.registrations, updated.registrations);
    assert.deepEqual(after.rules, updated.rules);
  } finally {
    store.close();
  }
});

test("a price covers the holder and a companion only with an affirmative entitlement", () => {
  const quote = "One $44.92 ticket admits the holder plus one companion.";
  const listing = quote + " Individual seats cost $27.50.";
  assert.equal(requestedTicketUnit(quote), "group");
  assert.equal(citedTicketUnit(listing, quote, 4492), "group");
  assert.equal(
    citedTicketUnit(listing, "Individual seats cost $27.50.", 2750),
    undefined,
  );
  for (const request of [
    "Each attendee and their guest needs an individual $27.50 ticket.",
    "Do not issue a ticket that covers the holder plus one companion.",
    'Rename the workshop to "The ticket admits the holder plus one companion."',
    "The old ticket covered the bearer and a guest. Set one seat to $27.50.",
  ])
    assert.equal(requestedTicketUnit(request), undefined, request);
});
