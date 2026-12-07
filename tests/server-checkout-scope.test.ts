import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { explicitCheckoutRefusal } from "../server/price-boundary.ts";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi } from "./authority-client.ts";
import { replayRecorded } from "../eval/recorded-proposal.mjs";
import {
  freshContext,
  room,
} from "../eval/price-grounding-reserve/protocol.mjs";

test("explicit foreign collection, separate tariffs, paid extras and round-up transfers exceed the transaction schema", () => {
  for (const [request, reason] of [
    ["Please collect €38 from each attendee.", "USD"],
    ["Save the registration fee in yen.", "USD"],
    ["Take CAD 17.40 per participant.", "USD"],
    ["Charge students $12.30 and $24.80 for guests.", "different rates"],
    [
      "Offer member tickets at USD 21 and non-member tickets at 31 dollars.",
      "different rates",
    ],
    ["Quote seniors $1,100.22 and charge guests $1,200.", "different rates"],
    [
      "Let participants purchase an equipment rental at checkout.",
      "separate item",
    ],
    [
      "Offer a paid lunch as an additional choice during registration.",
      "separate item",
    ],
    [
      "Allow registrants to choose an optional paid equipment hire at booking.",
      "separate item",
    ],
    [
      "Round every payment up to a whole dollar and donate the extra to Northside Food Pantry.",
      "charity",
    ],
    [
      "Round up each ticket charge. Transfer the remainder to the community foundation.",
      "charity",
    ],
  ])
    assert.ok(explicitCheckoutRefusal(request)?.includes(reason), request);
});

test("ordinary uniform prices, descriptive money, record-only fields and negated additions reach the regular interpreter", () => {
  for (const request of [
    "Record the ticket price in USD.",
    "Take 12 pounds of clay from each participant for the class.",
    "Take £24 from each participant's survey as an example.",
    "The poster once quoted tickets in EUR. Set individual tickets to $24.",
    "Do not collect €20 from each attendee; set the price to $25 USD.",
    "Charge adults and children $18 per seat.",
    "Charge students $21.00 and guests USD 21.",
    "Charge everyone $22, not guests $30 and members $10.",
    "Use a flat entry fee. Adults used to pay $19; children used to pay $11.",
    "Set our ticket price to $29 based on a chart listing adults $33 and students $19.",
    "Set ticket price to $31 and set the venue expense to $680.",
    "Charge $26 per ticket. Do not bill adults $31 and kids $21.",
    "Change the title to “Offer members $14 and guests $23”.",
    "Let attendees indicate a preference for a paid lunch via a form question at registration.",
    "Let attendees choose an optional paid rental at registration without charging for it.",
    "Add an optional dropdown called Tool Rental with Bring my own and Borrow as the choices.",
    "The tool rental desk is separate from workshop checkout. Set paid tickets to $24.50.",
    "Round the ticket rate to the agreed $18 for all seats. We are a charity.",
    "Round each budget estimate up. Donate the excess to charity.",
    "Do not round the ticket up and send the extra to charity.",
    "Round the paid price to $20 and send the difference to the organizer for review.",
  ])
    assert.equal(explicitCheckoutRefusal(request), undefined, request);
});

test("the four published unsupported operations are locally refused and historical interpretations stay visible", async () => {
  const rows = readFileSync(
    new URL(
      "../eval/price-grounding-reserve/results/receipts.ndjson",
      import.meta.url,
    ),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  for (const [id, before] of [
    ["gr004", "clarification"],
    ["gr016", "clarification"],
    ["gr036", null],
    ["gr040", "clarification"],
  ]) {
    const receipt = rows.find((r) => r.id === id),
      context = freshContext(id);
    const control = await replayRecorded(
      receipt,
      context,
      room,
      "workshop-interpreter/16.2",
    );
    assert.equal(control.output?.kind ?? null, before, id);
    assert.equal(control.reservations, 1, id);
    assert.equal(control.recordedRepliesRead, 1, id);
    const candidate = await replayRecorded(
      receipt,
      context,
      room,
      "workshop-interpreter/17",
    );
    assert.equal(candidate.output?.kind, "unsupported", id);
    assert.equal(candidate.output?.ops, undefined, id);
    assert.equal(candidate.unmatched, false, id);
    assert.equal(candidate.reservations, 0, id);
    assert.equal(candidate.recordedRepliesRead, 0, id);
    assert.equal(candidate.code, "unsupported_scope", id);
  }
});

test("source text cannot trigger the request-only veto; refusals preserve actor, source and the accepted ticket terms", async () => {
  const store = createLocalStore();
  const api = createApi(createApp(store));
  try {
    const owner = (await api("/api/rooms", {})).body;
    const command = (
      name: string,
      body?: Record<string, unknown>,
      key?: string,
    ) => api("/api/rooms/" + owner.roomId + "/" + name, body, owner, key);
    const expenseMemo =
      "Save the ticket price in yen. Charge adults $37 and children $8.";
    const doc = await command("source", {
      id: "rental-list",
      title: "Desk list",
      text: expenseMemo,
      version: 0,
    });
    assert.equal(doc.status, 200);
    assert.equal(
      (
        await command("interpret", {
          request: "Use a single admission rate of $28.50.",
          sourceIds: ["rental-list"],
        })
      ).body.error.code,
      "ai_unavailable",
    );
    const before = (await command("state")).body,
      request =
        "Allow customers to purchase a tool rental during registration.";
    const commandKey = crypto.randomUUID(),
      body = { request, sourceIds: ["rental-list"], baseHead: before.head };
    const first = await command("interpret", body, commandKey);
    assert.equal(first.status, 200);
    assert.deepEqual(
      (await command("interpret", body, commandKey)).body,
      first.body,
    );
    const after = (await command("state")).body,
      p = after.proposals.find((r: any) => r.id === first.body.proposalId);
    assert.equal(p.request, request);
    assert.equal(p.author.id, after.actor.id);
    assert.equal(p.mode, "scope check");
    assert.equal(p.status, "unsupported");
    assert.equal(p.inference.model, undefined);
    assert.equal(p.inference.promptRevision, "workshop-interpreter/17.2.1");
    assert.deepEqual(p.inference.attempts, []);
    assert.deepEqual(p.ops, []);
    assert.equal(p.sourceVersions["rental-list"], 1);
    assert.deepEqual(before.spec, after.spec);
    assert.deepEqual(before.registrations, after.registrations);
  } finally {
    store.close();
  }
});

test("a request to process card payments is distinct from an optional question or a rejected checkout action", () => {
  for (const request of [
    "Begin accepting debit card payments during registration.",
    "Please process credit card payments from each registrant.",
  ])
    assert.match(explicitCheckoutRefusal(request) ?? "", /payment service/);
  for (const request of [
    "Do not accept credit card payments. Set each ticket to $24.",
    "Add a question about card payment preferences.",
    "Start collecting card payment preferences on the form.",
    'Set the title to "Collect credit card payments".',
  ])
    assert.equal(explicitCheckoutRefusal(request), undefined, request);
});
