import assert from "node:assert/strict";

export async function reviewFromRequest({ page, room, ok }) {
  const tab = await page();
  await room(tab);
  const leo = tab.locator("article.request").filter({ hasText: "Leo" });
  const check = leo.getByRole("checkbox");
  await check.focus();
  const related = tab.locator(".allocation-values [data-related]");
  assert.match(await related.innerText(), /Planned cost/);
  assert.match(await related.innerText(), /Requested by Leo/);
  assert.match(await related.innerText(), /\$650/);
  assert.equal(
    await tab.getByRole("button", { name: "Reserve place" }).isEnabled(),
    true,
  );

  await leo
    .getByRole("button", { name: /Preview Leo's request alone/ })
    .click();
  const proof = tab.locator(".proof-sheet:visible");
  await proof.getByText("Ready for review").waitFor();
  assert.match(
    await proof.locator(".proof-total").innerText(),
    /\$50\s*to spare/,
  );
  assert.match(await tab.locator(".allocation-values").innerText(), /\$750/);
  assert.equal(
    await tab.getByRole("button", { name: "Preview only" }).isDisabled(),
    true,
  );
  await tab.getByRole("button", { name: "Back to current app" }).click();
  await tab.waitForFunction(() => document.activeElement?.id === "application");
  assert.doesNotMatch(
    await tab.locator(".allocation-values").innerText(),
    /\$750/,
  );
  ok(
    "A request points to its accepted setting and opens its isolated one-request proof",
  );
  await tab.context().close();
}

export async function reviewFromPhone({ page, room, ok }) {
  const tab = await page();
  await tab.setViewportSize({ width: 390, height: 844 });
  await room(tab);
  const views = tab.getByRole("navigation", { name: "Workspace views" });
  await tab.getByRole("button", { name: "Open full application" }).click();
  await views.getByRole("button", { name: "Requests", exact: true }).click();
  await tab.locator("article.request:visible").first().waitFor();
  assert.equal(
    await tab.getByRole("region", { name: "Workshop app" }).isVisible(),
    false,
  );
  await views.getByRole("button", { name: "App", exact: true }).click();
  await views.getByRole("button", { name: "Compare 2 changes" }).click();
  const proof = tab.locator(".proof-sheet:visible");
  await proof.getByText("Decision required").waitFor();
  assert.match(await proof.locator(".proof-total").innerText(), /\$50\s*short/);
  for (const person of ["Maya", "Leo"]) {
    assert.match(
      await proof
        .getByRole("button", { name: new RegExp(person + " alone") })
        .innerText(),
      /\$50 to spare/,
    );
  }
  await views.getByRole("button", { name: "Requests", exact: true }).click();
  const skip = tab.getByRole("link", { name: "Skip to workshop app" });
  await skip.focus();
  await tab.keyboard.press("Enter");
  await tab.waitForFunction(() => document.activeElement?.id === "application");
  assert.equal(
    await tab.getByRole("region", { name: "Workshop app" }).isVisible(),
    true,
  );
  ok(
    "The phone opens the combined witness directly and the keyboard skip link restores the working view",
  );
  await tab.context().close();
}
