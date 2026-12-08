// Run separately against the local Wrangler emulator. No provider calls.
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
const origin =
  "http://127.0.0.1:" + Number(process.env.WORKER_TEST_PORT || 8796);
let session;
async function send(path, payload, actor = session) {
  const headers = {
    "Content-Type": "application/json",
    "Idempotency-Key": crypto.randomUUID(),
  };
  if (actor) headers.Authorization = "Bearer " + actor.token;
  return fetch(origin + path, {
    headers,
    method: payload ? "POST" : "GET",
    body: payload ? JSON.stringify(payload) : undefined,
  });
}
async function request(path, payload, actor = session) {
  const response = await send(path, payload, actor);
  assert.ok(
    response.ok,
    "HTTP " + response.status + " at " + path.split("/").at(-1),
  );
  return response.json();
}
session = await request("/api/rooms", {});
const path = "/api/rooms/" + session.roomId;
const state = await request(path + "/state");
assert.equal(state.mode, "hosted");
assert.equal(state.ai.available, false);
assert.equal(state.registrations.length, 0);
const guidedBody = {
  bootstrapKey: randomBytes(32).toString("base64url"),
  template: "guided",
};
const guided = await request("/api/rooms", guidedBody);
assert.deepEqual(await request("/api/rooms", guidedBody), guided);
assert.equal(
  (await send("/api/rooms", { bootstrapKey: guidedBody.bootstrapKey })).status,
  409,
);
const guidedState = await request(
  "/api/rooms/" + guided.roomId + "/state",
  undefined,
  guided,
);
assert.deepEqual(
  guidedState.registrations.map((r) => [
    r.name,
    r.creationRevision,
    r.quotedPriceCents,
    r.status,
  ]),
  [["Jo Park", 1, 0, "confirmed"]],
);
const socket = new WebSocket(
  origin.replace("http:", "ws:") + path + "/socket",
  ["intentforge-v1", "session." + session.token],
);
const notifications = [];
const closed = new Promise((resolve, reject) => {
  const timeout = setTimeout(() => {
    socket.close();
    reject(new Error("Socket notification timeout"));
  }, 10000);
  socket.addEventListener("message", async (event) => {
    try {
      notifications.push(JSON.parse(event.data).seq);
      if (notifications.length === 1) {
        await request(path + "/register", {
          head: state.head,
          name: "Fictional Guest",
          ticketTier: "paid",
          quotedPriceCents: 2500,
          answers: {},
        });
      } else {
        clearTimeout(timeout);
        socket.close();
        resolve();
      }
    } catch (e) {
      clearTimeout(timeout);
      socket.close();
      reject(e);
    }
  });
  socket.addEventListener("error", () => {
    clearTimeout(timeout);
    reject(new Error("Local socket failed"));
  });
});
await closed;
const events = await request(path + "/events?after=" + notifications[0]),
  next = await request(path + "/state");
assert.equal(next.registrations[0].quotedPriceCents, 2500);
assert.equal(events.events[0].type, "registration.created");
assert.equal(notifications[1], events.seq);
console.log(
  "Emulated Durable Object: room, persisted quote, hibernation-API socket notification, ordered replay passed. Zero model calls.",
);

const owner = await request("/api/rooms", {});
const roomPath = "/api/rooms/" + owner.roomId;
const inRoom = (route, body, actor = owner) =>
  request(roomPath + "/" + route, body, actor);
async function propose(name, sourceId, target, value, text) {
  const invite = await inRoom("invite", { role: "editor", name });
  const editor = await request("/api/join", { code: invite.code });
  const proposal = await inRoom(
    "propose",
    {
      request: text,
      ops: [{ op: "set", target, value }],
      sourceIds: [sourceId],
      baseHead: 1,
    },
    editor,
  );
  return {
    proposalId: proposal.proposalId,
    actor: (await inRoom("state", undefined, editor)).actor,
  };
}
const contributions = await Promise.all([
  propose(
    "Example access editor",
    "access-note",
    "freePlaces",
    12,
    "Reserve twelve free places.",
  ),
  propose(
    "Example expense editor",
    "cost-note",
    "expenseCents",
    75000,
    "Record the updated expense of $750.",
  ),
]);
const stateWithProposals = await inRoom("state");
assert.notEqual(contributions[0].actor.id, contributions[1].actor.id);
for (const { proposalId, actor } of contributions) {
  const stored = stateWithProposals.proposals.find((p) => p.id === proposalId);
  assert.deepEqual(stored.author, actor);
  assert.equal(stored.baseHead, 1);
}
const selected = { proposalIds: contributions.map((p) => p.proposalId) };
const combined = await inRoom("preview", selected);
assert.deepEqual(
  combined.individual.map((w) => w.balanceCents),
  [5000, 5000],
);
assert.equal(combined.witness.balanceCents, -5000);
assert.equal(combined.ok, false);
const price = {
  ...selected,
  alternative: "price",
  alternativeValue: 2700,
  rationale: "Keep twelve free places and cover the expense.",
};
const approvedView = await inRoom("preview", price);
assert.equal(approvedView.witness.balanceCents, 600);
const hashes = {
  candidateHash: approvedView.candidateHash,
  evidenceHash: approvedView.evidenceHash,
};
const approval = await inRoom("approve", { ...price, ...hashes });
await Promise.all(
  Array.from({ length: 4 }, (_, i) =>
    inRoom("register", {
      name: "Example attendee " + (i + 1),
      head: 1,
      quotedPriceCents: 2500,
      ticketTier: "paid",
      answers: {},
    }),
  ),
);
const rejected = await send(
  roomPath + "/apply",
  { approvalId: approval.approvalId, ...hashes },
  owner,
);
assert.equal(rejected.status, 409);
assert.equal((await rejected.json()).error.code, "stale_evidence");
const updated = await inRoom("preview", price);
assert.equal(updated.candidateHash, hashes.candidateHash);
assert.notEqual(updated.evidenceHash, hashes.evidenceHash);
assert.equal(updated.witness.balanceCents, -200);
const finalState = await inRoom("state");
assert.equal(finalState.head, 1);
assert.deepEqual(
  finalState.registrations.map((r) => r.quotedPriceCents),
  [2500, 2500, 2500, 2500],
);
console.log(
  "Emulated Durable Object: two distinct editors +$50 each, joint −$50, approved +$6, then −$2 and 409 after four $25 registrations. Head stayed 1.",
);

const invite = await inRoom("invite", {
  role: "viewer",
  name: "Example reviewer",
});
const observer = await request("/api/join", { code: invite.code });
const observerState = await inRoom("state", undefined, observer);
function socketEvent(ws, event, context, timeoutMs = 8000) {
  return once(ws, event, { signal: AbortSignal.timeout(timeoutMs) }).catch(
    (cause) => {
      throw new Error(
        "Timed out during " + context + " (socket state " + ws.readyState + ")",
        { cause },
      );
    },
  );
}
async function connectObserver() {
  const ws = new WebSocket(
    origin.replace("http:", "ws:") + roomPath + "/socket",
    ["intentforge-v1", "session." + observer.token],
  );
  const [message] = await socketEvent(ws, "message", "connecting the viewer");
  return { ws, seq: JSON.parse(message.data).seq };
}
const online = await connectObserver();
assert.equal(online.seq, observerState.seq);
const disconnected = socketEvent(
  online.ws,
  "close",
  "disconnecting the viewer",
);
online.ws.close(1000);
await disconnected;
await inRoom("register", {
  name: "Example free attendee",
  ticketTier: "free",
  head: 1,
  quotedPriceCents: 0,
  answers: {},
});
const resumed = await connectObserver();
assert.equal(resumed.seq, online.seq + 1);
const missed = await inRoom("events?after=" + online.seq, undefined, observer);
assert.equal(missed.seq, resumed.seq);
assert.deepEqual(
  missed.events.map((event) => event.type),
  ["registration.created"],
);
assert.equal(missed.events[0].seq, resumed.seq);
assert.deepEqual(
  (await inRoom("events?after=" + resumed.seq, undefined, observer)).events,
  [],
);
const notice = socketEvent(
  resumed.ws,
  "message",
  "notifying the revoked viewer",
);
const transportClosed = socketEvent(
  resumed.ws,
  "close",
  "finishing the close handshake",
  20_000,
);
await inRoom("revoke", { id: observerState.actor.id });
assert.equal(
  (await send(roomPath + "/state", undefined, observer)).status,
  403,
);
const [[ended], [closedEvent]] = await Promise.all([notice, transportClosed]);
assert.deepEqual(JSON.parse(ended.data), { type: "session.ended" });
assert.equal(closedEvent.code, 1008);
console.log(
  "Worker reconnect passed. A viewer replayed one missed registration exactly once. Revocation denied further reads, sent a terminal notice without room data and closed the socket with 1008.",
);
