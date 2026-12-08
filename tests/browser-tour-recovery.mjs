// Exercise both tab-local session scopes using real HTTP mutations and lost replies.
import assert from "node:assert/strict";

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

  await tab.goto(base + "/tour");
  await tab.getByRole("button", { name: "Compare their requests" }).waitFor();
  const ids = await tab.evaluate(() =>
    ["intentforge.active-room.v1", "intentforge.tour.active-room.v1"].map(
      (key) => JSON.parse(sessionStorage.getItem(key)).roomId,
    ),
  );
  assert.notEqual(ids[0], ids[1]);

  const seedKeys = [];
  await tab.route("**/api/rooms/*/register", async (route) => {
    seedKeys.push(route.request().headers()["idempotency-key"]);
    if (seedKeys.length > 1) return route.continue();
    assert.equal((await route.fetch()).ok(), true);
    return route.abort("connectionreset");
  });
  await tab.getByRole("button", { name: "Compare their requests" }).click();
  await tab.getByRole("alert").filter({ hasText: "interrupted" }).waitFor();
  await tab.reload();
  await tab.getByRole("button", { name: "Compare their requests" }).click();
  await tab.getByRole("button", { name: "Explore the tradeoffs" }).click();
  assert.equal(seedKeys.length, 2);
  assert.ok(seedKeys[0]);
  assert.equal(seedKeys[0], seedKeys[1]);
  await tab.unroute("**/api/rooms/*/register");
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
  ok(
    "The guided room preserves the ordinary room’s pending retry; a lost booking reply reuses its key and a lost apply reply recovers the committed workshop.",
  );
}
