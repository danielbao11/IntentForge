import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import {
  SOURCE_AUTHORITY_REVISION,
  SOURCE_PROOF_REVISION,
} from "../server/ai.ts";

const original =
  "Several of our neighbors want to attend but cannot afford a ticket. Could the workshop have 13 free places in total so they can join us?";
async function workshop(
  revision: string,
  reply: (body: string) => unknown = () => ({ edits: [["freePlaces", "13"]] }),
) {
  let attempts = 0,
    reservations = 0;
  // The original capture retained its validation error, not the model's raw JSON.
  // This synthetic reply exhibits that precise missing-third-tuple-element error.
  const store = createLocalStore();
  const app = createApp(store, {
    interpreterRevision: revision as typeof SOURCE_PROOF_REVISION,
    provider: {
      model: "fixture:reviewer-contract",
      supportsReadbacks: true,
      async reserve() {
        reservations++;
      },
      async run(_system, body) {
        attempts++;
        return { text: JSON.stringify(reply(body)) };
      },
    },
  });
  async function send(path: string, body?: unknown, token?: string) {
    const reply = await app.fetch(
      new Request("http://local/api/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
          ...(token && { Authorization: "Bearer " + token }),
        },
        ...(body && { body: JSON.stringify(body) }),
      }),
    );
    return { status: reply.status, body: (await reply.json()) as any };
  }
  const session = (await send("rooms", {})).body;
  const room = (path: string, body?: unknown, token = session.token) =>
    send("rooms/" + session.roomId + "/" + path, body, token);
  const invited = (
    await room("invite", { role: "editor", name: "Example contributor" })
  ).body;
  const editor = (await send("join", { code: invited.code })).body;
  async function ask(request: string, extra = {}) {
    const start = attempts;
    const answer = await room(
      "interpret",
      { request, sourceIds: ["brief"], baseHead: 1, ...extra },
      editor.token,
    );
    const state = (await room("state", undefined, editor.token)).body;
    const p = state.proposals.find((p: any) => p.id === answer.body.proposalId);
    assert.equal(state.head, 1);
    assert.equal(state.spec.freePlaces, 8);
    assert.equal(state.approvals.length, 0);
    assert.equal(reservations, attempts);
    if (p) {
      assert.equal(p.author.id, state.actor.id);
      assert.equal(p.author.role, "editor");
      assert.equal(p.inference.promptRevision, revision);
    }
    return { p, room, state, answer, attempts: attempts - start };
  }
  return { ask, room, close: () => store.close() };
}

test("the original 23 failure and 23.1 pending edit travel through the normal authenticated endpoint", async () => {
  const baseline = await workshop(SOURCE_PROOF_REVISION),
    fix = await workshop(SOURCE_AUTHORITY_REVISION);
  try {
    const old = await baseline.ask(original);
    assert.equal(old.attempts, 1);
    assert.equal(old.p.status, "error");
    assert.equal(old.p.inference.code, "invalid_model_output");
    assert.match(old.p.interpretation, /target, copied value and passage ID/);
    const got = await fix.ask(original);
    assert.equal(got.p.status, "pending");
    assert.equal(got.attempts, 0);
    assert.deepEqual(got.p.ops, [
      { op: "set", target: "freePlaces", value: 13 },
    ]);
    assert.equal(got.p.anchors[0].quote, original.split(". ")[1]);
    const doc = got.state.sources.find(
      (s: any) => s.id === got.p.anchors[0].sourceId,
    );
    assert.equal(doc.text, original);
    assert.equal(got.p.sourceVersions[doc.id], 1);
    const preview = await got.room("preview", { proposalIds: [got.p.id] });
    assert.equal(preview.body.witness.balanceCents, 2500);
    const refused = await fix.ask(original, { baseHead: 0 });
    assert.equal(refused.answer.status, 409);
    assert.equal(refused.answer.body.error.code, "stale_proposal");
    assert.equal(refused.attempts, 0);
  } finally {
    baseline.close();
    fix.close();
  }
});

test("room-wide free-place requests derive a new amount; unchanged or oversized totals ask a question", async () => {
  const fix = await workshop(SOURCE_AUTHORITY_REVISION);
  try {
    for (const [text, n] of [
      ["Could our workshop offer 17 complimentary seats overall?", 17],
      ["Would you please set aside a total of twenty-one free spots?", 21],
      ["Can we reserve six no-charge seats across the whole workshop?", 6],
      ["Would you update the total number of free places to 27?", 27],
    ] as const) {
      const r = await fix.ask(text);
      assert.equal(r.p.status, "pending", text);
      assert.equal(r.attempts, 0);
      assert.deepEqual(r.p.ops, [
        { op: "set", target: "freePlaces", value: n },
      ]);
      assert.equal(r.p.anchors[0].quote, text);
    }
    for (const value of [8, 48]) {
      const r = await fix.ask(
        "Could the workshop have " + value + " free seats in total?",
      );
      assert.equal(r.p.status, "clarification");
      assert.deepEqual(r.p.ops, []);
      assert.equal(r.attempts, 0);
    }
  } finally {
    fix.close();
  }
});

test("a polite modal alone cannot supply global authority, and an unrelated failure stays a failure", async () => {
  const old = await workshop(SOURCE_PROOF_REVISION),
    fix = await workshop(SOURCE_AUTHORITY_REVISION);
  try {
    for (const text of [
      "Could the workshop afford to have 13 free places in total?",
      "Could the workshop have 13 free places in total until Friday?",
      "Could the workshop have 13 free places in total if a sponsor pays?",
      "Could the workshop hold 13 free places for my sister?",
      "Could the workshop have 13 free places in total or 15 instead?",
      "We are only checking feasibility. Could the workshop have 13 free places in total?",
      "Do not submit this. Could the workshop have 13 free places in total?",
      "Could we hold 12 free places in total? Please send an invoice.",
      "Could our attendees enjoy the room acoustics?",
    ]) {
      const a = await old.ask(text),
        b = await fix.ask(text);
      assert.notEqual(b.p.status, "pending", text);
      assert.deepEqual(b.p.ops, []);
      assert.equal(b.p.status, a.p.status);
      assert.equal(b.attempts, a.attempts);
    }
  } finally {
    old.close();
    fix.close();
  }
});

test("an independently grounded repair reuses the attempted reply and a conditional model edit requests clarification", async () => {
  const native = (body: string) => {
    const evidence = JSON.parse(body).passages;
    const cited = Object.keys(evidence).find((id) =>
      evidence[id][2].includes("could admit 52"),
    );
    return { edits: [["capacity", "52", cited]] };
  };
  const request =
    "Seat decision mentions 52 attendees. Update our room’s capacity using that document.";
  const texts = {
    id: "seats",
    title: "Seat decision",
    version: 0,
    text: "With two operators we could admit 52. The second is unconfirmed and there is no approved one-operator figure.",
  };
  const old = await workshop(SOURCE_PROOF_REVISION, native),
    fix = await workshop(SOURCE_AUTHORITY_REVISION, native);
  try {
    for (const service of [old, fix])
      assert.equal((await service.room("source", texts)).status, 200);
    const statement =
      "There is one item for the room planner. With two operators we could admit 52. The second is unconfirmed and there is no approved one-operator figure.";
    const before = await old.ask(statement);
    const after = await fix.ask(statement);
    assert.equal(
      before.p.status,
      "pending",
      JSON.stringify({
        status: before.p.status,
        code: before.p.inference.code,
        reason: before.p.interpretation,
      }),
    );
    assert.equal(before.attempts, 1);
    assert.equal(after.p.status, "clarification");
    assert.equal(after.p.inference.code, "capacity_authority_unclear");
    assert.equal(after.attempts, 1);
    assert.deepEqual(after.p.ops, []);
    assert.equal(after.state.spec.capacity, 40);
    const named = await fix.ask(request, { sourceIds: ["seats"] });
    assert.equal(named.p.status, "clarification");
    assert.deepEqual(named.p.ops, []);
  } finally {
    old.close();
    fix.close();
  }
  const corrected = await workshop(SOURCE_AUTHORITY_REVISION, () => ({
      ask: "Which setting do you mean?",
    })),
    prior = await workshop(SOURCE_PROOF_REVISION, () => ({
      ask: "Which setting do you mean?",
    }));
  try {
    const note =
      "The museum is preparing a printing workshop in the binding room. Enter $901.32 as the whole workshop cost.";
    const a = await prior.ask(note),
      b = await corrected.ask(note);
    assert.notEqual(a.p.status, "pending");
    assert.equal(b.p.status, "pending");
    assert.equal(b.p.inference.code, "source_verified_edit");
    assert.equal(a.attempts, 1);
    assert.equal(b.attempts, 1);
    assert.deepEqual(b.p.ops, [
      { op: "set", target: "expenseCents", value: 90132 },
    ]);
    assert.equal(
      b.p.anchors[0].quote,
      "Enter $901.32 as the whole workshop cost.",
    );
    assert.equal(b.state.spec.expenseCents, 65000);
  } finally {
    prior.close();
    corrected.close();
  }
});
