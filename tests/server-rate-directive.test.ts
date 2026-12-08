import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultSpec,
  initialRules,
} from "../packages/semantic-engine/index.ts";
import { directRate } from "../server/rate-directive.ts";
import {
  DIRECTIVE_REVISION,
  PROMPT_REVISION,
  interpret,
} from "../server/ai.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi } from "./authority-client.ts";
const original = (text: string) => ({ id: "request-test", version: 1, text });
const brief = { id: "brief", version: 1, text: "The current price is $25." };
const read = (text: string) => directRate(text, [brief, original(text)], 2500);
const input = (request: string) => ({
  requestId: "price",
  request,
  role: "editor" as const,
  head: 1,
  spec: defaultSpec(),
  rules: initialRules(),
  thread: [],
  data: {
    dataVersion: 0,
    paidConfirmed: 0,
    freeConfirmed: 0,
    paidQuotedCents: 0,
  },
  sources: [brief, original(request)],
});
test("product, measure, currency and scope compose one standing fare with the contributor’s full original source", () => {
  const cases = [
    "Set the per-person workshop entry price to USD 42.87, per person. Even relatives book separately.",
    "Use 42.87 USD as the paid registration quote.",
    "Change the public admission fee from $25 to $42.87 for incoming registrations.",
    "I am editing the individual ticketing fee for future paid bookings. Enter $42.87.",
    "We agreed on 42.87 dollars per paying attendee. Update the form's ticket price for incoming bookings to match.",
    "Put $42.87 in the ticket price field. This amount is for one paid attendee.",
    "Earlier tickets were quoted at $19. Set the regular admission fee to $42.87.",
    "42.87 USD is not an instruction.",
  ];
  for (const q of cases.slice(0, -1)) {
    const result = read(q);
    assert.ok(result, q);
    assert.deepEqual(
      result.ops,
      [{ op: "set", target: "priceCents", value: 4287 }],
      q,
    );
    assert.deepEqual(result.refs, [{ sourceId: "request-test", quote: q }], q);
  }
  assert.equal(read(cases.at(-1)!), undefined);
});
test("a verified rate does not discard a condition, restricted attendee, currency, another edit, withdrawal or comparison point", () => {
  const requests = [
    "Set the individual ticketing fee to $42.87",
    "Use $42.87 as the standard workshop admission rate",
    "Set the paid seat quote from $25 to $42.87",
  ];
  const qualifiers = [
    " if we get approval",
    " just for teachers",
    " for one specific guest",
    " before tax",
    " as a draft example",
    " per household",
    " until the first eight seats sell",
    " if we book the hall",
    " unless the council objects",
    " as a quotation for another event",
    " for the next booking only",
    " plus the kit fee",
    " or use the previous amount",
    " and charge a deposit",
    " and add a registration question",
    " for tickets already issued",
    " in Canadian dollars",
  ];
  for (const r of requests) {
    assert.ok(read(r + "."), r);
    for (const modifier of qualifiers) {
      for (const q of [
        r + modifier + ".",
        r + ". Correction:" + modifier + ".",
      ])
        assert.equal(read(q), undefined, q);
    }
  }
  for (const q of [
    "Use the new ticket fee from the rates sheet.",
    "Set the individual ticketing fee from $28 to $42.87.",
    "Lower the paid seat quote to $42.87.",
    "Set the paid ticket quote to $25.",
    "I heard the new individual ticketing fee is $42.87.",
    "What would happen if we set the paid seat quote to $42.87?",
    "Set the paid seat quote to $42.87. Actually, keep it at $25.",
    "The registration fee is $42.87. We have not approved it.",
    "Use $42.87 for that thing.",
    "Approved fee: $42.87. Use it.",
    "Issue the next visitor a ticket for $42.87.",
    "At the other event, set paid admission to $42.87.",
  ])
    assert.equal(read(q), undefined, q);
});
test("a distinct, truncated, revised, or unrelated selected source cannot certify the contributor’s direct assignment", () => {
  const q = "Set the paid seat quote to $42.87.",
    r = original(q);
  for (const sources of [
    [{ ...r, text: "A different request" }],
    [{ ...r, id: "invoice" }],
    [{ ...r, version: 2 }],
    [{ ...r, truncated: true }],
    [{ ...brief, version: 2 }, r],
    [
      brief,
      {
        id: "notice",
        version: 1,
        text: "A restricted student rate of $42.87.",
      },
      r,
    ],
  ]) {
    assert.equal(directRate(q, sources, 2500), undefined);
  }
});
test("the exact old protocol still dispatches and new verified field names produce zero-attempt drafts, including when the model is unavailable", async () => {
  const q = "Set the individual ticketing fee to $42.87.";
  let reservations = 0,
    calls = 0;
  const mock = {
    model: "fixture",
    supportsReadbacks: true,
    reserve: async () => {
      reservations++;
    },
    run: async () => {
      calls++;
      return { text: JSON.stringify({ ask: "Which amount?" }) };
    },
  };
  const prior = await interpret(
    mock,
    "room",
    "editor",
    input(q),
    DIRECTIVE_REVISION,
  );
  assert.equal(prior.output?.kind, "clarification");
  assert.deepEqual([reservations, calls], [1, 1]);
  const next = await interpret(
    mock,
    "room",
    "editor",
    input(q),
    PROMPT_REVISION,
  );
  assert.equal(next.code, "explicit_directive");
  assert.deepEqual(next.attempts, []);
  assert.deepEqual([reservations, calls], [1, 1]);
  const revised = await interpret(mock, "room", "editor", {
    ...input(q),
    previousRequest: "Is this only for the group?",
  });
  assert.notEqual(revised.code, "explicit_directive");
  assert.deepEqual([reservations, calls], [2, 2]);
  const store = createLocalStore();
  try {
    const api = createApi(createApp(store)),
      owner = (await api("/api/rooms", {})).body as {
        roomId: string;
        token: string;
      };
    const root = "/api/rooms/" + owner.roomId + "/",
      payload = {
        request: q,
        sourceIds: ["brief"],
        sourceVersions: { brief: 1 },
        baseHead: 1,
      },
      key = crypto.randomUUID();
    assert.equal((await api(root + "interpret", payload)).status, 401);
    const newDraft = await api(root + "interpret", payload, owner, key);
    assert.equal(newDraft.status, 200, JSON.stringify(newDraft));
    assert.deepEqual(
      await api(root + "interpret", payload, owner, key),
      newDraft,
    );
    const state = (await api(root + "state", undefined, owner)).body,
      p = state.proposals.find((r: any) => r.id === newDraft.body.proposalId);
    assert.equal(p.status, "pending");
    assert.equal(p.mode, "explicit directive");
    assert.equal(p.author.id, state.actor.id);
    assert.equal(p.inference.promptRevision, PROMPT_REVISION);
    assert.deepEqual(p.inference.attempts, []);
    assert.deepEqual(p.ops, [{ op: "set", target: "priceCents", value: 4287 }]);
    assert.equal(p.anchors[0].quote, q);
    assert.equal(p.sourceVersions[p.anchors[0].sourceId], 1);
    assert.equal(state.spec.priceCents, 2500);
    assert.equal(state.head, 1);
    assert.equal(
      (await api(root + "preview", { proposalIds: [p.id] }, owner)).status,
      200,
    );
  } finally {
    store.close();
  }
});
