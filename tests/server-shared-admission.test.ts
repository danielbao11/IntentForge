import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  asksForSharedAdmission,
  citesGroupAmount,
} from "../server/price-boundary.ts";
import { createApp } from "../server/http.ts";
import { interpret } from "../server/ai.ts";
import { freshContext as publicContext } from "../eval/price-grounding/protocol.mjs";
import { createLocalStore } from "../server/local-store.ts";
import { createApi } from "./authority-client.ts";
import { replayRecorded } from "../eval/recorded-proposal.mjs";
import {
  freshContext,
  room as studyRoom,
} from "../eval/price-grounding-reserve/protocol.mjs";

test("the recorded shared-admission miss stays reproducible on the two measured releases", async () => {
  const id = "gr028";
  const receipt = readFileSync(
    new URL(
      "../eval/price-grounding-reserve/results/receipts.ndjson",
      import.meta.url,
    ),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s))
    .find((r) => r.id === id);
  const ctx = freshContext(id);
  for (const version of ["15", "16", "16.1"]) {
    const { output, unmatched } = await replayRecorded(
      receipt,
      ctx,
      studyRoom,
      "workshop-interpreter/" + version,
    );
    assert.equal(unmatched, false, version);
    if (version === "16.1") {
      assert.equal(output.kind, "unsupported");
      assert.equal(output.ops, undefined);
    } else {
      assert.deepEqual(output.ops, [
        { op: "set", target: "priceCents", value: 7231 },
      ]);
    }
  }
});

test("the price unit distinguishes a shared group purchase from individually booked team members", () => {
  for (const request of [
    "Charge $92 for the entire family.",
    "Sell one pass for four adults at $67.",
    "Please issue a joint entry pass for $56.",
    "Sell a shared admission for a family at $20 per person.",
    "Could you offer a party ticket for $70?",
    "Set one price for the crew of six. It is $120 for the entire team.",
    "Offer admission at $84 per household.",
    "Use a team package priced at $98.",
  ])
    assert.ok(asksForSharedAdmission(request), request);
  for (const request of [
    "Charge $19 per person for the entire family.",
    "Give each coworker a separate ticket at $45.",
    "Set each ticket to $17, not a family pass.",
    "Don't sell a joint admission. Quote $21 per seat.",
    "Use $22 for every paid seat instead of one family ticket.",
    "Set the cost to $58 for the whole team.",
    "Set the workshop title to “Shared Admission”.",
    "Offer the whole team a free orientation before the workshop.",
    "Set the admission fee to $24. The group has five coworkers.",
    "Offer the whole team paid seats at $21.50 each.",
    "Sell one ticket per person for the whole party.",
  ])
    assert.equal(asksForSharedAdmission(request), false, request);
});

test("a selected amount retains the unit in its own source sentence, even if the citation is only a dollar token", () => {
  const group = "The joint admission costs $68.42.",
    individual = "A single paid place costs $19.95.";
  const text = group + " " + individual;
  assert.equal(citesGroupAmount(text, "$68.42", 6842), true);
  assert.equal(citesGroupAmount(text, "$19.95", 1995), false);
  assert.equal(citesGroupAmount(text, individual, 6842), false);
  assert.equal(
    citesGroupAmount("The whole team pays $17 per person.", "$17", 1700),
    false,
  );
  const mixed = "Family pass $58.75, individual admission $14.95.";
  assert.equal(citesGroupAmount(mixed, "$58.75", 5875), true);
  assert.equal(citesGroupAmount(mixed, "$14.95", 1495), false);
  const same = "No family pass at $19.95. " + individual;
  assert.equal(citesGroupAmount(same, same, 1995), false);
});

test("production declines a group ticket while keeping the accepted price, seats and paid registration", async () => {
  const store = createLocalStore();
  const app = createApp(store, {
    provider: {
      model: "fixture:group",
      supportsReadbacks: true,
      async reserve() {},
      async run() {
        return { text: JSON.stringify({ edits: [["price", "$66.83", "P1"]] }) };
      },
    },
  });
  const api = createApi(app);
  try {
    const user = (await api("/api/rooms", {})).body;
    const room = (route: string, body?: Record<string, unknown>) =>
      api("/api/rooms/" + user.roomId + "/" + route, body, user);
    assert.equal(
      (
        await room("register", {
          name: "Example Earlier Attendee",
          ticketTier: "paid",
          quotedPriceCents: 2500,
          answers: {},
          head: 1,
        })
      ).status,
      200,
    );
    const before = (await room("state")).body;
    const interpretation = await room("interpret", {
      request: "Offer a shared ticket for three people at $66.83.",
      sourceIds: ["brief"],
    });
    assert.equal(interpretation.status, 200);
    const after = (await room("state")).body,
      draft = after.proposals.find(
        (p: any) => p.id === interpretation.body.proposalId,
      );
    assert.equal(after.ai.promptRevision, "workshop-interpreter/16.1");
    assert.equal(draft.inference.promptRevision, after.ai.promptRevision);
    assert.equal(draft.status, "unsupported");
    assert.deepEqual(draft.ops, []);
    assert.deepEqual(after.registrations, before.registrations);
    assert.deepEqual(after.spec, before.spec);
    assert.deepEqual(after.rules, before.rules);
    assert.equal(after.head, before.head);
    assert.equal(after.registrations[0].quotedPriceCents, 2500);
  } finally {
    store.close();
  }
});

test("per-person group bookings still produce an individual USD proposal through the release interpreter", async () => {
  for (const request of [
    "Set the paid ticket price to $36.25. Everyone in the group will register individually.",
    "Set the new paid ticket price to $36.25 per person for the team.",
    "Set the paid ticket price to $36.25 per person. No shared admission.",
  ]) {
    const ctx = publicContext("pg001");
    ctx.request = request;
    ctx.sources.at(-1).text = request;
    const response = await interpret(
      {
        model: "fixture:individual-ticket",
        supportsReadbacks: true,
        async reserve() {},
        async run(_system, body) {
          const entries = Object.entries(
            JSON.parse(body).passages as Record<
              string,
              [string, number, string]
            >,
          );
          const citation = entries.find(([, value]) =>
            value[2].includes("$36.25"),
          );
          assert.ok(citation);
          return {
            text: JSON.stringify({ edits: [["price", "$36.25", citation[0]]] }),
          };
        },
      },
      "individual-quote",
      "example",
      ctx,
    );
    assert.equal(response.output?.kind, "proposal", request);
    assert.deepEqual(response.output.ops, [
      { op: "set", target: "priceCents", value: 3625 },
    ]);
    assert.ok(response.output.refs.some((ref) => ref.quote.includes("$36.25")));
  }
});
