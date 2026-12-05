import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createApp, type Options } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { reserveAttempt } from "../server/store.ts";
import { acceptedRuleSource, type Room } from "../web/src/types.ts";

type Session = { roomId: string; token: string };
type Body = Record<string, unknown>;
async function setup(options: Options = {}, path = ":memory:") {
  const store = createLocalStore(path),
    app = createApp(store, options);
  async function api(
    path: string,
    body?: Body,
    session?: Session,
    key = crypto.randomUUID(),
    headers: Record<string, string> = {},
  ) {
    const r = await app.fetch(
      new Request("http://local" + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key,
          ...(session ? { Authorization: "Bearer " + session.token } : {}),
          ...headers,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
    );
    return { status: r.status, body: (await r.json()) as Record<string, any> };
  }
  const initial = await api("/api/rooms", {});
  assert.equal(initial.status, 201);
  const owner = initial.body as Session;
  function call(
    endpoint: string,
    body?: Body,
    session = owner,
    key = crypto.randomUUID(),
  ) {
    return api(
      "/api/rooms/" + session.roomId + "/" + endpoint,
      body,
      session,
      key,
    );
  }
  async function invite(role = "editor", name = "Guest") {
    const invited = await call("invite", { role, name });
    assert.equal(invited.status, 200);
    const joined = await api("/api/join", { code: invited.body.code });
    assert.equal(joined.status, 200);
    assert.equal(
      (await api("/api/join", { code: invited.body.code })).status,
      403,
    );
    return joined.body as Session;
  }
  async function approval(selection: Body) {
    const { body: v, status } = await call("preview", selection);
    assert.equal(status, 200);
    assert.equal(v.ok, true);
    const hashes = {
      candidateHash: v.candidateHash,
      evidenceHash: v.evidenceHash,
    };
    const a = await call("approve", { ...selection, ...hashes });
    assert.equal(a.status, 200);
    return { ...hashes, approvalId: a.body.approvalId };
  }
  async function apply(selection: Body) {
    const a = await approval(selection);
    const c = await call("apply", a);
    assert.equal(c.status, 200);
    return c.body;
  }
  async function propose(request: string, ops: unknown[], session = owner) {
    const p = await call("propose", { request, ops }, session);
    assert.equal(p.status, 200);
    return p.body.proposalId;
  }
  return { store, app, api, owner, call, invite, approval, apply, propose };
}
const pair = { proposalIds: ["maya-access", "leo-cost"] };
const alternative = {
  ...pair,
  alternative: "price",
  rationale: "Keep twelve free places and fund the stated costs.",
};
const ticket = {
  name: "Example Guest",
  ticketTier: "paid",
  head: 1,
  quotedPriceCents: 2500,
  answers: {},
};

test("bootstrap retries recover one admitted room and its original active session", async () => {
  const key = () => randomBytes(32).toString("base64url");
  const t = await setup();
  const ownerKey = key();
  const [first, concurrent] = await Promise.all([
    t.api("/api/rooms", { bootstrapKey: ownerKey }),
    t.api("/api/rooms", { bootstrapKey: ownerKey }),
  ]);
  assert.equal(first.status, 201);
  assert.deepEqual(concurrent, first);
  const owner = first.body as Session;
  const meter = t.store.rows(
    "SELECT count FROM meters WHERE k LIKE 'create/all/%'",
  )[0];
  assert.equal(meter.count, 2); // setup created one legacy room.
  const {
    body: { code },
  } = await t.call("invite", { role: "editor", name: "Example editor" }, owner);
  const editorKey = key();
  const [accepted, retry] = await Promise.all([
    t.api("/api/join", { code, bootstrapKey: editorKey }),
    t.api("/api/join", { code, bootstrapKey: editorKey }),
  ]);
  assert.equal(accepted.status, 200);
  assert.deepEqual(accepted, retry);
  const editor = accepted.body as Session;
  const { body: state } = await t.call("state", undefined, editor);
  assert.equal(state.actor.role, "editor");
  const events = await t.call("events?after=0", undefined, owner);
  assert.equal(
    events.body.events.filter(
      (e: { type: string }) => e.type === "session.joined",
    ).length,
    1,
  );
  assert.equal(
    (await t.api("/api/join", { code, bootstrapKey: key() })).status,
    403,
  );
  const second = await t.call(
    "invite",
    { role: "viewer", name: "Example observer" },
    owner,
  );
  assert.equal(
    (
      await t.api("/api/join", {
        code: second.body.code,
        bootstrapKey: editorKey,
      })
    ).status,
    409,
  );
  const dump = JSON.stringify(
    ["rooms", "admissions", "events", "retries", "meters"].map((table) =>
      t.store.rows("SELECT * FROM " + table),
    ),
  );
  for (const secret of [
    ownerKey,
    editorKey,
    owner.token,
    editor.token,
    code.split(".")[1],
    second.body.code.split(".")[1],
  ])
    assert.equal(dump.includes(secret), false);
  assert.ok(!JSON.stringify(state).includes("keyHash"));
  assert.equal(
    (await t.call("revoke", { id: state.actor.id }, owner)).status,
    200,
  );
  assert.equal(
    (await t.api("/api/join", { code, bootstrapKey: editorKey })).status,
    403,
  );
  assert.equal((await t.call("state", undefined, editor)).status, 403);
  const recovered = await t.api("/api/rooms", { bootstrapKey: ownerKey });
  assert.deepEqual(recovered, first);
  assert.equal(
    (await t.call("state", undefined, recovered.body as Session)).body.access
      .length,
    2,
  );
  assert.equal(
    (await t.api("/api/rooms", { bootstrapKey: "short" })).status,
    422,
  );
});

test("both submission paths check draft versions before storing a request or reserving inference", async () => {
  let reservations = 0;
  const t = await setup({
    provider: {
      model: "synthetic-draft-check",
      reserve: async () => {
        reservations++;
      },
      run: async () => {
        throw Error("The stale request reached the provider.");
      },
    },
  });
  const editor = await t.invite();
  assert.equal(
    (
      await t.call("source", {
        id: "cost-note",
        title: "Expense update",
        text: "The revised expense is $725.",
        version: 1,
      })
    ).status,
    200,
  );
  const pins = { brief: 1, "cost-note": 1 };
  const before = (await t.call("state")).body;
  for (const route of ["interpret", "propose"]) {
    const payload = {
      request: "Ask attendees about experience.",
      sourceIds: ["cost-note"],
      ...(route === "propose" ? { preset: "experience" } : {}),
    };
    const staleSource = await t.call(
      route,
      { ...payload, baseHead: 1, sourceVersions: pins },
      editor,
    );
    assert.equal(staleSource.status, 409);
    assert.equal(staleSource.body.error.code, "stale_source");
    const staleHead = await t.call(
      route,
      { ...payload, baseHead: 0, sourceVersions: { ...pins, "cost-note": 2 } },
      editor,
    );
    assert.equal(staleHead.status, 409);
    assert.equal(staleHead.body.error.code, "stale_proposal");
  }
  const after = (await t.call("state")).body;
  assert.equal(after.seq, before.seq);
  assert.deepEqual(after.proposals, before.proposals);
  assert.deepEqual(after.sourceHistory, before.sourceHistory);
  assert.equal(reservations, 0);
});
test("three actual checks, portable counterexample, authorized decision replacement and lineage", async () => {
  const t = await setup();
  const p = await t.call("preview", pair);
  assert.deepEqual(
    p.body.individual.map((i: any) => i.balanceCents),
    [5000, 5000],
  );
  assert.equal(p.body.witness.balanceCents, -5000);
  assert.equal(p.body.base.balanceCents, 15000);
  assert.equal(p.body.ok, false);
  assert.equal(
    (
      await t.call("approve", {
        ...pair,
        candidateHash: p.body.candidateHash,
        evidenceHash: p.body.evidenceHash,
      })
    ).status,
    422,
  );
  const exp = await t.call("export", pair);
  assert.equal(exp.body.format, "intentforge-counterexample/v2");
  assert.ok(!JSON.stringify(exp.body).includes(t.owner.roomId));
  for (const [alternative, expected] of [
    ["free", 10],
    ["expense", 70000],
    ["price", 2700],
  ]) {
    assert.equal(
      (await t.call("preview", { ...pair, alternative })).body.alternativeValue,
      expected,
    );
  }
  const r = await t.apply(alternative);
  assert.equal(r.head, 2);
  const state = (await t.call("state")).body;
  assert.equal(state.rules.price.version, 2);
  assert.equal(state.rules.price.valueCents, 2700);
  assert.equal(state.revisions[0].rules.price.valueCents, 2500);
  assert.equal(state.revisions[1].rationale, alternative.rationale);
  const priceSource = state.rules.price.sourceId;
  assert.equal(state.revisions[1].sourceVersions[priceSource], 1);
  // A shipped 1.0.0 room has the immutable decision document but lacks its
  // source pin on the revision that created it. A mutable brief still needs a pin.
  const legacy = structuredClone(state) as Room;
  delete legacy.revisions[1].sourceVersions[priceSource];
  assert.equal(acceptedRuleSource(legacy, "price", 2)?.id, priceSource);
  assert.equal(acceptedRuleSource(legacy, "price", 1)?.id, "brief");
  delete legacy.revisions[0].sourceVersions.brief;
  assert.equal(acceptedRuleSource(legacy, "budget", 2), undefined);
  assert.equal(state.revisions[1].spec.freePlaces, 12);
  assert.equal(state.revisions[1].spec.expenseCents, 75000);
  assert.equal(
    (await t.call("register", ticket)).body.error.code,
    "terms_changed",
  );
  assert.equal(
    (await t.call("register", { ...ticket, head: 2, quotedPriceCents: 2700 }))
      .body.registration.quotedPriceCents,
    2700,
  );
});
test("changed quotes invalidate a pinned $27 candidate; newest valid alternative cannot inherit its approval", async () => {
  const t = await setup(),
    a = await t.approval(alternative);
  await Promise.all(
    Array.from({ length: 4 }, () => t.call("register", ticket)),
  );
  const result = await t.call("apply", a);
  assert.equal(result.status, 409);
  assert.equal(result.body.error.code, "stale_evidence");
  assert.match(result.body.error.message, /-\$2\.00/);
  const pinned = await t.call("preview", {
    ...alternative,
    alternativeValue: 2700,
  });
  assert.equal(pinned.body.witness.balanceCents, -200);
  assert.equal(pinned.body.ok, false);
  assert.notEqual(a.evidenceHash, pinned.body.evidenceHash);
  assert.equal(a.candidateHash, pinned.body.candidateHash);
  assert.equal(
    (
      await t.call("approve", {
        ...alternative,
        candidateHash: a.candidateHash,
        evidenceHash: a.evidenceHash,
      })
    ).status,
    409,
  );
  const state = (await t.call("state")).body;
  assert.equal(state.head, 1);
  assert.ok(state.registrations.every((x: any) => x.quotedPriceCents === 2500));
});
test("same-base independent editors, viewer and cross-room controls, origin guards and revoked session", async () => {
  const t = await setup(),
    a = await t.invite("editor", "Example A"),
    b = await t.invite("editor", "Example B"),
    v = await t.invite("viewer", "Observer");
  const p = await t.propose(
    "Reserve twelve free places.",
    [{ op: "set", target: "freePlaces", value: 12 }],
    a,
  );
  const q = await t.propose(
    "Adjust expense.",
    [{ op: "set", target: "expenseCents", value: 75000 }],
    b,
  );
  const view = (await t.call("preview", { proposalIds: [p, q] }, v)).body;
  assert.equal(view.witness.balanceCents, -5000);
  const sa = (await t.call("state", undefined, a)).body.actor,
    sb = (await t.call("state", undefined, b)).body.actor;
  assert.notEqual(sa.id, sb.id);
  assert.equal((await t.call("approve", {}, a)).status, 403);
  assert.equal((await t.call("register", ticket, v)).status, 403);
  assert.equal(
    (await t.call("propose", { request: "Try", actor: sa }, b)).body.error.code,
    "unknown_field",
  );
  assert.equal(
    (
      await t.call(
        "comment",
        { proposalId: p, kind: "objection", text: "Please clarify." },
        b,
      )
    ).status,
    200,
  );
  assert.equal((await t.call("state")).body.head, 1);
  const isolated = (await t.api("/api/rooms", {})).body as Session;
  assert.equal(
    (
      await t.api(
        "/api/rooms/" + isolated.roomId + "/state",
        undefined,
        t.owner,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await t.api("/api/rooms", {}, undefined, crypto.randomUUID(), {
        Origin: "https://different.example",
      })
    ).status,
    403,
  );
  const before = await t.call("state", undefined, v);
  assert.equal(before.body.sessions, undefined);
  assert.equal(before.body.access, undefined);
  assert.ok(!JSON.stringify(before).includes(a.token));
  await t.call("revoke", { id: sa.id });
  assert.equal((await t.call("state", undefined, a)).status, 403);
  assert.equal((await t.call("state", undefined, b)).status, 200);
});
test("clarification retains thread, changes require fresh source evidence and revision consent", async () => {
  const t = await setup(),
    ed = await t.invite();
  const original = await t.call(
    "propose",
    { preset: "clarify", request: "More access, please." },
    ed,
  );
  const pid = original.body.proposalId;
  assert.equal((await t.call("preview", { proposalIds: [pid] })).status, 409);
  await t.call("comment", {
    proposalId: pid,
    kind: "question",
    text: "How many?",
  });
  const next = await t.call(
    "propose",
    {
      parentId: pid,
      request: "Twelve free places.",
      ops: [{ op: "set", target: "freePlaces", value: 12 }],
    },
    ed,
  );
  const selection = { proposalIds: [next.body.proposalId] },
    a = await t.approval(selection);
  const source = await t.call("source", {
    id: "brief",
    title: "Revised brief",
    text: "Recheck assumptions and quotes.",
    version: 1,
  });
  assert.equal(source.body.version, 2);
  assert.equal((await t.call("apply", a)).body.error.code, "stale_source");
  const refresh = await t.call(
    "refresh",
    { proposalId: next.body.proposalId },
    ed,
  );
  assert.equal(refresh.status, 200);
  const head = await t.apply({ proposalIds: [refresh.body.proposalId] });
  assert.equal(head.head, 2);
  const state = (await t.call("state")).body;
  assert.equal(
    state.sourceHistory.filter((x: any) => x.id === "brief").length,
    2,
  );
  assert.equal(
    state.proposals.find((x: any) => x.id === pid).request,
    "More access, please.",
  );
  assert.equal(state.comments.at(-1).author.role, "owner");
});
test("one final seat, quote-preserving restore, compatible optional dropdown, old records lack fabricated answers", async () => {
  const t = await setup();
  const edit = await t.propose("Reserve seven free places.", [
    { op: "set", target: "freePlaces", value: 7 },
  ]);
  await t.apply({ proposalIds: [edit] });
  for (let i = 0; i < 6; i++)
    await t.call("register", {
      ...ticket,
      ticketTier: "free",
      head: 2,
      quotedPriceCents: 0,
    });
  const two = await Promise.all(
    [1, 2].map(() =>
      t.call("register", {
        ...ticket,
        ticketTier: "free",
        head: 2,
        quotedPriceCents: 0,
      }),
    ),
  );
  assert.deepEqual(two.map((x) => x.body.registration.status).sort(), [
    "confirmed",
    "waitlisted",
  ]);
  const old = (await t.call("register", { ...ticket, head: 2 })).body
    .registration;
  const p = await t.call("propose", { preset: "experience" });
  await t.apply({ proposalIds: [p.body.proposalId] });
  const latest = await t.call("register", {
    ...ticket,
    head: 3,
    answers: { experience: "Advanced" },
  });
  assert.equal(latest.status, 200);
  const bad = await t.call("register", {
    ...ticket,
    head: 3,
    answers: { experience: "Invented" },
  });
  assert.equal(bad.status, 422);
  const restore = await t.call("restore", {
    head: 2,
    rationale: "Return to the earlier form.",
  });
  await t.apply({ proposalIds: [restore.body.proposalId] });
  const state = (await t.call("state")).body;
  assert.equal(state.head, 4);
  assert.equal(state.spec.fields.length, 0);
  assert.deepEqual(
    state.registrations.find((r: any) => r.id === old.id).answers,
    {},
  );
  assert.equal(state.registrations.at(-1).answers.experience, "Advanced");
  assert.equal(state.registrations.length, 10);
  assert.equal(state.revisions.at(-1).restoredFrom, 2);
});
test("restoration cannot erase already confirmed places or silently replace a price decision", async () => {
  const t = await setup();
  const expand = await t.propose("Add five seats.", [
    { op: "set", target: "capacity", value: 45 },
    { op: "set", target: "freePlaces", value: 13 },
  ]);
  await t.apply({ proposalIds: [expand] });
  for (let i = 0; i < 9; i++)
    assert.equal(
      (
        await t.call("register", {
          ...ticket,
          head: 2,
          ticketTier: "free",
          quotedPriceCents: 0,
        })
      ).status,
      200,
    );
  const restore = await t.call("restore", {
    head: 1,
    rationale: "Try the old capacity.",
  });
  assert.equal(restore.status, 422);
  assert.equal((await t.call("state")).body.registrations.length, 9);
  const t2 = await setup();
  await t2.apply(alternative);
  const p = await t2.call("restore", {
    head: 1,
    rationale: "Restore the earlier ticket policy.",
  });
  const sel = {
      proposalIds: [p.body.proposalId],
      rationale: "Restore the earlier ticket policy.",
    },
    v = await t2.call("preview", sel);
  assert.equal(v.body.candidate.decision.fromVersion, 2);
  assert.equal(v.body.candidate.decision.valueCents, 2500);
  await t2.apply(sel);
  assert.equal((await t2.call("state")).body.rules.price.version, 3);
});
test("replay, rollback before commit, lost response retry, conflicting key, and durable reopen", async () => {
  const dir = mkdtempSync(join(tmpdir(), "intentforge-test-")),
    file = join(dir, "room.sqlite");
  let before = false,
    after = false;
  try {
    const t = await setup(
      {
        beforeCommit() {
          if (before) throw new Error("test rollback");
        },
        afterCommit() {
          if (after) throw new Error("test response loss");
        },
      },
      file,
    );
    const a = await t.approval(alternative),
      key = crypto.randomUUID();
    before = true;
    assert.equal((await t.call("apply", a, t.owner, key)).status, 500);
    before = false;
    assert.equal((await t.call("state")).body.head, 1);
    after = true;
    assert.equal((await t.call("apply", a, t.owner, key)).status, 500);
    after = false;
    const retry = await t.call("apply", a, t.owner, key);
    assert.equal(retry.body.head, 2);
    assert.equal(
      (await t.call("apply", { ...a, approvalId: "different" }, t.owner, key))
        .body.error.code,
      "key_reused",
    );
    await t.call("register", { ...ticket, head: 2, quotedPriceCents: 2700 });
    const state = (await t.call("state")).body,
      events = (await t.call("events?after=0")).body.events;
    assert.deepEqual(
      events.map((x: any) => x.seq),
      Array.from({ length: state.seq }, (_, i) => i + 1),
    );
    const replay = events
      .filter((x: any) => x.revision)
      .map((x: any) => x.revision);
    assert.deepEqual(replay, state.revisions);
    assert.deepEqual(
      events.filter((x: any) => x.registration).map((x: any) => x.registration),
      state.registrations,
    );
    const changes = await t.call("events?after=" + events.at(-2).seq);
    assert.equal(changes.body.events.length, 1);
    assert.equal(
      (await t.call("events?after=9000")).body.error.code,
      "resync_required",
    );
    t.store.close();
    const reopened = createLocalStore(file);
    const current = await createApp(reopened).fetch(
      new Request("http://local/api/rooms/" + t.owner.roomId + "/state", {
        headers: { Authorization: "Bearer " + t.owner.token },
      }),
    );
    assert.deepEqual(
      ((await current.json()) as any).revisions,
      state.revisions,
    );
    reopened.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("competing exact approvals serialize and only one can advance the head", async () => {
  const t = await setup();
  const a = await t.approval({ proposalIds: ["maya-access"] }),
    b = await t.approval({ proposalIds: ["leo-cost"] });
  const simultaneous = await Promise.all([a, b].map((x) => t.call("apply", x)));
  assert.deepEqual(simultaneous.map((x) => x.status).sort(), [200, 409]);
  assert.equal((await t.call("state")).body.head, 2);
});
test("daily attempts, neuron ceiling, per-session and per-room reservations are atomic", () => {
  const s = createLocalStore(),
    time = Date.UTC(2025, 0, 1);
  for (let i = 0; i < 30; i++)
    reserveAttempt(s, "room" + i, "actor", 200, time);
  assert.throws(
    () => reserveAttempt(s, "other", "actor", 1, time),
    /allowance/,
  );
  reserveAttempt(s, "next", "actor", 4000, time + 86400000);
  assert.throws(
    () => reserveAttempt(s, "next", "actor", 2100, time + 86400000),
    /allowance/,
  );
  assert.equal(
    s.rows("SELECT count FROM meters WHERE k='2025-01-02/attempts'")[0].count,
    1,
  );
  for (let i = 0; i < 4; i++)
    reserveAttempt(s, "session-test", "a", 10, time + 2 * 86400000);
  assert.throws(
    () => reserveAttempt(s, "session-test", "a", 10, time + 2 * 86400000),
    /allowance/,
  );
  for (let i = 0; i < 4; i++)
    reserveAttempt(s, "session-test", "b", 10, time + 2 * 86400000);
  assert.throws(
    () => reserveAttempt(s, "session-test", "c", 10, time + 2 * 86400000),
    /allowance/,
  );
});
test("disabled provider and expired room return explicit recovery states", async () => {
  const t = await setup();
  assert.equal(
    (await t.call("interpret", { request: "Change expense." })).body.error.code,
    "ai_unavailable",
  );
  t.store.rows("UPDATE rooms SET expires=0 WHERE room=?", t.owner.roomId);
  assert.equal((await t.call("state")).body.error.code, "room_expired");
});

test("three selected requests produce the same resolution receipt in every selection order", async () => {
  const t = await setup();
  const title = await t.propose("Name the workshop.", [
    { op: "set", target: "title", value: "Community workshop" },
  ]);
  const ids = ["maya-access", "leo-cost", title];
  const first = await t.call("preview", { ...alternative, proposalIds: ids });
  const reversed = await t.call("preview", {
    ...alternative,
    proposalIds: ids.toReversed(),
  });
  assert.equal(first.status, 200);
  assert.equal(reversed.body.candidateHash, first.body.candidateHash);
  assert.equal(reversed.body.evidenceHash, first.body.evidenceHash);
});
