import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultSpec,
  initialRules,
} from "../packages/semantic-engine/index.ts";
import { explicitDirective } from "../server/explicit-directive.ts";
import {
  interpret,
  SCOPE_PATCH_REVISION,
  requestPreflight,
  type Provider,
} from "../server/ai.ts";
import { createApi } from "./authority-client.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
const spec = defaultSpec();
const sources = (
  request: string,
  docs: { id: string; text: string; truncated?: boolean }[] = [],
) => [...docs, { id: "request-editor", text: request }];
const resolve = (
  request: string,
  docs: { id: string; text: string; truncated?: boolean }[] = [],
) => explicitDirective(request, sources(request, docs), spec);

test("one complete contributor directive binds a typed change to its exact quotation", () => {
  for (const [request, target, value] of [
    ["Please set the paid ticket price to USD 37.41.", "priceCents", 3741],
    ["Quote $34.51 for an individual ticket.", "priceCents", 3451],
    ["Set the ticket price from $25 to $23.75.", "priceCents", 2375],
    [
      "Keep existing quotes unchanged. Set the ticket rate to $32.59.",
      "priceCents",
      3259,
    ],
    [
      "Enter $721.24 as the total planned workshop cost.",
      "expenseCents",
      72124,
    ],
    ["Hold 13 complimentary places for the workshop.", "freePlaces", 13],
    ["Limit workshop attendance to 48 people.", "capacity", 48],
    ["Rename the workshop to “Signal & Light”.", "title", "Signal & Light"],
  ] as const) {
    const out = resolve(request);
    assert.deepEqual(out?.ops, [{ op: "set", target, value }], request);
    assert.equal(out.refs.length, 1);
    assert.equal(out.refs[0].sourceId, "request-editor");
    assert.ok(request.includes(out.refs[0].quote));
  }
});

test("conditions, actions outside the supported model and contradictory instructions stay off the direct path", () => {
  for (const request of [
    "Lower the ticket price to $39.",
    "Increase the paid ticket price to $17.",
    "Could you raise the capacity to 31?",
    "Set the ticket price from $19 to $26.",
    "Set the price per ticket to €27.",
    "Set the ticket price to $47 if the instructor signs.",
    "Set the ticket price to $23 and the venue bill to $600.",
    "Changing the ticket price to $27 might make sense.",
    "Apply a $17 discount.",
    "Sell a $44.12 shared ticket for the bearer and a guest.",
    "Refund $31.02 to each attendee.",
    "Quote $25 to $28 per ticket.",
    "Add 13 free places.",
    "Set the capacity to 10001.",
    "Set the capacity to 17.6.",
    "Do not set the ticket price to $38.",
    'Rename the event to "  ".',
    'Rename the event to "2027".',
    'Rename the event to "Sun" and change capacity to 30.',
    "Set the ticket price to $32.00. Unless a refund is due.",
  ])
    assert.equal(resolve(request), undefined, request);
});

test("a document name can never turn its conditions or audience into a pending universal price", () => {
  for (const [request, id, text] of [
    [
      "Use the ticket price from the North notice if approved.",
      "north-notice-if-approved",
      "Ticket price is $61.84.",
    ],
    [
      "Use the ticket price from the staff-only notice.",
      "staff-only-notice",
      "Staff-only notice. Ticket price is $7.36.",
    ],
    [
      "Use the ticket price from North Gate notice.",
      "north-gate-notice",
      "Standard ticket price is $41.61 per person.",
    ],
    [
      "Set the paid ticket price to $41.61.",
      "referenced-quote",
      "The rate applies to a whole group.",
    ],
  ])
    assert.equal(resolve(request, [{ id, text }]), undefined, request);
});
test("two adjacent clauses must state one exact fact and an explicit instruction to use it", () => {
  for (const [request, target, value] of [
    [
      "I’m editing the amount printed on each new paid reservation, not the budget. Please use $41.69.",
      "priceCents",
      4169,
    ],
    [
      "We are changing the price shown to every future paid attendee. Quote USD 61.17.",
      "priceCents",
      6117,
    ],
    [
      "New admissions, one person per booking: $27.16. Could you update the ticket price on the form?",
      "priceCents",
      2716,
    ],
    [
      "We can accommodate fifty-four attendees at once. Change workshop capacity to that number.",
      "capacity",
      54,
    ],
  ] as const) {
    const r = resolve(request);
    assert.deepEqual(r?.ops, [{ op: "set", target, value }], request);
    assert.deepEqual(r.refs, [{ sourceId: "request-editor", quote: request }]);
  }
  for (const request of [
    "I’m editing the amount printed on each new paid reservation if it clears. Please use $41.69.",
    "We are changing the price shown to every future paid attendee. Quote USD 61.17 plus tax.",
    "We are changing the price shown to every future paid attendee. Quote USD 61.17 as a deposit.",
    "We can accommodate fifty-four attendees at once. Change capacity to that number only on Sundays.",
    "Members pay $27.16 per booking. Could you update the ticket price on the form?",
    "New admissions, one person per booking: $27.16. Could you update the ticket price on the form if the sponsor agrees?",
    "Set the capacity to 48. This includes no free places.",
    "We are changing the price shown to every future paid attendee. The amount is still disputed. Quote $36.82.",
    "Set the ticket rate to $41 for all members.",
    "Do not set the ticket rate to $41.",
    "Use $47 as our ticket price but the final choice is pending.",
  ])
    assert.equal(resolve(request), undefined, request);
});
test("a fully specified optional field retains its name, identifier and ordered choices", () => {
  const request =
    "Add an optional dropdown to registration. Use field ID textile, label Cloth type, and the options Twill, Satin, Canvas in that order.";
  const result = resolve(request);
  assert.deepEqual(result?.ops, [
    {
      op: "addField",
      field: {
        id: "textile",
        label: "Cloth type",
        kind: "select",
        required: false,
        options: ["Twill", "Satin", "Canvas"],
      },
    },
  ]);
  assert.deepEqual(result.refs, [
    { sourceId: "request-editor", quote: request },
  ]);
  for (const r of [
    request.replace("optional", "mandatory"),
    request + " Also remove the attendee name field.",
    request.replace("Canvas in that order", "Canvas if approved in that order"),
    request.replace("Satin, Canvas", "Satin or Canvas"),
    request.replace("Add an optional dropdown", "Remove the optional dropdown"),
  ])
    assert.equal(resolve(r), undefined, r);
});
test("an explicitly pending workshop-name choice seeks a human selection", () => {
  const request =
    "Rename the session to one of the two options from the planning note. We still have to pick between them.";
  assert.equal(requestPreflight(request, spec)?.code, "title_choice_pending");
  assert.equal(
    requestPreflight(
      "Rename the session to one of the two options from the planning note. We already chose Lantern Faces.",
      spec,
    ),
    undefined,
  );
  assert.equal(
    requestPreflight(request, spec, SCOPE_PATCH_REVISION),
    undefined,
  );
});
test("explicit concrete admission bypasses dispatch while the released protocol and parent discussion retain their original transport", async () => {
  const request = "Set the paid ticket price to $41.37.";
  const input = {
    requestId: "one",
    request,
    role: "editor" as const,
    head: 1,
    thread: [],
    data: {
      dataVersion: 0,
      paidConfirmed: 0,
      freeConfirmed: 0,
      paidQuotedCents: 0,
    },
    rules: initialRules(),
    spec,
    sources: sources(request).map((s) => ({ ...s, version: 1 })),
  };
  let dispatches = 0,
    reservations = 0;
  const p: Provider = {
    model: "fixture",
    reserve: async () => {
      reservations++;
    },
    run: async () => {
      dispatches++;
      return {
        text: JSON.stringify({
          kind: "clarification",
          question: "Which amount?",
          choices: [],
        }),
      };
    },
  };
  const direct = await interpret(p, "room", "editor", input);
  assert.equal(direct.code, "explicit_directive");
  assert.deepEqual(direct.attempts, []);
  assert.equal(direct.output?.kind, "proposal");
  assert.deepEqual([dispatches, reservations], [0, 0]);
  const prior = await interpret(
    p,
    "room",
    "editor",
    input,
    SCOPE_PATCH_REVISION,
  );
  assert.equal(prior.output?.kind, "clarification");
  assert.deepEqual([dispatches, reservations], [1, 1]);
  const parent = await interpret(p, "room", "editor", {
    ...input,
    previousRequest: "What if the sponsor agrees?",
  });
  assert.equal(parent.output?.kind, "clarification");
  assert.deepEqual([dispatches, reservations], [2, 2]);
});

test("qualifying or withdrawing one of nine direct or adjacent instructions always disables the shortcut", () => {
  const requests = [
    "Set the ticket price to $64.39",
    "Reserve fourteen free seats",
    "Limit attendance to 63",
    "Set the total workshop cost to $611.73",
    "Rename the workshop to “Fire Clay”",
    "We can accommodate fifty-four attendees at once. Change workshop capacity to that number",
    "I am changing the price shown to every future paid attendee. Enter $47.18",
    "New admissions, one person per booking: $31.60. Update the ticket price on the form",
    "Set the free places to 12",
  ];
  const suffixes = [
    " if the chair approves",
    " unless a sponsor pays",
    " only on weekdays",
    " for apprentices only",
    " for a two-person package",
    " plus an unconfirmed surcharge",
    " or stick with the current setting",
    " as a possible example",
    " and charge a deposit",
    " after tax",
    " except for group bookings",
    " but the decision is still pending",
  ];
  for (const r of requests) {
    assert.equal(resolve(r)?.kind, "proposal", r);
    for (const suffix of suffixes) {
      const request = r + suffix + ".";
      assert.equal(resolve(request), undefined, request);
    }
  }
});
test("the room persists a source-bound pending draft and original retry receipt, with no model binding or accepted edit", async () => {
  const store = createLocalStore();
  try {
    const api = createApi(createApp(store));
    const owner = (await api("/api/rooms", {})).body as {
      roomId: string;
      token: string;
    };
    const base = "/api/rooms/" + owner.roomId + "/";
    const body = {
      request: "Set the planned workshop expense to $777.21.",
      sourceIds: ["brief"],
      baseHead: 1,
      sourceVersions: { brief: 1 },
    };
    const key = crypto.randomUUID();
    const result = await api(base + "interpret", body, owner, key);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.deepEqual(await api(base + "interpret", body, owner, key), result);
    const state = (await api(base + "state", undefined, owner)).body;
    const draft = state.proposals.find(
      (p: any) => p.id === result.body.proposalId,
    );
    assert.equal(draft.mode, "explicit directive");
    assert.equal(draft.status, "pending");
    assert.equal(draft.author.id, state.actor.id);
    assert.equal(draft.request, body.request);
    assert.deepEqual(draft.inference.attempts, []);
    assert.equal(draft.inference.model, undefined);
    assert.equal(draft.inference.code, "explicit_directive");
    assert.deepEqual(draft.ops, [
      { op: "set", target: "expenseCents", value: 77721 },
    ]);
    assert.deepEqual(draft.anchors, [
      {
        sourceId: draft.sourceIds.find((id: string) =>
          id.startsWith("request-"),
        ),
        quote: body.request,
      },
    ]);
    assert.equal(state.spec.expenseCents, 65000);
    assert.equal(state.head, 1);
    await api(
      base + "source",
      {
        id: "brief",
        version: 1,
        title: "Winter Sheet",
        text: "Planned workshop expense: $626.65.",
      },
      owner,
    );
    assert.equal((await api(base + "interpret", body, owner)).status, 409);
    const carried = await api(
      base + "refresh",
      { proposalId: draft.id },
      owner,
    );
    assert.equal(carried.status, 409);
    assert.equal(carried.body.error.code, "stale_source");
  } finally {
    store.close();
  }
});
