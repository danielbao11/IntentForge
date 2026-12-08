import assert from "node:assert/strict";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi } from "./authority-client.ts";

// Exercise a real persisted interpretation error. Only the model is a fixture.
export async function recoverFailedRequest(page, base) {
  const store = createLocalStore();
  const request =
    "The final production sheet has our full workshop estimate. Please apply the organizer's total.";
  const quote =
    "Materials and room together will cost $683.42. The earlier whole-workshop estimate was $650.";
  let calls = 0;
  const app = createApp(store, {
    provider: {
      model: "fixture:sql-recovery",
      supportsReadbacks: true,
      async reserve() {},
      async run() {
        calls++;
        return { text: '{"edits":[["expense",68342]]}' };
      },
    },
  });
  const api = createApi(app);
  let owner;
  const read = async () =>
    (await api("/api/rooms/" + owner.roomId + "/state", undefined, owner)).body;
  try {
    await page.route("**/api/**", async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      const result = await app.fetch(
        new Request(req.url(), {
          method: req.method(),
          headers: await req.allHeaders(),
          ...(req.postData() ? { body: req.postData() } : {}),
        }),
      );
      const text = await result.text();
      if (path === "/api/rooms" && result.ok && req.method() === "POST") {
        owner = JSON.parse(text);
        const linked = await api(
          "/api/rooms/" + owner.roomId + "/source",
          {
            id: "production-sheet",
            title: "Production sheet",
            version: 0,
            text: quote,
          },
          owner,
        );
        assert.equal(linked.status, 200);
      }
      await route.fulfill({
        status: result.status,
        headers: Object.fromEntries(result.headers),
        body: text,
      });
    });
    await page.goto(base);
    await page.getByLabel("Attendee name").waitFor();
    const button = (name) => page.getByRole("button", { name, exact: true });
    const modal = page.getByRole("dialog");
    if (!(await button("Propose change").isVisible()))
      await button("Requests").click();
    await button("Propose change").click();
    await button("Interpret request").click();
    await modal
      .getByLabel("Source", { exact: true })
      .selectOption("production-sheet");
    await modal.getByLabel("Request", { exact: true }).fill(request);
    await modal
      .getByRole("button", { name: "Propose change", exact: true })
      .click();
    await modal.getByText("error", { exact: true }).waitFor();
    const state = await read(),
      old = state.proposals.find((p) => p.request === request);
    assert.equal(old.status, "error");
    assert.equal(old.inference.code, "invalid_model_output");
    assert.deepEqual(old.ops, []);
    const originalCalls = calls;
    assert.ok(originalCalls > 0);
    assert.equal(await button("Choose a quoted ticket price").count(), 0);
    await modal
      .getByRole("heading", {
        name: "Confirm how this request changes the workshop",
      })
      .waitFor();
    const recover = button("Choose the field and value");
    assert.equal(
      await recover.count(),
      1,
      "A saved interpretation error should offer direct manual recovery.",
    );
    if (process.env.INTENTFORGE_RECOVERY_SCREENS)
      await page.screenshot({
        path: process.env.INTENTFORGE_RECOVERY_SCREENS + "/error.png",
      });
    await recover.focus();
    await page.keyboard.press("Enter");
    const picker = modal.getByLabel("What should change?");
    assert.equal(await picker.inputValue(), "");
    assert.equal(
      await picker.evaluate((el) => el === document.activeElement),
      true,
    );
    assert.equal(
      await modal.getByLabel("Source", { exact: true }).inputValue(),
      "production-sheet",
    );
    assert.equal(await modal.getByLabel("Request note").inputValue(), request);
    const passage = "Materials and room together will cost $683.42.";
    assert.ok(
      await modal
        .getByRole("radio", { name: passage, exact: true })
        .isVisible(),
    );
    await picker.selectOption("expenseCents");
    await modal.getByLabel("New planned cost (USD)").fill("683.42");
    const pick = modal.getByRole("radio", { name: passage, exact: true });
    assert.equal(await pick.isChecked(), false);
    await pick.check();
    if (process.env.INTENTFORGE_RECOVERY_SCREENS)
      await page.screenshot({
        path: process.env.INTENTFORGE_RECOVERY_SCREENS + "/edit.png",
      });
    await modal
      .getByRole("button", { name: "Submit revised request", exact: true })
      .click();
    await button("Preview this request").waitFor();
    const updated = await read();
    const child = updated.proposals.find((p) => p.parentId === old.id);
    assert.deepEqual(child.anchors, [
      { sourceId: "production-sheet", quote: passage },
    ]);
    assert.equal(child.mode, "structured");
    assert.equal(child.request, request);
    assert.equal(child.author.id, old.author.id);
    assert.equal(child.sourceVersions["production-sheet"], 1);
    assert.equal(child.status, "pending");
    assert.deepEqual(child.ops, [
      { op: "set", target: "expenseCents", value: 68342 },
    ]);
    assert.equal(
      updated.proposals.find((p) => p.id === old.id).status,
      "superseded",
    );
    assert.equal(updated.spec.expenseCents, 65000);
    assert.equal(calls, originalCalls);
    await button("Preview this request").click();
    await page.getByText("$116.58", { exact: false }).first().waitFor();
  } finally {
    store.close();
  }
}
