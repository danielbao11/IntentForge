import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import type { Provider } from "../server/ai.ts";
import { load, save, source, type State } from "../server/model.ts";
import type { Store } from "../server/store.ts";
import { createApi, type Session, type Body } from "./authority-client.ts";

type App = ReturnType<typeof createApp>;
const intent = { request: "Clarify the requested places." };
function request(
  app: App,
  path: string,
  session?: Session,
  body?: Body,
  key?: ReturnType<typeof crypto.randomUUID>,
) {
  const url = session ? "/api/rooms/" + session.roomId + "/" + path : path;
  return createApi(app)(url, body, session, key);
}
test("reopening SQLite settles an interrupted interpretation once without redispatch", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const dir = mkdtempSync(join(tmpdir(), "intent-recovery-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "room.sqlite");
  let store = createLocalStore(file);
  t.after(() => store.close());
  let reservations = 0;
  const provider: Provider = {
    model: "fixture:interruption",
    async reserve() {
      reservations++;
    },
    async run() {
      throw Error("Unexpected dispatch after interruption");
    },
  };
  // Interrupt after the start transaction committed, before the external provider work.
  const stopped = createApp(store, {
    provider,
    onChange() {
      throw Error("Simulated loss of the room process");
    },
  });
  const owner = (await request(stopped, "/api/rooms", undefined, {}))
    .body as Session;
  const key = crypto.randomUUID();
  assert.equal(
    (await request(stopped, "interpret", owner, intent, key)).status,
    500,
  );
  store.close();
  store = createLocalStore(file);
  const recovered = createApp(store, { provider });
  t.mock.timers.tick(125000);
  const events = (await request(recovered, "events?after=0", owner)).body
    .events;
  const state = (await request(recovered, "state", owner)).body;
  const drafts = state.proposals.filter(
    (p: any) => p.request === intent.request,
  );
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].status, "error");
  assert.equal(drafts[0].inference.code, "interrupted");
  assert.equal(
    events.filter((e: any) => e.type === "interpretation.interrupted").length,
    1,
  );
  assert.equal(
    (await request(recovered, "interpret", owner, intent, key)).body.proposalId,
    drafts[0].id,
  );
  assert.equal((await request(recovered, "state", owner)).body.seq, state.seq);
  assert.deepEqual(drafts[0].ops, []);
  assert.equal(state.head, 1);
  assert.equal(reservations, 0);
});

const clarification = {
  kind: "clarification",
  question: "How many places?",
  choices: ["12", "15"],
};
function delayedProvider(output: object, outputTokens: number) {
  const started = Promise.withResolvers<void>(),
    finish = Promise.withResolvers<void>();
  const counts = { reservations: 0, calls: 0 };
  const provider: Provider = {
    model: "fixture:delayed",
    async reserve() {
      counts.reservations++;
    },
    async run() {
      counts.calls++;
      started.resolve();
      await finish.promise;
      return { text: JSON.stringify(output), usage: { outputTokens } };
    },
  };
  return { provider, counts, started: started.promise, finish: finish.resolve };
}

test("duplicate delivery distinguishes a running interpretation and a late reply cannot revive an expired one", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const store = createLocalStore();
  t.after(() => store.close());
  const { provider, started, finish, counts } = delayedProvider(
    clarification,
    22,
  );
  const app = createApp(store, { provider });
  const owner = (await request(app, "/api/rooms", undefined, {}))
    .body as Session;
  const key = crypto.randomUUID(),
    first = request(app, "interpret", owner, intent, key);
  await started;
  const inFlight = await request(app, "interpret", owner, intent, key);
  t.mock.timers.tick(125000);
  finish();
  const done = await first;
  assert.equal(inFlight.status, 202);
  assert.equal(done.status, 200);
  assert.equal(done.body.proposalId, inFlight.body.proposalId);
  const state = (await request(app, "state", owner)).body;
  const p = state.proposals.find((p: any) => p.id === done.body.proposalId);
  assert.equal(p.status, "error");
  assert.equal(p.inference.code, "interrupted");
  const events = (await request(app, "events?after=0", owner)).body.events;
  const traces = events.filter(
    (e: { type: string; proposalId: string }) =>
      e.type === "interpretation.late" && e.proposalId === p.id,
  );
  assert.equal(traces.length, 1);
  assert.equal(traces[0].attempts.length, 1);
  assert.equal(traces[0].lateResult, "clarification");
  assert.deepEqual([counts.reservations, counts.calls, state.head], [1, 1, 1]);
  assert.deepEqual(p.ops, []);
});

// Seed an at-rest checkpoint using the previous storage contract. Its historical
// cursor is 998. The test replays only the new events following that checkpoint.
function fullLegacyCheckpoint(store: Store, room: string) {
  const s = load(store, room);
  s.seq = 998;
  const notes = "冬".repeat(1600);
  for (let version = 1; version <= 80; version++) {
    s.sourceHistory.push(
      source("sample-notes", version, "Example notes", notes),
    );
  }
  s.sources.push(s.sourceHistory.at(-1)!);
  let bytes = Buffer.byteLength(JSON.stringify(s));
  while (bytes < 900000) {
    const comment: State["comments"][number] = {
      ...s.comments[0],
      id: crypto.randomUUID(),
      text: "",
    };
    bytes += 1 + Buffer.byteLength(JSON.stringify(comment));
    const left = 900000 - bytes;
    assert.ok(left > 0);
    const size = left <= 2400 ? left : 2100;
    comment.text = "冬".repeat(Math.floor(size / 3)) + "x".repeat(size % 3);
    s.comments.push(comment);
    bytes += size;
  }
  assert.ok(s.comments.length <= 256);
  const serialized = JSON.stringify(s);
  assert.equal(Buffer.byteLength(serialized), 900000);
  store.rows("UPDATE rooms SET state=? WHERE room=?", serialized, room);
}

test("a full legacy snapshot can settle an orphan and record a late attempt across a sequence digit boundary", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const store = createLocalStore();
  t.after(() => store.close());
  const { provider, started, finish, counts } = delayedProvider(
    clarification,
    22,
  );
  const app = createApp(store, { provider });
  const owner = (await request(app, "/api/rooms", undefined, {}))
    .body as Session;
  const key = crypto.randomUUID(),
    first = request(app, "interpret", owner, intent, key);
  await started;
  fullLegacyCheckpoint(store, owner.roomId);
  t.mock.timers.tick(125000);
  const recovered = await request(app, "state", owner);
  if (recovered.status === 200) {
    // Independently refill the checkpoint to the last admissible byte.
    // At cursor 999 the next log record needs one extra decimal digit.
    const full = load(store, owner.roomId);
    full.comments[0].text += "x".repeat(
      899999 - Buffer.byteLength(JSON.stringify(full)),
    );
    save(store, full);
    full.comments[0].text += "x";
    assert.throws(() => save(store, full), { code: "room_full" });
  }
  finish();
  const done = await first;
  assert.equal(recovered.status, 200, JSON.stringify(recovered.body.error));
  assert.equal(done.status, 200, JSON.stringify(done.body.error));
  const draft = recovered.body.proposals.find(
    (p: { id: string }) => p.id === done.body.proposalId,
  );
  assert.equal(draft.status, "error");
  assert.deepEqual(draft.ops, []);
  assert.equal(draft.request, intent.request);
  assert.equal(draft.inference.context.request, intent.request);
  assert.equal(recovered.body.seq, 999);
  const replay = await request(app, "events?after=998", owner);
  assert.equal(replay.status, 200);
  const events = replay.body.events;
  assert.deepEqual(
    events.map((e: { seq: number; type: string }) => [e.seq, e.type]),
    [
      [999, "interpretation.interrupted"],
      [1000, "interpretation.late"],
    ],
  );
  assert.ok(
    events.every((e: { proposalId: string }) => e.proposalId === draft.id),
  );
  assert.equal(events[1].lateResult, "clarification");
  assert.equal(events[1].attempts.length, 1);
  assert.equal(events[1].attempts[0].usage.outputTokens, 22);
  assert.deepEqual(await request(app, "interpret", owner, intent, key), done);
  const final = (await request(app, "state", owner)).body;
  assert.deepEqual(
    [counts.reservations, counts.calls, final.head, final.seq],
    [1, 1, 1, 1000],
  );
  assert.deepEqual(
    final.proposals.find((p: { id: string }) => p.id === draft.id),
    draft,
  );
});

test("an on-time provider completion in a full room has a durable refusal and a physical attempt receipt", async (t) => {
  const store = createLocalStore();
  t.after(() => store.close());
  const { provider, started, finish, counts } = delayedProvider(
    {
      kind: "proposal",
      interpretation: "Reserve twelve free places.",
      ops: [{ op: "set", target: "freePlaces", value: 12 }],
      refs: [{ sourceId: "brief", quote: "8 free places" }],
    },
    25,
  );
  const app = createApp(store, { provider });
  const owner = (await request(app, "/api/rooms", undefined, {}))
    .body as Session;
  const key = crypto.randomUUID(),
    first = request(app, "interpret", owner, intent, key);
  await started;
  const inFlight = await request(app, "interpret", owner, intent, key);
  fullLegacyCheckpoint(store, owner.roomId);
  finish();
  const done = await first;
  assert.equal(inFlight.status, 202);
  assert.equal(done.status, 429);
  assert.equal(done.body.error.code, "room_full");
  assert.equal(done.body.proposalId, inFlight.body.proposalId);
  assert.deepEqual(await request(app, "interpret", owner, intent, key), done);
  const final = (await request(app, "state", owner)).body;
  const draft = final.proposals.find(
    (p: { id: string }) => p.id === done.body.proposalId,
  );
  assert.equal(draft.status, "error");
  assert.equal(draft.inference.code, "room_full");
  assert.equal(draft.inference.context.request, intent.request);
  assert.deepEqual(draft.ops, []);
  assert.deepEqual(
    [counts.reservations, counts.calls, final.head, final.seq],
    [1, 1, 1, 999],
  );
  const events = (await request(app, "events?after=998", owner)).body.events;
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "interpretation.completed");
  assert.equal(events[0].proposalId, draft.id);
  assert.equal(events[0].code, "room_full");
  assert.equal(events[0].resultKind, "proposal");
  assert.equal(events[0].attempts.length, 1);
  assert.equal(events[0].attempts[0].usage.outputTokens, 25);
});
