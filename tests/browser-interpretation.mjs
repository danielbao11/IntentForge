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
  let responseStatus = 503;
  let responseMessage = "Offline fixture received the explicit submission.";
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
      status: responseStatus,
      json: {
        error: {
          code: responseStatus === 429 ? "quota_exhausted" : "fixture",
          message: responseMessage,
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
  await tab.goto(base + "/workspace");
  await btn("14 free places").click();
  await dialog().getByRole("heading", { name: "Cited passages" }).waitFor();
  assert.equal(
    await dialog().locator(".citation-list blockquote").textContent(),
    quote,
  );
  assert.ok(
    await dialog().getByText("Source changed", { exact: true }).isVisible(),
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
  assert.equal(
    await btn("Interpret request").getAttribute("aria-pressed"),
    "true",
  );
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

  // A failed interpreter must leave the draft recoverable with the keyboard.
  await btn("Continue as a structured edit").focus();
  await tab.keyboard.press("Enter");
  const picker = dialog().getByLabel("What should change?");
  await picker.waitFor();
  await tab.waitForFunction(() => document.activeElement?.tagName === "SELECT");
  assert.ok(await picker.evaluate((e) => document.activeElement === e));
  assert.equal(await picker.inputValue(), "");
  assert.equal(await draft.inputValue(), "Reserve 16 free places.");
  assert.equal(await dialog().getByRole("alert").count(), 0);
  assert.equal(aiRequests, 1);

  // A new, unstructured request must not silently inherit the example dropdown.
  await tab.keyboard.press("Escape");
  await btn("Propose change").click();
  await btn("Interpret request").click();
  const note = "Reserve ten free places for this workshop.";
  responseStatus = 429;
  responseMessage = "The daily inference allowance is exhausted.";
  await dialog().getByLabel("Request", { exact: true }).fill(note);
  await dialog()
    .getByRole("button", { name: "Propose change", exact: true })
    .click();
  await dialog().getByText(responseMessage, { exact: true }).waitFor();
  assert.equal(await btn("Retry interpretation").count(), 0);
  assert.ok(await btn("Continue as a structured edit").isVisible());
  await btn("Structured edit").click();
  assert.equal(await picker.inputValue(), "");
  assert.equal(await dialog().getByRole("alert").count(), 0);
  assert.equal(await dialog().getByRole("textbox").inputValue(), note);
  assert.equal(await picker.evaluate((e) => e.checkValidity()), false);
  await picker.selectOption("freePlaces");
  await dialog().getByLabel("New free places").fill("10");
  await dialog()
    .getByRole("button", { name: "Propose change", exact: true })
    .click();
  await btn("Preview this request").waitFor();
  assert.ok(await dialog().getByText(note, { exact: true }).isVisible());
  assert.equal(aiRequests, 2);
}
