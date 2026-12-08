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
        inference: {
          code: "source_verified_edit",
          attempts: [{ readback: true }],
        },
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
    await btn("Choose a quoted ticket price").count(),
    0,
    "A stale free-seat proposal should offer a new revision of its own field.",
  );

  await dialog()
    .getByText("The workshop matched this edit", { exact: false })
    .waitFor();
  assert.equal(
    await dialog()
      .getByText("The live model selected this reading", { exact: false })
      .count(),
    0,
  );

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
  assert.equal(
    await btn("Choose a quoted ticket price").count(),
    0,
    "A question about free tickets has no monetary quote to confirm.",
  );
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

export async function revisionTargetUI(recovery, base, click) {
  await recovery.goto(base);
  await recovery.getByLabel("Attendee name").waitFor();
  await click(recovery, "Propose change");
  const revisionDialog = recovery.getByRole("dialog");
  await click(revisionDialog, "Guided question");
  await revisionDialog
    .getByLabel("Curated request")
    .selectOption("unsupported");
  await click(revisionDialog, "Review unsupported request");
  await click(revisionDialog, "Propose a revision");
  const field = revisionDialog.getByLabel("What should change?");
  assert.equal(
    await field.inputValue(),
    "",
    "An unsupported request cannot supply a default field for its revision",
  );
  assert.ok(await field.evaluate((element) => element.validity.valueMissing));
  const sent = [];
  recovery.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/propose"))
      sent.push(request.postDataJSON());
  });
  await click(revisionDialog, "Submit revised request");
  assert.ok(await field.isVisible());
  assert.equal(sent.length, 0);
  await field.selectOption("capacity");
  await revisionDialog.getByRole("spinbutton").fill("52");
  await revisionDialog
    .getByRole("textbox")
    .fill("Set the room capacity to 52.");
  await click(revisionDialog, "Submit revised request");
  await revisionDialog
    .getByRole("button", { name: "Preview this request" })
    .waitFor();
  assert.equal(sent.length, 1);
  assert.ok(sent[0].parentId);
  assert.deepEqual(sent[0].ops, [{ op: "set", target: "capacity", value: 52 }]);
}

export async function reviseDropdownUI(page, base, click, command) {
  await page.goto(base);
  await page.getByLabel("Attendee name").waitFor();
  const field = {
    id: "studio-track",
    label: "Studio track",
    options: ["Print", "Clay"],
    kind: "select",
    required: false,
  };
  const original = await command(page, "propose", {
    request: "Add an optional studio track question.",
    ops: [{ op: "addField", field }],
  });
  assert.equal(original.status, 200);
  await page.reload();
  await page
    .getByRole("button", {
      name: "Discussion for Add studio track",
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog");
  await click(dialog, "Propose a revision");
  assert.equal(
    await dialog.getByLabel("What should change?").inputValue(),
    "dropdown",
  );
  assert.equal(
    await dialog.getByLabel("Dropdown label").inputValue(),
    field.label,
  );
  const choices = dialog.getByLabel("Choices, one per line");
  assert.equal(await choices.inputValue(), "Print\nClay");
  await choices.fill("Clay\nPrint\nGlass");
  await dialog
    .getByLabel("Request note")
    .fill("Offer the studio tracks with clay first and include glass.");
  const changed = page.waitForRequest(
    (req) => req.method() === "POST" && req.url().endsWith("/propose"),
  );
  await click(dialog, "Submit revised request");
  const body = (await changed).postDataJSON();
  assert.equal(body.parentId, original.result.proposalId);
  assert.deepEqual(body.ops, [
    {
      op: "addField",
      field: { ...field, options: ["Clay", "Print", "Glass"] },
    },
  ]);
  await dialog.getByRole("button", { name: "Preview this request" }).waitFor();
}

export async function customDropdownRecovery(page, base, click) {
  await page.goto(base);
  await page.getByLabel("Attendee name").fill("Robin Lake");
  await click(page, "Reserve place");
  await page.getByText("Registered · Robin Lake", { exact: false }).waitFor();
  await click(page, "Propose change");
  const dialog = page.getByRole("dialog");
  await click(dialog, "Guided question");
  await dialog.getByLabel("Curated request").selectOption("unsupported");
  await click(dialog, "Review unsupported request");
  await click(dialog, "Propose a revision");
  await dialog
    .getByLabel("What should change?")
    .selectOption({ label: "Add a custom optional dropdown" });
  await dialog.getByLabel("Dropdown label").fill("Studio track");
  const choices = dialog.getByLabel("Choices, one per line");
  await choices.fill("Print\nprint");
  await click(dialog, "Submit revised request");
  await dialog.getByText("Dropdown choices must be distinct.").waitFor();
  await choices.fill("Print\nClay");
  await dialog
    .getByLabel("Request note")
    .fill("Ask which studio track the attendee wants.");
  const sent = page.waitForRequest(
    (request) =>
      request.method() === "POST" && request.url().endsWith("/propose"),
  );
  await click(dialog, "Submit revised request");
  const body = (await sent).postDataJSON();
  assert.ok(body.parentId);
  assert.deepEqual(body.ops, [
    {
      op: "addField",
      field: {
        id: "question-studio-track",
        label: "Studio track",
        kind: "select",
        required: false,
        options: ["Print", "Clay"],
      },
    },
  ]);
  await click(dialog, "Preview this request");
  await click(page, "Accept revision");
  await page.getByText("Revision 2 accepted.", { exact: false }).waitFor();
  await page.getByLabel("Attendee name").fill("Alex Bay");
  await page.getByLabel(/Studio track/).selectOption("Clay");
  await click(page, "Reserve place");
  await page.getByText("Registered · Alex Bay", { exact: false }).waitFor();
  await page.reload();
  await page.getByRole("button", { name: /^Records 2/ }).click();
  const records = page.locator(".record-list li");
  assert.match(
    await records.filter({ hasText: "Alex Bay" }).innerText(),
    /Clay/,
  );
  assert.match(
    await records.filter({ hasText: "Robin Lake" }).innerText(),
    /Not provided/,
  );
}

export async function reviseOfflineDirective(page, base, click) {
  await page.goto(base);
  await page.getByLabel("Attendee name").waitFor();
  await click(page, "Propose change");
  const dialog = page.getByRole("dialog");
  await click(dialog, "Interpret request");
  const original = "Set the planned workshop expense to $777.21.";
  await dialog.getByLabel("Request", { exact: true }).fill(original);
  const interpreted = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/interpret"),
  );
  await click(dialog, "Propose change");
  const response = await interpreted;
  assert.equal(response.status(), 200);
  const { proposalId } = await response.json();

  await click(dialog, "Propose a revision");
  assert.equal(
    await dialog
      .getByRole("button", { name: "Structured edit" })
      .getAttribute("aria-pressed"),
    "true",
    "An offline revision of an explicit command must open an available method",
  );
  assert.equal(
    await dialog.getByRole("button", { name: "Interpret request" }).count(),
    0,
  );
  assert.equal(
    await dialog.getByLabel("What should change?").inputValue(),
    "expenseCents",
  );
  const value = dialog.getByRole("spinbutton");
  assert.equal(await value.inputValue(), "777.21");
  await value.fill("711.15");
  await dialog
    .getByLabel("Request note")
    .fill("Set the planned workshop expense to $711.15.");
  const revision = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/propose"),
  );
  await click(dialog, "Submit revised request");
  const submitted = await revision;
  assert.equal(submitted.status(), 200);
  const payload = submitted.request().postDataJSON();
  assert.equal(payload.parentId, proposalId);
  assert.deepEqual(payload.ops, [
    { op: "set", target: "expenseCents", value: 71115 },
  ]);
  await dialog.getByRole("button", { name: "Preview this request" }).waitFor();
}
