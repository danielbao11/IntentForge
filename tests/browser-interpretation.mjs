// Inject validated provider outputs into a disposable room snapshot. This exercises
// the production UI without sending any provider requests.
import assert from "node:assert/strict";
import { join } from "node:path";

export async function interpretationUI(tab, base) {
  const choice = "Reserve 14 free places.";
  const original = "Can we make more room for free tickets?";
  const question = "How many free places should we reserve?";
  const quote = "Set aside fourteen free places for the workshop.";
  const requestId = "request-fixture";
  let aiRequests = 0;
  let submitted;
  const commands = [];
  tab.on("request", (r) => {
    if (
      r.method() === "POST" &&
      /\/api\/rooms\/[^/]+\//.test(r.url()) &&
      !r.url().endsWith("/preview")
    )
      commands.push(r.url().split("/").at(-1));
  });
  await tab.route("**/api/rooms/*/interpret", async (route) => {
    aiRequests++;
    submitted = route.request().postDataJSON();
    await route.fulfill({
      status: 503,
      json: {
        error: {
          code: "fixture",
          message: "Offline fixture received the explicit submission.",
        },
      },
    });
  });
  await tab.route("**/api/rooms/*/state", async (route) => {
    const response = await route.fetch(),
      room = await response.json();
    room.ai.available = true;
    const source = {
      id: requestId,
      version: 1,
      title: "Original request",
      text: original,
      hash: "fixture",
    };
    const archived = {
      id: "fixture-note",
      version: 1,
      title: "Allocation notes",
      text: quote,
      hash: "fixture",
    };
    room.sources.push(source, {
      ...archived,
      version: 2,
      text: "An updated discussion note.",
    });
    room.sourceHistory.push(source, archived, room.sources.at(-1));
    const shared = {
      author: room.actor,
      mode: "live",
      baseHead: room.head,
      createdAt: 0,
      sourceIds: ["fixture-note", requestId],
      sourceVersions: { "fixture-note": 1, [requestId]: 1 },
    };
    room.proposals.push(
      {
        ...shared,
        id: "fixture-clarification",
        request: original,
        interpretation: question,
        status: "clarification",
        ops: [],
        inference: { choices: [choice, "Keep the current allocation."] },
      },
      {
        ...shared,
        id: "fixture-citations",
        request: "Use the allocation note.",
        interpretation: "Reserve fourteen free places.",
        status: "stale",
        ops: [{ op: "set", target: "freePlaces", value: 14 }],
        anchors: [{ sourceId: "fixture-note", quote }],
      },
    );
    await route.fulfill({ response, json: room });
  });
  const btn = (name) => tab.getByRole("button", { name, exact: true });
  const dialog = () => tab.getByRole("dialog");
  const capture = async (name) => {
    if (process.env.INTENTFORGE_INTERPRETATION_SCREENS)
      await tab.screenshot({
        path: join(process.env.INTENTFORGE_INTERPRETATION_SCREENS, name),
        animations: "disabled",
      });
  };
  await tab.goto(base);
  await btn("14 free places").click();
  await dialog().getByRole("heading", { name: "Cited passages" }).waitFor();
  assert.equal(
    await dialog().locator(".citation-list blockquote").textContent(),
    quote,
  );
  assert.equal(await btn("Preview this request").count(), 0);
  assert.equal(await btn("Refresh at current head").count(), 0);
  await capture("citation-desktop.png");
  await btn("Allocation notes · v1").click();
  assert.equal(await dialog().locator("blockquote").textContent(), quote);
  assert.ok(
    await dialog()
      .getByText(/newer version/)
      .isVisible(),
  );
  assert.equal(await btn("Revise source").count(), 0);
  await tab.keyboard.press("Escape");
  await btn("14 free places").click();
  await btn("Original request").click();
  assert.equal(await btn("Revise source").count(), 0);
  await tab.keyboard.press("Escape");
  await tab.setViewportSize({ width: 390, height: 844 });
  await btn("Requests").click();
  await btn("Clarification requested").click();
  assert.equal(commands.length, 0);
  await capture("clarification-mobile.png");
  await btn(choice).focus();
  await tab.keyboard.press("Enter");
  const draft = dialog().getByLabel("Your revised request");
  await draft.waitFor();
  assert.equal(await draft.inputValue(), choice);
  assert.equal(await draft.evaluate((e) => document.activeElement === e), true);
  assert.equal(
    await dialog().getByLabel("Source", { exact: true }).inputValue(),
    "fixture-note",
  );
  assert.ok(await dialog().getByText(original, { exact: true }).isVisible());
  assert.ok(await dialog().getByText(question, { exact: true }).isVisible());
  assert.equal(await btn("Live AI").getAttribute("aria-pressed"), "true");
  assert.equal(
    await dialog().evaluate((e) => e.scrollWidth <= e.clientWidth),
    true,
  );
  await capture("reply-mobile.png");
  await draft.fill("Reserve 16 free places.");
  assert.deepEqual(commands, []);
  assert.equal(aiRequests, 0);
  await btn("Submit revised request").click();
  await dialog()
    .getByText("Offline fixture received the explicit submission.")
    .waitFor();
  assert.equal(aiRequests, 1);
  assert.deepEqual(submitted, {
    baseHead: 1,
    sourceVersions: { brief: 1, "fixture-note": 2 },
    sourceIds: ["fixture-note"],
    parentId: "fixture-clarification",
    request: "Reserve 16 free places.",
  });
  assert.equal(await draft.inputValue(), "Reserve 16 free places.");
}
