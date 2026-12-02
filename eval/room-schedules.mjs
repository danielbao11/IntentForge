// Call the same Fetch handler, SQLite adapter, session exchange, commands and
// transactions used by the local application. A disk reopen models reconnect.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { mulberry32 } from "./runner.mjs";

function client(app, pathPrefix = "", session) {
  return async function call(route, body, options = {}) {
    const headers = new Headers({
      "Content-Type": "application/json",
      Origin: "http://room.test",
    });
    if (session) headers.set("Authorization", "Bearer " + session);
    if (body !== undefined)
      headers.set("Idempotency-Key", options.key ?? crypto.randomUUID());
    const request = new Request("http://room.test" + pathPrefix + route, {
      method: body === undefined ? "GET" : "POST",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const response = await app.fetch(request);
    const value = await response.json();
    assert.equal(
      response.status,
      options.status ?? 200,
      `${route}: ${JSON.stringify(value.error ?? {})}`,
    );
    return value;
  };
}
async function open(app) {
  const root = client(app);
  const session = await root("/api/rooms", {}, { status: 201 });
  const prefix = "/api/rooms/" + session.roomId + "/";
  return { root, session, prefix, owner: client(app, prefix, session.token) };
}
async function guest(app, room, role) {
  const invite = await room.owner("invite", { role, name: "Example " + role });
  const joined = await room.root("/api/join", { code: invite.code });
  return client(app, room.prefix, joined.token);
}
async function approve(owner, select) {
  const preview = await owner("preview", select);
  const hashes = {
    candidateHash: preview.candidateHash,
    evidenceHash: preview.evidenceHash,
  };
  const approval = await owner("approve", { ...select, ...hashes });
  return { preview, commit: { ...hashes, approvalId: approval.approvalId } };
}
function booking(name, tier = "paid", head = 1, price = 2500) {
  return {
    name,
    ticketTier: tier,
    head,
    quotedPriceCents: tier === "free" ? 0 : price,
    answers: {},
  };
}
async function verifyReplay(owner) {
  const snapshot = await owner("state");
  let seq = 0,
    revision = null;
  const registrations = [];
  for (;;) {
    const page = await owner("events?after=" + seq);
    for (const evt of page.events) {
      assert.equal(evt.seq, ++seq);
      if (evt.type === "room.created" || evt.type === "revision.applied")
        revision = evt.revision;
      if (evt.type === "registration.created")
        registrations.push(evt.registration);
    }
    if (!page.more) break;
  }
  assert.equal(seq, snapshot.seq);
  assert.equal(revision.head, snapshot.head);
  assert.deepEqual(revision.spec, snapshot.spec);
  assert.deepEqual(revision.rules, snapshot.rules);
  assert.deepEqual(registrations, snapshot.registrations);
  return {
    eventCount: seq,
    head: revision.head,
    records: registrations.length,
  };
}
export async function productionSchedules(seeds) {
  const outcomes = [];
  for (const [idx, seed] of seeds.entries()) {
    const rng = mulberry32(seed);
    const directory = fs.mkdtempSync(
      path.join(os.tmpdir(), "intentforge-check-"),
    );
    const file = path.join(directory, "room.sqlite");
    let store = createLocalStore(file);
    try {
      let before = false,
        after = false;
      const app = createApp(store, {
        beforeCommit() {
          if (before) {
            before = false;
            throw Error("Injected before commit");
          }
        },
        afterCommit() {
          if (after) {
            after = false;
            throw Error("Injected lost reply");
          }
        },
      });
      const room = await open(app),
        editor = await guest(app, room, "editor"),
        viewer = await guest(app, room, "viewer");
      // Both requests originate from independently authenticated sessions on
      // one accepted head. Scheduling order varies; only an owner authorizes.
      const intents = [
        [
          room.owner,
          {
            request: "Set the workshop title",
            baseHead: 1,
            ops: [
              { op: "set", target: "title", value: "Fictional open studio" },
            ],
          },
        ],
        [
          editor,
          {
            request: "Add an experience menu",
            baseHead: 1,
            preset: "experience",
          },
        ],
      ];
      if (idx % 2) intents.reverse();
      const submitted = await Promise.all(
        intents.map(([who, request]) => who("propose", request)),
      );
      const chosen = submitted[0].proposalId;
      const selected = { proposalIds: [chosen] };
      const preview = await room.owner("preview", selected);
      const declined = await editor(
        "approve",
        {
          ...selected,
          candidateHash: preview.candidateHash,
          evidenceHash: preview.evidenceHash,
        },
        { status: 403 },
      );
      assert.equal(declined.error.code, "permission_denied");
      const readonly = await viewer("register", booking("Viewer attempt"), {
        status: 403,
      });
      assert.equal(readonly.error.code, "permission_denied");
      const { commit } = await approve(room.owner, selected);
      const opKey = "test-apply-" + seed;
      before = true;
      await room.owner("apply", commit, { key: opKey, status: 500 });
      assert.equal(
        (await room.owner("state")).head,
        1,
        "Partial revision persisted before commit.",
      );
      after = true;
      await room.owner("apply", commit, { key: opKey, status: 500 });
      const retried = await room.owner("apply", commit, { key: opKey });
      assert.equal(retried.head, 2);
      const stale = await room.owner(
        "preview",
        { proposalIds: [submitted[1].proposalId] },
        { status: 409 },
      );
      assert.equal(stale.error.code, "stale_proposal");
      // Fill one tier to exactly one remaining place. Try two independent
      // sessions with independent keys and retry one original payload.
      const tier = idx % 2 ? "paid" : "free",
        places = tier === "free" ? 8 : 32;
      for (let n = 1; n < places; n++)
        await room.owner("register", booking("Example " + n, tier, 2));
      const entrants = [
        [room.owner, "Final A"],
        [editor, "Final B"],
      ];
      if (rng() < 0.5) entrants.reverse();
      const booked = await Promise.all(
        entrants.map(([who, name]) =>
          who("register", booking(name, tier, 2), {
            key: name.replace(" ", "-") + "-" + seed,
          }),
        ),
      );
      assert.deepEqual(booked.map((x) => x.registration.status).sort(), [
        "confirmed",
        "waitlisted",
      ]);
      const [who, name] = entrants[0],
        retryKey = name.replace(" ", "-") + "-" + seed;
      const repeat = await who("register", booking(name, tier, 2), {
        key: retryKey,
      });
      assert.deepEqual(repeat, booked[0]);
      const mismatch = await who(
        "register",
        booking("Different fictional name", tier, 2),
        { key: retryKey, status: 409 },
      );
      assert.equal(mismatch.error.code, "key_reused");
      // In a second room, obtain an actual server approval and then change
      // confirmed quote history before executing it.
      const moving = await open(app);
      const reviewed = await approve(moving.owner, {
        proposalIds: ["maya-access", "leo-cost"],
        alternative: "price",
        rationale:
          "Keep access and current costs within the full-capacity plan.",
      });
      assert.equal(reviewed.preview.witness.balanceCents, 600);
      const n = idx + 1;
      for (let i = 0; i < n; i++)
        await moving.owner("register", booking("Historic " + (i + 1)));
      const invalid = await moving.owner("apply", reviewed.commit, {
        status: 409,
      });
      assert.equal(invalid.error.code, "stale_evidence");
      const current = await moving.owner("preview", {
        proposalIds: ["maya-access", "leo-cost"],
        alternative: "price",
        alternativeValue: 2700,
        rationale: "Recheck original choice.",
      });
      assert.equal(current.witness.balanceCents, 600 - 200 * n);
      // With all original handles closed, recover head and stored registrations
      // from the ordered event stream; compare full rows including historic quote.
      store.close();
      store = createLocalStore(file);
      const restoredApp = createApp(store);
      const replay = await verifyReplay(
        client(restoredApp, room.prefix, room.session.token),
      );
      const evidenceReplay = await verifyReplay(
        client(restoredApp, moving.prefix, moving.session.token),
      );
      assert.equal(replay.records, places + 1);
      assert.equal(evidenceReplay.records, n);
      outcomes.push({
        seed,
        tier,
        firstCommit: intents[0][1].request,
        quoteCount: n,
        recheckedBalanceCents: current.witness.balanceCents,
        deniedMutations: 2,
        preCommitRollback: true,
        lostReplyRecovered: true,
        staleSiblingBlocked: true,
        staleApprovalBlocked: true,
        repeatDeduplicated: true,
        keyMismatchBlocked: true,
        lastPlaceConfirmed: 1,
        lastPlaceWaitlisted: 1,
        replay,
        evidenceReplay,
      });
    } finally {
      store.close();
      fs.rmSync(directory, { recursive: true, force: true });
    }
  }
  return outcomes;
}
