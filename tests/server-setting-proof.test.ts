import assert from "node:assert/strict";
import test from "node:test";
import type { Spec } from "../packages/semantic-engine/types.ts";
import {
  reviewedSetting,
  corroboratedReplacement,
} from "../server/setting-proof.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi } from "./authority-client.ts";

const spec: Spec = {
  schemaVersion: 1,
  title: "Binding workshop",
  capacity: 40,
  freePlaces: 8,
  priceCents: 2500,
  expenseCents: 65000,
  fields: [],
};
const source = (text: string) => ({ id: "request-test", version: 1, text });
const decide = (s: string) => reviewedSetting(s, [source(s)], spec);
const cost =
  "Record 714 dollars and 09 cents as current total cost. This request is to revise the planning expense for Cedar Hall.";

test("each scalar needs its own unit, operative instruction, complete literal and scope", () => {
  for (const [request, target, value] of [
    [cost, "expenseCents", 71409],
    [
      "Use USD 49.56 as the standard admission price for each paid attendee.",
      "priceCents",
      4956,
    ],
    ["Set the total workshop capacity to 53 people.", "capacity", 53],
    ["Enter 11 as the overall free allocation.", "freePlaces", 11],
  ] as const) {
    const output = decide(request);
    assert.deepEqual(output?.ops, [{ op: "set", target, value }], request);
    assert.deepEqual(output?.refs, [
      { sourceId: "request-test", quote: request },
    ]);
  }
  for (const request of [
    "Record the whole workshop expense at USD 714.09 per notebook.",
    "Set the standard ticket price to USD 29 for the morning subgroup.",
    "Set the standard ticket price to USD 29 per ticket for future bookings for people living overseas.",
    "Use the regular admission rate of 34 dollars as an unapproved suggestion.",
    "Set the total workshop capacity to -31 participants.",
    "We expect 55 participants but the limit is 47. Set registration capacity to 47.",
    "Change the standard ticket price by $2.40 per person.",
    "Set standard ticket price to $38 and debit all previously booked visitors.",
    "We hired a driver at a cost of USD 455. Please set the whole workshop expense.",
    "Record 31 dollars and forty cents as the whole workshop expense.",
    "Set workshop capacity to 42. Please add a field to the registration page.",
    "Set the standard ticket price to $28 for three days.",
  ])
    assert.equal(decide(request), undefined, request);
});

test("a nominated current record can supply a value; the contributor owns the instruction", () => {
  const request =
    "Use the approved workshop expense from the Cedar budget memo.";
  const title = "Cedar budget memo",
    doc = {
      id: "doc-cost",
      version: 3,
      text:
        title + ". The complete workshop expense is 789 dollars and 26 cents.",
    };
  const titles = new Map([[doc.id, title]]);
  const result = reviewedSetting(request, [doc, source(request)], spec, titles);
  assert.deepEqual(result?.ops, [
    { op: "set", target: "expenseCents", value: 78926 },
  ]);
  assert.deepEqual(result?.refs, [
    {
      sourceId: doc.id,
      quote: "The complete workshop expense is 789 dollars and 26 cents.",
    },
    { sourceId: "request-test", quote: request },
  ]);
  for (const changed of [
    { ...doc, text: title + ". Change the total workshop expense to $789.26." },
    { ...doc, truncated: true },
    { ...doc, text: title + ". Tentative total expense is $789.26." },
  ])
    assert.equal(
      reviewedSetting(request, [changed, source(request)], spec, titles),
      undefined,
    );
  assert.equal(
    reviewedSetting(
      request,
      [doc, { ...doc, id: "other" }, source(request)],
      spec,
      titles,
    ),
    undefined,
  );
  assert.equal(
    reviewedSetting(
      request,
      [doc, source(request)],
      spec,
      new Map([[doc.id, "Other notes"]]),
    ),
    undefined,
  );
});

test("a missing price citation is recovered only when the native nomination agrees with an independently scoped replacement", () => {
  const first = "The previous ticket price was $31.15.";
  const active =
    "Apply $37.33 as the new standard admission price for each ticket.";
  const request = first + " " + active;
  const proof = corroboratedReplacement(
    { edits: [["priceCents", 3733]] },
    request,
    [source(request)],
    spec,
  );
  assert.deepEqual(proof?.proposal.ops, [
    { op: "set", target: "priceCents", value: 3733 },
  ]);
  assert.deepEqual(
    proof?.proposal.refs.map((r) => r.quote),
    [active, first],
  );
  for (const raw of [
    { ask: "Which price?" },
    { outside: "Other fare" },
    { edits: [["priceCents", 3115]] },
    { edits: [["expenseCents", 3733]] },
    { edits: [["priceCents", 3733, "P2"]] },
    { edits: [["priceCents", 3733]], ask: "Which one?" },
  ])
    assert.equal(
      corroboratedReplacement(raw, request, [source(request)], spec),
      undefined,
    );
  for (const changed of [
    request.replace("previous", "provisional"),
    request + " Keep the price at $31.15 for other attendees.",
    request.replace("each ticket", "my booking"),
  ])
    assert.equal(
      corroboratedReplacement(
        { edits: [["priceCents", 3733]] },
        changed,
        [source(changed)],
        spec,
      ),
      undefined,
    );
});

test("room stores independently evidenced expense without reserving inference or applying a business decision", async () => {
  for (const revision of [
    "workshop-interpreter/21.3",
    "workshop-interpreter/22",
  ] as const) {
    const store = createLocalStore();
    try {
      let calls = 0;
      const api = createApi(
        createApp(store, {
          interpreterRevision: revision,
          provider: {
            model: "fixed-clerk",
            supportsReadbacks: true,
            async reserve() {
              calls++;
            },
            async run() {
              return {
                text: JSON.stringify({
                  ask: "Which total expense do you mean?",
                }),
              };
            },
          },
        }),
      );
      const session = (await api("/api/rooms", {})).body;
      const room = "/api/rooms/" + session.roomId + "/";
      const before = (await api(room + "state", undefined, session)).body;
      const body = {
        request: cost,
        baseHead: 1,
        sourceIds: ["brief"],
        sourceVersions: { brief: 1 },
      };
      const key = crypto.randomUUID();
      const receipt = await api(room + "interpret", body, session, key);
      assert.equal(receipt.status, 200);
      assert.deepEqual(
        await api(room + "interpret", body, session, key),
        receipt,
      );
      const state = (await api(room + "state", undefined, session)).body;
      const draft = state.proposals.find(
        (p: { id: string }) => p.id === receipt.body.proposalId,
      );
      assert.equal(draft.author.id, state.actor.id);
      assert.equal(draft.request, cost);
      assert.deepEqual(state.spec, before.spec);
      assert.equal(state.head, before.head);
      if (revision.endsWith("/22")) {
        assert.equal(calls, 0);
        assert.equal(draft.mode, "explicit directive");
        assert.equal(draft.status, "pending");
        assert.deepEqual(draft.ops, [
          { op: "set", target: "expenseCents", value: 71409 },
        ]);
        assert.equal(draft.anchors[0].quote, cost);
        assert.equal(draft.sourceVersions[draft.anchors[0].sourceId], 1);
        assert.deepEqual(draft.inference.attempts, []);
      } else {
        assert.equal(calls, 1);
        assert.equal(draft.status, "clarification");
        assert.deepEqual(draft.ops, []);
      }
    } finally {
      store.close();
    }
  }
});

test("room replay binds a missing citation to the current confirmed scalar while preserving the earlier decision in its source", async () => {
  const cases = [
    {
      target: "priceCents",
      value: 3733,
      history: "The previous ticket price was $31.15.",
      active:
        "Our public rate for every ticket is 37.33 dollars. Enter the standard ticket price.",
    },
    {
      target: "expenseCents",
      value: 71409,
      history: "The previous total cost was $756.30.",
      active: cost,
    },
  ];
  for (const revision of [
    "workshop-interpreter/21.3",
    "workshop-interpreter/22",
  ] as const)
    for (const example of cases) {
      const store = createLocalStore();
      try {
        let calls = 0;
        const api = createApi(
          createApp(store, {
            interpreterRevision: revision,
            provider: {
              model: "fixed-replacement",
              supportsReadbacks: true,
              async reserve() {},
              async run() {
                calls++;
                return {
                  text: JSON.stringify({
                    edits: [[example.target, example.value]],
                  }),
                };
              },
            },
          }),
        );
        const owner = (await api("/api/rooms", {})).body;
        const room = "/api/rooms/" + owner.roomId + "/";
        const request = example.history + " " + example.active;
        const receipt = await api(
          room + "interpret",
          {
            request,
            baseHead: 1,
            sourceIds: ["brief"],
            sourceVersions: { brief: 1 },
          },
          owner,
        );
        assert.equal(receipt.status, 200);
        const state = (await api(room + "state", undefined, owner)).body;
        const saved = state.proposals.find(
          (p: { id: string }) => p.id === receipt.body.proposalId,
        );
        assert.equal(calls, 1);
        assert.equal(saved.mode, "live");
        assert.equal(state.head, 1);
        if (revision.endsWith("/22")) {
          assert.equal(saved.status, "pending");
          assert.deepEqual(saved.ops, [
            { op: "set", target: example.target, value: example.value },
          ]);
          assert.deepEqual(
            saved.anchors.map((r: { quote: string }) => r.quote),
            [example.active, example.history],
          );
        } else {
          assert.equal(saved.status, "error");
          assert.deepEqual(saved.ops, []);
        }
      } finally {
        store.close();
      }
    }
});
