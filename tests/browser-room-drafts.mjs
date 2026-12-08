import assert from "node:assert/strict";

export async function draftRaces(
  draftingOwner,
  draftingEditor,
  command,
  ok,
  capture,
) {
  const click = (page, name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click(draftingEditor, "Propose change");
  const drafting = draftingEditor.getByRole("dialog");
  await drafting
    .getByLabel("Source", { exact: true })
    .selectOption("cost-note");
  const requestNote =
    "Ask about experience so the facilitator can plan groups.";
  await drafting.getByLabel("Request note").fill(requestNote);
  // Pause a real editor submission while a separate organizer updates the source.
  let captured;
  const capturedRequest = new Promise((resolve) => {
    captured = resolve;
  });
  let release;
  const released = new Promise((resolve) => {
    release = resolve;
  });
  await draftingEditor.route(
    "**/propose",
    async (route) => {
      captured();
      await released;
      await route.continue();
    },
    { times: 1 },
  );
  const firstResponse = draftingEditor.waitForResponse((r) =>
    r.url().endsWith("/propose"),
  );
  await drafting
    .getByRole("button", { name: "Propose change", exact: true })
    .click();
  await capturedRequest;
  const updatedCostNote =
    "The current workshop expenses are $725. Verify the equipment invoice.";
  const edit = await command(draftingOwner, "source", {
    id: "cost-note",
    title: "Expense update",
    version: 1,
    text: updatedCostNote,
  });
  assert.equal(edit.status, 200);
  release();
  assert.equal((await firstResponse).status(), 409);
  await drafting.getByText(updatedCostNote).waitFor();
  assert.equal(
    await drafting.getByLabel("Request note").inputValue(),
    requestNote,
  );
  assert.ok(
    await drafting
      .getByRole("button", { name: "Propose change", exact: true })
      .isDisabled(),
  );
  const earlierCost = draftingEditor
    .locator("article.request")
    .filter({ hasText: "Leo" });
  assert.ok(await earlierCost.getByRole("checkbox").isDisabled());
  assert.ok(
    await earlierCost.getByText("Source changed", { exact: true }).isVisible(),
  );
  if (capture) await capture(draftingEditor, "proposal-conflict");
  await drafting
    .getByRole("button", { name: "Use this updated information" })
    .click();
  await drafting
    .getByRole("button", { name: "Propose change", exact: true })
    .click();
  await draftingEditor
    .getByRole("heading", { name: "Request detail" })
    .waitFor();
  await draftingEditor
    .getByRole("dialog")
    .getByRole("button", { name: /Expense update/ })
    .click();
  assert.equal(
    await draftingEditor.getByRole("dialog").locator("blockquote").innerText(),
    updatedCostNote,
  );
  ok(
    "A delayed editor submission preserves its draft and requires review of the organizer's changed source",
  );
  await click(draftingOwner, "Cover costs at capacity");
  const sourcePanel = draftingOwner.getByRole("dialog");
  await click(draftingOwner, "Revise source");
  const ownText =
    "Keep the initial workshop requirements. Add a travel access note.";
  const concurrentText =
    "Keep the initial workshop requirements. Add a venue access note.";
  await sourcePanel.getByLabel("Revised source text").fill(ownText);
  // Another organizer tab writes using the same authenticated organizer capability.
  assert.equal(
    (
      await command(draftingOwner, "source", {
        id: "brief",
        title: "Workshop brief",
        version: 1,
        text: concurrentText,
      })
    ).status,
    200,
  );
  const latest = sourcePanel.getByRole("button", {
    name: "Use v2 as edit base",
  });
  await latest.waitFor({ timeout: 6500 });
  assert.equal(
    await sourcePanel.getByLabel("Revised source text").inputValue(),
    ownText,
  );
  assert.ok(
    await sourcePanel
      .getByRole("button", { name: "Save source version" })
      .isDisabled(),
  );
  await sourcePanel.getByText(concurrentText).waitFor();
  if (capture) await capture(draftingOwner, "source-conflict");
  await click(draftingOwner, "View current source (v2)");
  assert.equal(
    await sourcePanel.getByLabel("Revised source text").inputValue(),
    ownText,
  );
  assert.ok(await latest.isVisible());
  await latest.click();
  const reconciledText =
    concurrentText + " Also include the travel access note.";
  await sourcePanel.getByLabel("Revised source text").fill(reconciledText);
  await click(draftingOwner, "Save source version");
  await sourcePanel
    .getByRole("button", { name: "Revise source", exact: true })
    .waitFor();
  assert.equal(
    await sourcePanel.locator("blockquote").innerText(),
    reconciledText,
  );
  ok(
    "A concurrent organizer edit retains the unsaved source text and requires an explicit new base",
  );
}
