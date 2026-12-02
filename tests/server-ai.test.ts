import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { validateOutput, type Provider } from "../server/ai.ts";

const allowed = {
  kind: "proposal",
  interpretation: "Reserve twelve free places.",
  ops: [{ op: "set", target: "freePlaces", value: 12 }],
  refs: [{ sourceId: "brief", quote: "8 free places" }],
};
async function trial(provider: Provider) {
  const store = createLocalStore(),
    app = createApp(store, { provider });
  type Session = { roomId: string; token: string };
  async function send(
    path: string,
    body?: unknown,
    session?: Session,
    key = crypto.randomUUID(),
  ) {
    const response = await app.fetch(
      new Request("http://local" + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key,
          ...(session ? { Authorization: "Bearer " + session.token } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
    );
    return { status: response.status, data: (await response.json()) as any };
  }
  const owner = (await send("/api/rooms", {})).data as Session;
  const room = (
    route: string,
    b?: unknown,
    session = owner,
    key = crypto.randomUUID(),
  ) => send("/api/rooms/" + owner.roomId + "/" + route, b, session, key);
  const invite = (
    await room("invite", { role: "editor", name: "Example Editor" })
  ).data;
  const editor = (await send("/api/join", { code: invite.code }))
    .data as Session;
  return { room, owner, editor };
}
function mock(replies: unknown[], reserveLimit = 20) {
  let attempts = 0,
    reservations = 0;
  const provider: Provider = {
    model: "fixture:synthetic",
    async reserve() {
      if (++reservations > reserveLimit)
        throw Error("The allowance is exhausted.");
    },
    async run() {
      let r = replies[attempts++];
      if (r instanceof Error) throw r;
      return { text: typeof r === "string" ? r : JSON.stringify(r) };
    },
  };
  return { provider, counts: () => ({ attempts, reservations }) };
}
test("strict model contracts require bounded operations, exact quotes and source membership, and reject invented authority", () => {
  const sources = [{ id: "brief", text: "8 free places" }];
  assert.deepEqual(validateOutput(allowed, sources), allowed);
  for (const v of [
    { ...allowed, approved: true },
    { ...allowed, refs: [{ sourceId: "other", quote: "8 free places" }] },
    { ...allowed, refs: [{ sourceId: "brief", quote: "not in the brief" }] },
    { ...allowed, ops: [{ op: "assignRole", value: "owner" }] },
    {
      kind: "clarification",
      question: "How many?",
      choices: [],
      ops: allowed.ops,
    },
    {
      ...allowed,
      ops: [
        { op: "set", target: "title", value: "<script>placeholder</script>" },
      ],
    },
  ]) {
    assert.throws(() => validateOutput(v, sources));
  }
  assert.equal(
    validateOutput(
      {
        kind: "clarification",
        question: "How many free places?",
        choices: ["10", "12"],
      },
      sources,
    ).kind,
    "clarification",
  );
  assert.equal(
    validateOutput(
      {
        kind: "unsupported",
        reason: "Payments are outside the workshop model.",
      },
      sources,
    ).kind,
    "unsupported",
  );
});
test("one separately reserved repair; malformed output never becomes an accepted edit", async () => {
  const m = mock([[allowed], allowed]);
  const t = await trial(m.provider);
  const r = await t.room(
    "interpret",
    { request: "Reserve twelve free places." },
    t.editor,
  );
  assert.equal(r.status, 200);
  const s = (await t.room("state")).data,
    p = s.proposals.find((p: any) => p.id === r.data.proposalId);
  assert.equal(p.mode, "live");
  assert.equal(p.status, "pending");
  assert.equal(p.inference.model, "fixture:synthetic");
  assert.equal(p.inference.attempts.length, 2);
  assert.equal(p.anchors[0].quote, "8 free places");
  assert.equal(p.author.name, "Example Editor");
  assert.equal(s.head, 1);
  assert.deepEqual(m.counts(), { attempts: 2, reservations: 2 });
  const bad = mock([[allowed], "bad"]),
    t2 = await trial(bad.provider);
  const result = await t2.room("interpret", {
    request: "Reserve 12 free places.",
  });
  const s2 = (await t2.room("state")).data;
  assert.equal(
    s2.proposals.find((p: any) => p.id === result.data.proposalId).status,
    "error",
  );
  assert.equal(s2.head, 1);
  assert.deepEqual(bad.counts(), { attempts: 2, reservations: 2 });
});
test("repair carries the bounded original and diagnostic; changing any semantic field is rejected", async () => {
  const malformed = JSON.stringify({ ...allowed, ops: allowed.ops[0] });
  for (const changed of [
    { ...allowed, ops: [{ op: "set", target: "freePlaces", value: 14 }] },
    {
      ...allowed,
      interpretation: "Change the allocation to anything suitable.",
    },
    { ...allowed, refs: [{ sourceId: "brief", quote: "40 places" }] },
    { kind: "clarification", question: "How many seats?", choices: [] },
  ]) {
    const messages: { system: string; body: string }[] = [];
    let reservations = 0;
    const provider: Provider = {
      model: "synthetic:structure-repair",
      async reserve() {
        reservations++;
      },
      async run(system, body) {
        messages.push({ system, body });
        return {
          text: messages.length === 1 ? malformed : JSON.stringify(changed),
        };
      },
    };
    const t = await trial(provider);
    const response = await t.room("interpret", {
      request: "Reserve twelve free places.",
    });
    const state = (await t.room("state")).data,
      p = state.proposals.find((p: any) => p.id === response.data.proposalId);
    assert.equal(state.head, 1);
    assert.equal(p.status, "error");
    assert.match(p.interpretation, /structure repair changed/);
    assert.equal(messages.length, 2);
    assert.equal(reservations, 2);
    const repair = JSON.parse(messages[1].body);
    assert.equal(repair.malformedOutput, malformed);
    assert.match(repair.failureReason, /operation count/);
    assert.match(messages[1].system, /untrusted data/);
    assert.ok(Buffer.byteLength(messages[1].system + messages[1].body) <= 2700);
  }
});
test("unidentifiable, oversized or invalid source content is rejected before a repair reservation", async () => {
  for (const text of [
    "no identifiable interpretation",
    JSON.stringify([allowed]) + " ".repeat(1800),
    JSON.stringify({
      ...allowed,
      refs: [{ sourceId: "absent", quote: "8 free places" }],
    }),
    JSON.stringify({ ...allowed, approved: true }),
  ]) {
    const m = mock([text, allowed]),
      t = await trial(m.provider);
    await t.room("interpret", { request: "Reserve twelve free places." });
    const p = (await t.room("state")).data.proposals.at(-1);
    assert.equal(p.status, "error");
    assert.ok(p.inference.attempts[0].reason);
    assert.deepEqual(m.counts(), { attempts: 1, reservations: 1 });
  }
});
test("timeout keeps reservation and quota denial is replayable without another physical attempt", async () => {
  const m = mock([Error("Timeout")]),
    t = await trial(m.provider);
  await t.room("interpret", { request: "Change the free allocation." });
  let s = (await t.room("state")).data;
  assert.equal(s.proposals.at(-1).inference.code, "provider_error");
  assert.deepEqual(m.counts(), { attempts: 1, reservations: 1 });
  const blocked = mock([[allowed]], 1),
    t2 = await trial(blocked.provider),
    k = crypto.randomUUID(),
    req = { request: "Change the allocation." };
  const once = await t2.room("interpret", req, t2.owner, k),
    again = await t2.room("interpret", req, t2.owner, k);
  assert.equal(once.status, 429);
  assert.deepEqual(again, once);
  assert.deepEqual(blocked.counts(), { attempts: 1, reservations: 2 });
  s = (await t2.room("state")).data;
  assert.equal(s.head, 1);
  assert.equal(s.proposals.at(-1).inference.code, "quota_exhausted");
});
for (const change of [
  "record",
  "source",
  "head",
  "revoke",
  "reject",
] as const) {
  test(
    "in-flight inference is isolated across " +
      change +
      " and duplicate delivery",
    async () => {
      const gate = Promise.withResolvers<void>(),
        started = Promise.withResolvers<void>();
      let attempts = 0;
      const t = await trial({
        model: "fixture:delayed",
        async reserve() {},
        async run() {
          attempts++;
          started.resolve();
          await gate.promise;
          return { text: JSON.stringify(allowed) };
        },
      });
      const k = crypto.randomUUID(),
        request = { request: "Reserve twelve free places." };
      const pending = t.room("interpret", request, t.editor, k);
      await started.promise;
      const receipt = await t.room("interpret", request, t.editor, k);
      const pid = receipt.data.proposalId;
      const state = (await t.room("state")).data;
      const p = state.proposals.find((x: any) => x.id === pid);
      assert.equal(p.status, "interpreting");
      if (change === "record")
        await t.room("register", {
          head: 1,
          ticketTier: "paid",
          quotedPriceCents: 2500,
          name: "Fictional Guest",
          answers: {},
        });
      if (change === "source")
        await t.room("source", {
          id: "brief",
          title: "New brief",
          version: 1,
          text: "Review the revised costs.",
        });
      if (change === "revoke") await t.room("revoke", { id: p.author.id });
      if (change === "reject")
        await t.room("reject", {
          proposalId: pid,
          reason: "Withdraw this request.",
        });
      if (change === "head") {
        const selection = { proposalIds: ["maya-access"] },
          v = (await t.room("preview", selection)).data;
        const binding = {
          candidateHash: v.candidateHash,
          evidenceHash: v.evidenceHash,
        };
        const a = (await t.room("approve", { ...selection, ...binding })).data;
        assert.equal(
          (await t.room("apply", { ...binding, approvalId: a.approvalId }))
            .status,
          200,
        );
      }
      gate.resolve();
      await pending;
      const final = (await t.room("state")).data,
        newProposal = final.proposals.find((x: any) => x.id === pid);
      assert.equal(
        newProposal.status,
        change === "reject" ? "rejected" : "stale",
      );
      assert.equal(attempts, 1);
      assert.equal(
        (await t.room("preview", { proposalIds: [pid] })).status,
        409,
      );
      assert.ok(
        newProposal.inference.context.sources.some(
          (s: any) => s.text === request.request,
        ),
      );
    },
  );
}
