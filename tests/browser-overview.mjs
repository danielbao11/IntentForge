import assert from "node:assert/strict";

export async function overview({ page, base, ok }) {
  const tab = await page();
  try {
    const apiRequests = [];
    tab.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/"))
        apiRequests.push(r.method());
    });
    await tab.goto(base);
    const main = tab.getByRole("main");
    const watch = main.getByRole("link", { name: /watch.*walkthrough/i });
    assert.equal(await watch.getAttribute("href"), "/demo.html");
    assert.equal(
      await main
        .getByRole("link", { name: "Try the interactive demo" })
        .getAttribute("href"),
      "/tour",
    );
    const proof = main.getByRole("figure", {
      name: "Ticket sales must cover costs.",
    });
    assert.match(await proof.innerText(), /\$150 to spare/);
    assert.equal(await proof.getByText(/\$50 to spare on its own/).count(), 2);
    assert.match(await proof.innerText(), /\$50 short/);
    const targets = await main
      .getByRole("list")
      .getByRole("link")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    assert.deepEqual(targets, [
      "/tour?view=requests",
      "/tour?view=comparison",
      "/tour?view=options",
      "/workspace?inspect=field",
      "/workspace?inspect=share",
      "/workspace?inspect=history",
    ]);
    await tab.setViewportSize({ width: 390, height: 844 });
    const nav = tab.getByRole("navigation", { name: "Project" });
    const menu = nav.getByRole("button", { name: "Menu" });
    await menu.focus();
    await tab.keyboard.press("Enter");
    assert.equal(await menu.getAttribute("aria-expanded"), "true");
    const source = nav.getByRole("link", { name: "GitHub" });
    assert.equal(
      await source.getAttribute("href"),
      "https://github.com/danielbao11/IntentForge",
    );
    await source.focus();
    await tab.keyboard.press("Escape");
    assert.equal(await menu.getAttribute("aria-expanded"), "false");
    assert.equal(
      await menu.evaluate((b) => b === document.activeElement),
      true,
    );
    const bounds = await watch.boundingBox();
    assert.ok(bounds && bounds.y + bounds.height <= 844);
    assert.deepEqual(apiRequests, []);
    ok(
      "The overview shows the individual and combined forecasts, links all six capabilities and the film, and supports a keyboard-operated mobile menu without creating a room.",
    );
  } finally {
    await tab.context().close();
  }
}
