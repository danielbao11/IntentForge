import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  admitRoom,
  createApp,
  createRoom,
  type Options,
} from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { hash, initialize, reserveAttempt } from "../server/store.ts";
import {
  frozenAllowanceDay,
  reserveFrozenAttempt,
} from "../worker/frozen-budget.ts";
import { acceptedRuleSource, type Room } from "../web/src/types.ts";

import {
  createApi,
  observe,
  type Session,
  type Body,
} from "./authority-client.ts";
import { raceRoomCommands } from "./sqlite-race.ts";

async function setup(options: Options = {}, path = ":memory:") {
  const store = createLocalStore(path),
    app = createApp(store, options);
  const api = createApi(app);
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

test("guided bootstrap atomically books one original free place and binds the admission to its template", async () => {
  const t = await setup();
  const bootstrapKey = randomBytes(32).toString("base64url");
  assert.deepEqual((await t.call("state")).body.registrations, []);
  assert.equal(
    (await t.api("/api/rooms", { bootstrapKey, template: "unknown" })).status,
    422,
  );
  const create = () =>
    t.api("/api/rooms", { bootstrapKey, template: "guided" });
  const [first, parallel] = await Promise.all([create(), create()]);
  assert.equal(first.status, 201);
  assert.deepEqual(parallel, first);
  const owner = first.body as Session;
  const original = (await t.call("state", undefined, owner)).body;
  assert.equal(original.registrations.length, 1);
  const [jo] = original.registrations;
  assert.deepEqual(
    [
      jo.name,
      jo.ticketTier,
      jo.status,
      jo.creationRevision,
      jo.quotedPriceCents,
      original.dataVersion,
    ],
    ["Jo Park", "free", "confirmed", 1, 0, 1],
  );
  assert.deepEqual(
    (await t.call("events?after=0", undefined, owner)).body.events.map(
      (e: { type: string }) => e.type,
    ),
    ["room.created", "registration.created"],
  );
  assert.equal(
    (await t.api("/api/rooms", { bootstrapKey })).body.error.code,
    "key_reused",
  );
  assert.deepEqual(await create(), first);
  const ordinaryKey = randomBytes(32).toString("base64url");
  assert.equal(
    (await t.api("/api/rooms", { bootstrapKey: ordinaryKey })).status,
    201,
  );
  assert.equal(
    (
      await t.api("/api/rooms", {
        bootstrapKey: ordinaryKey,
        template: "guided",
      })
    ).status,
    409,
  );
  const replay = await t.call(
    "register",
    {
      name: jo.name,
      ticketTier: "free",
      head: 1,
      quotedPriceCents: 0,
      answers: {},
    },
    owner,
    jo.requestKey,
  );
  assert.deepEqual(replay.body.registration, jo);
  assert.deepEqual((await t.call("state", undefined, owner)).body, original);
});

test("old admissions migrate as ordinary rooms and a failed guided booking retries the same reservation", async () => {
  const t = await setup();
  t.store.rows("ALTER TABLE admissions DROP COLUMN template");
  const ordinaryKey = randomBytes(32).toString("base64url");
  // Reproduce the original grant and owner token with the previous admission schema.
  const ordinaryId = crypto.randomUUID();
  const expires = Date.now() + 86_400_000;
  t.store.rows(
    "INSERT INTO admissions(key_hash,room,expires) VALUES(?,?,?)",
    hash(ordinaryKey),
    ordinaryId,
    expires,
  );
  const ordinary = createRoom(t.store, ordinaryId, expires, ordinaryKey);
  t.store.transaction(() => initialize(t.store));
  assert.deepEqual(
    (await t.api("/api/rooms", { bootstrapKey: ordinaryKey })).body,
    ordinary,
  );
  assert.equal(
    (
      await t.api("/api/rooms", {
        bootstrapKey: ordinaryKey,
        template: "guided",
      })
    ).status,
    409,
  );

  const bootstrapKey = randomBytes(32).toString("base64url");
  const guided = { bootstrapKey, template: "guided" };
  const reservation = admitRoom(t.store, "loopback", bootstrapKey, "guided");
  t.store.rows(
    "CREATE TRIGGER interrupt_booking BEFORE INSERT ON events WHEN NEW.event LIKE '%registration.created%' BEGIN SELECT RAISE(ABORT,'simulated interruption'); END",
  );
  assert.equal((await t.api("/api/rooms", guided)).status, 500);
  assert.equal(
    t.store.rows("SELECT room FROM rooms WHERE room=?", reservation.roomId)
      .length,
    0,
  );
  assert.equal(
    t.store.rows("SELECT room FROM events WHERE room=?", reservation.roomId)
      .length,
    0,
  );
  t.store.rows("DROP TRIGGER interrupt_booking");
  const retry = await t.api("/api/rooms", guided);
  assert.equal(retry.status, 201);
  assert.equal(retry.body.roomId, reservation.roomId);
  assert.equal(
    (await t.call("state", undefined, retry.body as Session)).body.registrations
      .length,
    1,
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
  assert.equal(exp.body.format, "intentforge-counterexample/v3");
  assert.equal(exp.body.expected.witness.checkerVersion, "workshop/1.1.0");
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
test("a later brief revision is watched while the witness, receipt and export cite the adopted source", async () => {
  const t = await setup();
  try {
    await t.apply(alternative);
    // The first release stored this immutable replacement in the original
    // transaction without copying its source pin to the adopting revision.
    const persisted = JSON.parse(
      String(
        t.store.rows("SELECT state FROM rooms WHERE room=?", t.owner.roomId)[0]
          .state,
      ),
    );
    delete persisted.revisions[1].sourceVersions["decision-2"];
    t.store.rows(
      "UPDATE rooms SET state=? WHERE room=?",
      JSON.stringify(persisted),
      t.owner.roomId,
    );
    const brief = (version: number) => ({
      id: "brief",
      title: "Workshop brief",
      text: "Revised wording " + version,
      version,
    });
    assert.equal((await t.call("source", brief(1))).status, 200);
    const pid = await t.propose("Name this edition.", [
      { op: "set", target: "title", value: "Winter workshop" },
    ]);
    const selection = { proposalIds: [pid] };
    const preview = await t.call("preview", selection);
    assert.equal(preview.status, 200);
    assert.equal(preview.body.evidence.sourceVersions.brief, 2);
    const [budget, price] = preview.body.witness.checks;
    assert.equal(
      budget.sourceVersion ??
        preview.body.evidence.sourceVersions[budget.sourceId],
      1,
      "The accepted budget was adopted from brief v1, while the fresh proposal cites brief v2.",
    );
    assert.deepEqual([budget.sourceId, budget.sourceVersion], ["brief", 1]);
    assert.deepEqual([price.sourceId, price.sourceVersion], ["decision-2", 1]);
    const approval = await t.approval(selection);
    const exported = (await t.call("export", selection)).body;
    const publicBrief = exported.input.rules.budget.sourceId;
    assert.equal(exported.input.sourceVersions[publicBrief], 2);
    assert.equal(exported.input.rules.budget.sourceVersion, 1);
    assert.equal(exported.expected.witness.checks[0].sourceVersion, 1);
    assert.equal((await t.call("source", brief(2))).status, 200);
    assert.equal((await t.call("apply", approval)).status, 409);
    const receipt = (await t.call("receipt?id=" + approval.approvalId)).body;
    assert.equal(receipt.input.sourceVersions.brief, 2);
    assert.equal(receipt.witness.checks[0].sourceVersion, 1);
    const state = (await t.call("state")).body as Room;
    assert.equal(state.head, 2);
    assert.equal(acceptedRuleSource(state, "budget", state.head)?.version, 1);
    const restore = await t.call("restore", {
      head: 1,
      rationale: "Return to the original terms.",
    });
    assert.equal(restore.status, 200);
    const selected = { proposalIds: [restore.body.proposalId] };
    const restoring = await t.call("preview", selected);
    assert.equal(restoring.status, 200);
    assert.equal(restoring.body.evidence.rules.budget.sourceVersion, 1);
    assert.equal(restoring.body.evidence.sourceVersions.brief, 3);
    // An absent mutable source pin cannot be reconstructed from today's
    // source text. Withhold the review without losing the room records.
    const oldRoom = JSON.parse(
      String(
        t.store.rows("SELECT state FROM rooms WHERE room=?", t.owner.roomId)[0]
          .state,
      ),
    );
    delete oldRoom.revisions[0].sourceVersions.brief;
    t.store.rows(
      "UPDATE rooms SET state=? WHERE room=?",
      JSON.stringify(oldRoom),
      t.owner.roomId,
    );
    assert.equal(
      (await t.call("preview", selected)).body.error.code,
      "rule_source_unavailable",
    );
    assert.equal((await t.call("state")).body.head, 2);
  } finally {
    t.store.close();
  }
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
test("replay, rollback before commit, lost response retry, conflicting key, and durable reopen", async (ctx) => {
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
    const preCommit = await t.call("apply", a, t.owner, key);
    assert.equal(preCommit.status, 500);
    before = false;
    const rollbackHead = (await t.call("state")).body.head;
    assert.equal(rollbackHead, 1);
    after = true;
    const lostReply = await t.call("apply", a, t.owner, key);
    assert.equal(lostReply.status, 500);
    after = false;
    const retry = await t.call("apply", a, t.owner, key);
    assert.equal(retry.body.head, 2);
    const mismatch = await t.call(
      "apply",
      { ...a, approvalId: "different" },
      t.owner,
      key,
    );
    assert.equal(mismatch.body.error.code, "key_reused");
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
    const recovered = (await current.json()) as any;
    assert.deepEqual(recovered.revisions, state.revisions);
    observe(ctx, "lost-response", {
      preCommitStatus: preCommit.status,
      rollbackHead,
      lostReplyStatus: lostReply.status,
      retryStatus: retry.status,
      retriedHead: retry.body.head,
      mismatchCode: mismatch.body.error.code,
      eventCount: events.length,
      reopenedHead: recovered.head,
    });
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
for (const tier of ["paid", "free"] as const) {
  test(
    "independent SQLite connections race for the last " +
      tier +
      " place and the same head",
    async (ctx) => {
      const dir = mkdtempSync(join(tmpdir(), "intentforge-race-"));
      ctx.after(() => rmSync(dir, { recursive: true, force: true }));
      const path = join(dir, "rooms.sqlite");
      const t = await setup({}, path);
      const quota = tier === "paid" ? 32 : 8;
      const registration = (name: string) => ({
        ...ticket,
        name,
        ticketTier: tier,
        quotedPriceCents: tier === "paid" ? 2500 : 0,
      });
      try {
        const editors = [
          await t.invite("editor", "Lee"),
          await t.invite("editor", "Mina"),
        ];
        for (let i = 1; i < quota; i++) {
          const result = await t.call(
            "register",
            registration("Fictional attendee " + i),
          );
          assert.equal(result.body.registration.status, "confirmed");
        }
        const replies = await raceRoomCommands(
          path,
          editors.map((session, i) => ({
            endpoint: "register",
            session,
            body: registration("Fictional contestant " + i),
          })),
          true,
        );
        assert.deepEqual(
          replies.map(({ status }) => status),
          [200, 200],
        );
        assert.deepEqual(
          replies.map(({ body }) => body.registration.status).sort(),
          ["confirmed", "waitlisted"],
        );

        const commands = [];
        for (const [i, editor] of editors.entries()) {
          const title = "Workshop " + (i + 1);
          const id = await t.propose(
            title,
            [{ op: "set", target: "title", value: title }],
            editor,
          );
          commands.push({
            session: t.owner,
            endpoint: "apply",
            body: await t.approval({ proposalIds: [id] }),
          });
        }
        const revisions = await raceRoomCommands(path, commands);
        observe(ctx, tier + "-race", {
          seatOutcomes: replies.map((r) => r.body.registration.status),
          applyStatuses: revisions.map((r) => r.status),
        });
        assert.deepEqual(
          revisions.map(({ status }) => status).sort(),
          [200, 409],
        );
      } finally {
        t.store.close();
      }
      const reopened = createLocalStore(path);
      try {
        const api = createApi(createApp(reopened));
        const roomPath = "/api/rooms/" + t.owner.roomId + "/";
        const { body: state } = await api(
          roomPath + "state",
          undefined,
          t.owner,
        );
        const {
          body: { events },
        } = await api(roomPath + "events?after=0", undefined, t.owner);
        assert.equal(state.head, 2);
        assert.equal(state.registrations.length, quota + 1);
        observe(ctx, tier + "-race", {
          reopenedHead: state.head,
          reopenedRegistrations: state.registrations.length,
          replayedEventCount: events.length,
        });
        assert.deepEqual(
          events.map((e: { seq: number }) => e.seq),
          Array.from({ length: state.seq }, (_, i) => i + 1),
        );
        assert.deepEqual(
          events
            .filter((e: { type: string }) => e.type === "registration.created")
            .map((e: { registration: unknown }) => e.registration),
          state.registrations,
        );
        assert.equal(
          events.filter((e: { type: string }) => e.type === "revision.applied")
            .length,
          1,
        );
      } finally {
        reopened.close();
      }
    },
  );
}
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

test("an organizer's alternative preserves each contributor's independently checked proposal", async () => {
  const t = await setup();
  const editor = await t.invite("editor", "Example editor");
  const title = await t.propose(
    "Name the workshop.",
    [{ op: "set", target: "title", value: "Community workshop" }],
    editor,
  );
  for (const proposalIds of [pair.proposalIds, [...pair.proposalIds, title]]) {
    const original = (await t.call("preview", { proposalIds })).body;
    for (const [alternative, balanceCents] of [
      ["expense", 0],
      ["free", 0],
      ["price", 600],
    ] as const) {
      const selection = {
        proposalIds,
        alternative,
        rationale: "Reviewed by the organizer.",
      };
      const v = await t.call("preview", selection);
      assert.equal(v.status, 200);
      assert.deepEqual(
        v.body.candidate.proposals,
        original.candidate.proposals,
        "Selecting an alternative must retain the independently submitted edits.",
      );
      assert.deepEqual(v.body.individual, original.individual);
      assert.deepEqual(
        v.body.witness.proposalIds,
        original.witness.proposalIds,
      );
      assert.equal(v.body.witness.balanceCents, balanceCents);
      assert.notEqual(v.body.candidateHash, original.candidateHash);
      const e = (await t.call("export", selection)).body;
      assert.equal(e.expected.individual.length, proposalIds.length);
      assert.deepEqual(
        e.expected.individual.map((w: any) => w.balanceCents),
        original.individual.map((w: any) => w.balanceCents),
      );
      assert.equal(e.expected.witness.balanceCents, balanceCents);
    }
  }
});

test("a restoration compares the accepted configuration with the earlier revision in its witness and export", async () => {
  const t = await setup();
  await t.apply(alternative);
  const p = await t.call("restore", {
    head: 1,
    rationale: "Restore the earlier ticket policy.",
  });
  const selection = { proposalIds: [p.body.proposalId] };
  const v = await t.call("preview", selection);
  assert.equal(v.status, 200);
  assert.equal(
    v.body.base.balanceCents,
    600,
    "The accepted workshop still projects a $6 surplus.",
  );
  assert.equal(v.body.witness.balanceCents, 15000);
  assert.deepEqual(v.body.witness.affectedFields, [
    "expenseCents",
    "freePlaces",
    "priceCents",
  ]);
  assert.deepEqual(v.body.witness.proposalIds, selection.proposalIds);
  assert.deepEqual(
    v.body.candidate.baseSpec,
    (await t.call("state")).body.spec,
  );
  const e = (await t.call("export", selection)).body;
  assert.equal(e.expected.base.balanceCents, 600);
  assert.equal(e.expected.witness.balanceCents, 15000);
  assert.equal(e.expected.witness.proposalIds.length, 1);
  assert.ok(!JSON.stringify(e).includes(p.body.proposalId));
});

test("explicit replacement leaves a contributor's individual price check under its adopted decision", async (test) => {
  const t = await setup();
  test.after(() => t.store.close());
  const editor = await t.invite("editor", "Example ticket editor");
  const priceId = await t.propose(
    "Raise the ticket to $30.",
    [{ op: "set", target: "priceCents", value: 3000 }],
    editor,
  );
  const selected = { proposalIds: [priceId, "maya-access"] };
  const original = (await t.call("preview", selected)).body;
  const replacement = {
    ...selected,
    replacePrice: true,
    rationale: "Fund the same workshop with twelve free places.",
  };
  const revised = (await t.call("preview", replacement)).body;
  assert.equal(original.ok, false);
  assert.equal(revised.ok, true);
  const priceCheck = (result: any) =>
    result.checks.find((c: any) => c.id === "ticket-price");
  const alone = (view: any) =>
    view.individual.find((p: any) => p.proposalId === priceId);
  assert.deepEqual(priceCheck(alone(original)).comparison, [3000, "=", 2500]);
  assert.equal(
    priceCheck(alone(revised)).ok,
    false,
    "Organizer consent cannot turn the editor’s independent price check into a pass.",
  );
  assert.deepEqual(revised.individual, original.individual);
  assert.deepEqual(priceCheck(revised.witness).comparison, [3000, "=", 3000]);
  assert.deepEqual(revised.candidate.proposals, original.candidate.proposals);
  assert.deepEqual(revised.candidate.resolution, {
    target: "priceCents",
    value: 3000,
  });
  const e = (await t.call("export", replacement)).body;
  assert.equal(e.format, "intentforge-counterexample/v3");
  assert.ok(e.expected.individual.some((p: any) => !priceCheck(p).ok));
  assert.equal(priceCheck(e.expected.witness).ok, true);
  const approval = await t.approval(replacement);
  const receipt = (await t.call("receipt?id=" + approval.approvalId)).body;
  assert.deepEqual(receipt.input.resolution, revised.candidate.resolution);
  const applied = await t.call("apply", approval);
  assert.equal(applied.status, 200);
  assert.equal(applied.body.revision.rules.price.valueCents, 3000);
  assert.equal(applied.body.revision.rules.price.version, 2);
});

test("concurrent cold starts of the same fresh SQLite file persist every distinct room admission", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "intent-first-open-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "workshops.sqlite");
  const shared = randomBytes(32).toString("base64url");
  const keys = [
    shared,
    shared,
    randomBytes(32).toString("base64url"),
    randomBytes(32).toString("base64url"),
  ];
  const replies = await raceRoomCommands(
    path,
    keys.map((bootstrapKey) => ({
      endpoint: "/api/rooms",
      body: { bootstrapKey },
    })),
  );
  assert.deepEqual(
    replies.map((r) => r.status),
    [201, 201, 201, 201],
  );
  assert.deepEqual(replies[0].body, replies[1].body);
  assert.equal(new Set(replies.map((r) => r.body.roomId)).size, 3);
  const reopened = createLocalStore(path);
  try {
    const read = createApi(createApp(reopened));
    const persistedRooms = reopened.rows("SELECT COUNT(*) AS n FROM rooms")[0]
      .n;
    assert.equal(persistedRooms, 3);
    observe(t, "cold-start", {
      admissionStatuses: replies.map((r) => r.status),
      persistedRooms,
      distinctBootstrapKeys: new Set(keys).size,
    });
    for (const { body } of replies) {
      const result = await read(
        "/api/rooms/" + body.roomId + "/state",
        undefined,
        body as Session,
      );
      assert.equal(result.status, 200);
      assert.equal(result.body.head, 1);
    }
  } finally {
    reopened.close();
  }
});

test("a full shared inference budget still allows a structured field change and registration", async (context) => {
  const gate = createLocalStore();
  context.after(() => gate.close());
  const now = Date.parse(frozenAllowanceDay + "T12:00:00Z");
  for (let attempt = 0; attempt < 30; attempt++)
    reserveFrozenAttempt(gate, frozenAllowanceDay, now);

  let dispatches = 0;
  const t = await setup({
    provider: {
      model: "fixture:quota-boundary",
      async reserve(room, actor) {
        reserveAttempt(gate, room, actor, 200, now);
      },
      async run() {
        dispatches++;
        throw Error("No provider dispatch should have occurred.");
      },
    },
  });
  context.after(() => t.store.close());
  assert.equal((await t.call("register", ticket)).status, 200);
  const denied = await t.call("interpret", {
    request: "Add an optional experience-level dropdown.",
  });
  assert.equal(denied.status, 429);
  const unchanged = (await t.call("state")).body;
  assert.equal(unchanged.head, 1);
  assert.equal(unchanged.proposals.at(-1).inference.code, "quota_exhausted");

  const edit = await t.call("propose", { preset: "experience" });
  assert.equal(edit.status, 200);
  await t.apply({ proposalIds: [edit.body.proposalId] });
  assert.equal(
    (
      await t.call("register", {
        ...ticket,
        head: 2,
        name: "Second Example Guest",
        answers: { experience: "Advanced" },
      })
    ).status,
    200,
  );
  const final = (await t.call("state")).body;
  assert.equal(final.head, 2);
  assert.deepEqual(
    final.registrations.map(
      (row: { quotedPriceCents: number; answers: Record<string, string> }) => [
        row.quotedPriceCents,
        row.answers,
      ],
    ),
    [
      [2500, {}],
      [2500, { experience: "Advanced" }],
    ],
  );
  assert.equal(dispatches, 0);
});
