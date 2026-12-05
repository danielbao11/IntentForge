// Run separately against the local Wrangler emulator. No provider calls.
import assert from "node:assert/strict";
const origin =
  "http://127.0.0.1:" + Number(process.env.WORKER_TEST_PORT || 8796);
let session;
async function request(path, payload) {
  const headers = {
    "Content-Type": "application/json",
    "Idempotency-Key": crypto.randomUUID(),
  };
  if (session) headers.Authorization = "Bearer " + session.token;
  const response = await fetch(origin + path, {
    headers,
    method: payload ? "POST" : "GET",
    body: payload ? JSON.stringify(payload) : undefined,
  });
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
