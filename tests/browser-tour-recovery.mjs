// Exercise both tab-local session scopes using real HTTP mutations and lost replies.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { digest } from "../packages/semantic-engine/index.ts";

export async function tourRecovery(tab, base, ok) {
  await tab.goto(base + "/workspace");
  const name = "Fictional return booking";
  await tab.getByLabel("Attendee name").fill(name);
  await tab.route("**/api/rooms/*/register", (route) =>
    route.abort("connectionreset"),
  );
  await tab.getByRole("button", { name: "Reserve place", exact: true }).click();
  await tab
    .getByRole("button", { name: "Retry original registration" })
    .waitFor();
  await tab.unroute("**/api/rooms/*/register");

  const creations = [];
  let committedRoom;
  await tab.route("**/api/rooms", async (route) => {
    creations.push(route.request().postDataJSON());
    if (creations.length > 1) return route.continue();
    const response = await route.fetch();
    assert.equal(response.ok(), true);
    committedRoom = (await response.json()).roomId;
    return route.abort("connectionreset");
  });
  await tab.goto(base + "/tour");
  await tab.getByRole("button", { name: "Try again" }).waitFor();
  await tab.reload();
  await tab.getByRole("button", { name: "Compare their requests" }).waitFor();
  assert.equal(creations.length, 2);
  assert.equal(creations[0].template, "guided");
  assert.ok(creations[0].bootstrapKey);
  assert.deepEqual(creations[0], creations[1]);
  await tab.unroute("**/api/rooms");

  const { workspaceId, guidedId, registrations } = await tab.evaluate(
    async () => {
      const workspace = JSON.parse(
        sessionStorage.getItem("intentforge.active-room.v1"),
      );
      const tour = JSON.parse(
        sessionStorage.getItem("intentforge.tour.active-room.v1"),
      );
      const state = await fetch("/api/rooms/" + tour.roomId + "/state", {
        headers: { Authorization: "Bearer " + tour.token },
      }).then((r) => r.json());
      return {
        workspaceId: workspace.roomId,
        guidedId: tour.roomId,
        registrations: state.registrations,
      };
    },
  );
  assert.notEqual(workspaceId, guidedId);
  assert.equal(guidedId, committedRoom);
  assert.deepEqual(
    registrations.map((r) => [r.name, r.quotedPriceCents]),
    [["Jo Park", 0]],
  );
  const writes = [];
  const onRequest = (request) => {
    if (request.method() === "POST")
      writes.push(new URL(request.url()).pathname.split("/").pop());
  };
  tab.on("request", onRequest);
  await tab.getByRole("button", { name: "Compare their requests" }).click();
  await tab
    .getByRole("button", { name: "See ways to cover the shortfall" })
    .click();
  tab.off("request", onRequest);
  assert.deepEqual(writes, ["preview"]);
  await tab.getByRole("button", { name: /raise the ticket to/i }).click();
  await tab.route("**/api/rooms/*/apply", async (route) => {
    assert.equal((await route.fetch()).ok(), true);
    return route.abort("connectionreset");
  });
  await tab.getByRole("button", { name: "Approve and update the app" }).click();
  await tab
    .getByRole("heading", { name: "The registration app is updated." })
    .waitFor();
  assert.equal(await tab.getByRole("alert").count(), 0);
  await tab.getByRole("button", { name: /Records/ }).click();
  assert.equal(await tab.getByText("Jo Park", { exact: true }).count(), 1);
  await tab.goto(base + "/workspace");
  await tab
    .getByRole("button", { name: "Retry original registration" })
    .click();
  await tab.getByText(new RegExp("Registered.*" + name)).waitFor();
  await tab.getByRole("button", { name: /Records/ }).click();
  assert.equal(await tab.getByText(name, { exact: true }).count(), 1);
  assert.equal(await tab.getByText("Jo Park", { exact: true }).count(), 0);
  // A tab interrupted before the template option existed must retry its
  // original ordinary admission, then prepare its existing room for the guide.
  const oldKey = randomBytes(32).toString("base64url");
  const oldRoom = await tab.request
    .post(base + "/api/rooms", { data: { bootstrapKey: oldKey } })
    .then((r) => r.json());
  await tab.evaluate((key) => {
    sessionStorage.removeItem("intentforge.tour.active-room.v1");
    sessionStorage.setItem(
      "intentforge.tour.bootstrap.v1",
      JSON.stringify({ code: "", key, started: Date.now() }),
    );
  }, oldKey);
  const guideKeys = [];
  await tab.route("**/api/rooms/*/register", async (route) => {
    guideKeys.push(route.request().headers()["idempotency-key"]);
    const response = await route.fetch();
    assert.equal(response.ok(), true);
    return route.abort("connectionreset");
  });
  await tab.goto(base + "/tour");
  await tab.getByRole("button", { name: "Try again" }).click();
  await tab.getByRole("button", { name: "Compare their requests" }).waitFor();
  await tab.unroute("**/api/rooms/*/register");
  const stored = await tab.evaluate(() =>
    JSON.parse(sessionStorage.getItem("intentforge.tour.active-room.v1")),
  );
  assert.equal(stored.roomId, oldRoom.roomId);
  assert.equal(guideKeys.length, 1);
  const headers = { Authorization: "Bearer " + oldRoom.token };
  const oldState = await tab.request
    .get(base + "/api/rooms/" + oldRoom.roomId + "/state", { headers })
    .then((r) => r.json());
  assert.deepEqual(
    oldState.registrations.map((r) => [r.name, r.requestKey]),
    [["Jo Park", guideKeys[0]]],
  );

  // A previous client could also have a committed original comparison booking
  // and an unsatisfied local retry. Recognize the server row before stage one.
  const payload = {
    name: "Jo Park",
    ticketTier: "free",
    head: 1,
    quotedPriceCents: 0,
    answers: {},
  };
  const prefix = "intentforge.tour.pending.v1.";
  const slot =
    prefix +
    (await digest({
      room: oldRoom.roomId,
      session: oldRoom.token,
      route: "register",
      payload,
    }));
  const receipt = {
    payload,
    slot,
    key: guideKeys[0],
    expiresAt: oldState.expiresAt,
  };
  const registrationSlot = prefix + "registration." + oldRoom.roomId;
  await tab.evaluate(
    ({ receipt, registrationSlot }) => {
      sessionStorage.setItem(receipt.slot, receipt.key);
      sessionStorage.setItem(registrationSlot, JSON.stringify(receipt));
    },
    { receipt, registrationSlot },
  );
  const recoveryPosts = [];
  const observeRecovery = (request) => {
    if (request.method() === "POST") recoveryPosts.push(request.url());
  };
  tab.on("request", observeRecovery);
  await tab.reload();
  await tab.getByRole("button", { name: "Compare their requests" }).waitFor();
  tab.off("request", observeRecovery);
  assert.deepEqual(recoveryPosts, []);
  assert.deepEqual(
    await tab.evaluate(
      (keys) => keys.map((key) => sessionStorage.getItem(key)),
      [slot, registrationSlot],
    ),
    [null, null],
  );
  ok(
    "The guided room recovers a lost creation reply with one earlier booking. Comparison only previews. A lost apply reply recovers the updated workshop and the ordinary room keeps its pending registration.",
  );
}
