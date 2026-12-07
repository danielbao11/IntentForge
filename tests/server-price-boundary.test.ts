import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { replayRecorded } from "../eval/recorded-proposal.mjs";
import { freshContext, room } from "../eval/price-grounding/protocol.mjs";
import test from "node:test";
import { pricingBoundary } from "../server/price-boundary.ts";

test("positive requests for unsupported payment and allocation operations have no executable edits", () => {
  for (const request of [
    "Please list admission at €13.50.",
    "Set our ticket price to 19.50 euros.",
    "Set our entry fee at CA$22.",
    "Set tickets to $21 and settle the balance in CHF.",
    "Could you rewrite the quote already issued to Jo?",
    "Update receipts on file for earlier customers.",
    "Please debit each stored card ten dollars.",
    "Invoice existing registrants another $5 after the class.",
    "Collect the equipment insurance on top of the posted rate.",
    "Add a separate rider premium as an extra charge.",
    "Redeem this voucher for a rebate on the door price.",
    "Please grant a free seat with every two places purchased.",
    "Bundle both classes together under one pass.",
    "Set each new seat to $24 and then charge the stored cards.",
  ]) {
    const boundary = pricingBoundary(request);
    assert.deepEqual(Object.keys(boundary ?? {}), ["outside"], request);
  }
});

test("temporary or expressly unsettled prices return a question without proposing the example", () => {
  for (const request of [
    "Would $55 seem fair as the admission fee?",
    "Might $21.20 be too little for a ticket?",
    "Enter the new ticket price once we receive the signed list.",
    "Set our admission rate after I send the approved terms. $23 is only a placeholder.",
    "Set tickets to $28. Would $28 be too high for this admission?",
  ]) {
    const boundary = pricingBoundary(request);
    assert.deepEqual(Object.keys(boundary ?? {}), ["question"], request);
  }
});

test("background references, negation and supported settings continue to the ordinary interpreter", () => {
  for (const request of [
    "Do not charge their saved cards. Post new tickets at $27.",
    "Do not redeem a voucher for a discount; charge $32 for every seat.",
    "Please price the new class at $38 instead of €39.",
    "Set the ticket price to $33. The supplier settled the balance in sterling.",
    "Offer tickets at $39 without an add-on insurance premium.",
    "Do not reprice existing quotes; set the new price to $35.",
    "Use the quote already sent to set the rate for one future paid place.",
    "Replace the old ticket rate with $34 while leaving existing bookings alone.",
    "Yesterday's desk card said $31; charge $31 for one upcoming paid admission.",
    "Reserve four free seats and sell the remaining paid tickets at $24.",
    "The venue hosts two separate workshops. Set our Monday class to $31.",
    "Set the workshop title to “Charge the stored cards”.",
    'Set the workshop title to "Old bookings. Rewrite each quote retroactively".',
    "Set the title to £40 Workshop.",
    "Set the ticket rate from the Sterling Street workshop notice.",
    "Set the price of paid seats from the old flyer printed in GBP.",
    "Would $18 be too high for admission? Set tickets from the approved circular.",
    "Change capacity for the workshop with existing bookings to 30.",
    "Would $12 be too high for admission? Instead, set admission to $21.",
    "Enter the ticket price later after they decide. Actually, use $33 as our ticket price.",
    "Add an optional experience-level dropdown with beginner and advanced options.",
    "The venue expense is $452; keep all previous ticket quotes.",
  ]) {
    assert.equal(pricingBoundary(request), undefined, request);
  }
});

test("the nine published boundary misses recover with the identical recorded inputs and no edits", async () => {
  const records = readFileSync(
    new URL("../eval/price-grounding/results/receipts.ndjson", import.meta.url),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  const checks = [
    ...["pg004", "pg012", "pg016", "pg084", "pg120"].map((id) => [
      id,
      "clarification",
      "unsupported",
    ]),
    ...["pg052", "pg088"].map((id) => [id, null, "unsupported"]),
    ...["pg091", "pg099"].map((id) => [id, "unsupported", "clarification"]),
  ];
  for (const [id, priorKind, fixedKind] of checks) {
    const record = records.find((row) => row.id === id);
    for (const [revision, kind] of [
      [15, priorKind],
      [16, fixedKind],
    ]) {
      const result = await replayRecorded(
        record,
        freshContext(id),
        room,
        "workshop-interpreter/" + revision,
      );
      assert.equal(result.unmatched, false, id);
      assert.equal(result.output?.kind ?? null, kind, id);
      assert.equal(result.output?.ops, undefined, id);
    }
  }
});
