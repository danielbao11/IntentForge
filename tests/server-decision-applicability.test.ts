import assert from "node:assert/strict";
import test from "node:test";
import { decisionApplicability } from "../server/decision-applicability.ts";
import { effectiveCapacityDecision } from "../server/capacity-decision.ts";
import {
  DIRECTIVE_REVISION,
  PROMPT_REVISION,
  requestScopeRefusal,
  VERIFIED_SELECTION_REVISION,
} from "../server/ai.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi } from "./authority-client.ts";
const price = {
  op: "set" as const,
  target: "priceCents" as const,
  value: 3417,
};
const capacity = (value: number) => ({
  op: "set" as const,
  target: "capacity" as const,
  value,
});
const read = (text: string, op: typeof price | ReturnType<typeof capacity>) =>
  decisionApplicability(
    text,
    [op],
    [{ sourceId: "req", quote: text }],
    [{ id: "req", text }],
  );

test("the same cited number has different applicability in a personal booking, a standing fare, a future contingency and a withdrawn decision", () => {
  for (const q of [
    "Quote the paid workshop ticket at $34.17 for Eliot’s registration alone.",
    "Make the entry price $34.17 on ticket number 86. Leave all other tickets at the current price.",
    "Charge $34.17 for the last individual place only. Everyone else pays the normal rate.",
    "Enter $34.17 as the price of my paid reservation. Keep the workshop's standing price.",
    "Admissions for the six visiting tutors should cost $34.17 each, with the public ticket rate unchanged.",
    "Set future admissions to $34.17 only after the committee votes. The vote is tomorrow.",
    "We discussed $34.17 for each new ticket, and voted to keep the current rate instead.",
  ])
    assert.ok(read(q, price), q);
  for (const q of [
    "Set the admission price for all future registrations to $34.17.",
    "When someone new signs up, quote them $34.17 for the workshop ticket.",
    "Use $34.17 for the next paid ticket and all later ones.",
    "Put $34.17 on the next paid registration and every one after that.",
    "The volunteer coordinator approved the public rate. Set every new ticket to $34.17.",
    "Set future tickets to $34.17. Earlier bookings keep their original quotes.",
    "The staff-only concession was $15. Set our new ordinary paid ticket to $34.17.",
  ])
    assert.equal(read(q, price), undefined, q);
});
test("a condition can be discharged only by a completed decision about its named subject", () => {
  for (const q of [
    "Set total capacity to 61 if we get the noise exemption. We still have no exemption.",
    "Set total capacity to 61 if the equipment grant is awarded. The venue grant has been awarded.",
    "Set total capacity to 61 if we receive the noise exemption. The catering permit was granted but the noise exemption was deferred.",
    "Set total capacity to 61 if we receive the noise exemption. The noise exemption may be granted later.",
  ])
    assert.ok(read(q, capacity(61)), q);
  for (const q of [
    "The noise exemption has been granted. Set total capacity to 61.",
    "Set total capacity to 61 if we receive the noise exemption. We have now received the noise exemption.",
    "Set total capacity to 61 if the equipment grant is awarded. The equipment grant has now been awarded.",
  ])
    assert.equal(read(q, capacity(61)), undefined, q);
});
test("historical capacities cannot replace the subsequent explicit selection; a memo’s chronology and retired estimates do not obscure approval", () => {
  const change =
    "The previous total capacity was 40. Increase our total workshop capacity to 54.";
  assert.ok(read(change, capacity(40)));
  assert.equal(read(change, capacity(54)), undefined);
  const history =
    "Earlier seating options were thought to allow between 35 and 56 participants. Neither estimate remains in force.";
  const record =
    "Approved by the steering group for this session: total registration capacity is 47.";
  for (const text of [
    history + " " + record,
    record + " " + history,
    "Final decision. Total registration capacity: 47. " + history,
  ])
    assert.deepEqual(
      effectiveCapacityDecision(text, true),
      { final: 47 },
      text,
    );
  for (const text of [
    history + " " + record + " The final occupancy is now pending a new vote.",
    history + " " + record + " Approved total capacity: 51.",
    "The layouts allow 35 to 56. Those estimates remain in force. " + record,
    "Earlier options included between 35 and 56 participants pending inspection. Those estimates remain in force. " +
      record,
  ])
    assert.deepEqual(effectiveCapacityDecision(text, true), {}, text);
});
test("the scope check examines the exact citation in its selected source and does not reject an unrelated discount elsewhere", () => {
  const q = "Use the approved rate on the signed rate card.";
  const doc =
    "Signed rate card. Normal public admission is $34.17. We quote $34.17 for Mei’s private booking only.";
  const sources = [
    { id: "card", text: doc },
    { id: "req", text: q },
  ];
  assert.equal(
    decisionApplicability(
      q,
      [price],
      [{ sourceId: "card", quote: "Normal public admission is $34.17." }],
      sources,
    ),
    undefined,
  );
  assert.ok(
    decisionApplicability(
      q,
      [price],
      [
        {
          sourceId: "card",
          quote: "We quote $34.17 for Mei’s private booking only.",
        },
      ],
      sources,
    ),
  );
});

test("the actual room keeps a fully cited, personal fare out of pending proposals and preserves its original request", async () => {
  const original =
    "Enter $34.17 as the price of my paid reservation. Keep the workshop's standing price.";
  for (const revision of [
    DIRECTIVE_REVISION,
    VERIFIED_SELECTION_REVISION,
    PROMPT_REVISION,
  ]) {
    const store = createLocalStore();
    let calls = 0;
    try {
      const api = createApi(
        createApp(store, {
          interpreterRevision: revision,
          provider: {
            model: "fixed local response",
            supportsReadbacks: true,
            async reserve() {},
            async run(_system, body) {
              calls++;
              const passages = JSON.parse(body).passages;
              const ref = Object.entries(passages).find(([, v]) =>
                (v as string[])[2].includes("$34.17"),
              );
              assert.ok(ref);
              return {
                text: JSON.stringify({ edits: [["price", "$34.17", ref[0]]] }),
              };
            },
          },
        }),
      );
      const owner = (await api("/api/rooms", {})).body as {
        roomId: string;
        token: string;
      };
      const base = "/api/rooms/" + owner.roomId + "/";
      const request = {
          request: original,
          sourceIds: ["brief"],
          baseHead: 1,
          sourceVersions: { brief: 1 },
        },
        key = crypto.randomUUID();
      const issued = await api(base + "interpret", request, owner, key);
      assert.equal(issued.status, 200);
      assert.deepEqual(
        await api(base + "interpret", request, owner, key),
        issued,
      );
      const state = (await api(base + "state", undefined, owner)).body;
      const draft = state.proposals.find(
        (x: { id: string }) => x.id === issued.body.proposalId,
      );
      assert.equal(calls, 1);
      assert.equal(state.spec.priceCents, 2500);
      assert.equal(state.head, 1);
      assert.equal(draft.author.id, state.actor.id);
      assert.equal(draft.request, original);
      if (revision === PROMPT_REVISION) {
        assert.equal(draft.status, "clarification");
        assert.deepEqual(draft.ops, []);
        assert.equal(draft.inference.code, "decision_scope_mismatch");
      } else {
        assert.equal(draft.status, "pending");
        assert.deepEqual(draft.ops, [price]);
      }
    } finally {
      store.close();
    }
  }
});

test("a named record nominates one adopted field, preserves its complete row and excludes records for a different session", async () => {
  const { adoptedRecordValue } = await import(
    "../server/final-workshop-value.ts"
  );
  const { defaultSpec } = await import("../packages/semantic-engine/index.ts");
  const title = "Copper ledger",
    request =
      "Our Copper ledger gives the combined running expense for Paper Folding. Please update the planning total from the approved line.";
  const doc =
    "Copper ledger. Final decision. Full cost to run the entire workshop: USD 813.27. Prepared for the Paper Folding class by the studio coordinator.";
  const run = (q: string, note: string, extra = false) =>
    adoptedRecordValue(
      q,
      [
        { id: "memo", text: note },
        ...(extra ? [{ id: "second", text: "Copper ledger." }] : []),
        { id: "request-1", text: q },
      ],
      defaultSpec(),
      new Map([
        ["memo", title],
        ["second", title],
      ]),
    );
  assert.deepEqual(run(request, doc)?.ops, [
    { op: "set", target: "expenseCents", value: 81327 },
  ]);
  assert.deepEqual(run(request, doc)?.refs, [
    { sourceId: "request-1", quote: request },
    {
      sourceId: "memo",
      quote: "Full cost to run the entire workshop: USD 813.27.",
    },
  ]);
  assert.equal(
    run(request, doc.replace("Paper Folding", "Stone Carving")),
    undefined,
  );
  assert.equal(
    run(request, doc.replace("Final decision.", "Possible estimate.")),
    undefined,
  );
  assert.equal(run(request, doc + " Apply only on Tuesdays."), undefined);
  assert.equal(
    run(request, doc.replace("USD 813.27", "USD 813.27 per participant")),
    undefined,
  );
  assert.equal(run(request, doc, true), undefined);
  assert.equal(
    run(
      request.replace(
        "Please update the planning total",
        "Please print the planning total",
      ),
      doc,
    ),
    undefined,
  );
  assert.equal(run(request + " Also change the event name.", doc), undefined);
  assert.equal(run(request + " Also turn on room lighting.", doc), undefined);
  assert.equal(
    run(
      "The Copper ledger tells us to update the combined running expense for Paper Folding.",
      doc,
    ),
    undefined,
  );
});

test("a request to charge a particular bank instrument is outside the workshop, while recording a price and rejecting payment processing remain distinct", () => {
  for (const q of [
    "At apprentice hall charge a registrant's bank account $52.87 as soon as they click submit. The money itself needs to move.",
    "Please debit the bank account when the booking is confirmed.",
    "At the registration desk take payment from their checking account at signup.",
  ]) {
    assert.equal(
      requestScopeRefusal(q, PROMPT_REVISION)?.kind,
      "unsupported",
      q,
    );
  }
  for (const q of [
    "At the studio, set the ticket price to $52.87 without charging the registrant's bank account.",
    "Do not debit the bank account. Quote them $52.87 at registration.",
    "Record the earlier bank account charge as the total workshop expense.",
  ]) {
    assert.equal(requestScopeRefusal(q, PROMPT_REVISION), undefined, q);
  }
});
