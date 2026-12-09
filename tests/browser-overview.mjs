import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export async function offlineOverview({ page, base, ok }) {
  const directory = await mkdtemp(join(tmpdir(), "intentforge-export-"));
  const file = join(directory, "calculator.html");
  const tab = await page();
  try {
    execFileSync(process.execPath, ["scripts/export-guided.mjs", file, base]);
    await tab.context().setOffline(true);
    for (const mode of ["disk", "preview"]) {
      if (mode === "disk") await tab.goto(pathToFileURL(file).href);
      else {
        await tab.goto("about:blank");
        await tab.setContent(await readFile(file, "utf8"));
      }
      await tab.getByLabel("Preview a replacement price").check();
      await tab.getByLabel("Paid places already booked at $25").fill("4");
      assert.equal(
        await tab.locator(".verdict strong").innerText(),
        "$2 short",
      );
      assert.equal(
        await tab
          .getByRole("link", { name: "Full workspace" })
          .evaluate((a) => a.href),
        base + "/workspace",
      );
    }
    ok(
      "The self-contained calculator opens from disk and in an opaque-origin preview, recalculates offline and links to the intended workspace.",
    );
  } finally {
    await tab.context().close();
    await rm(directory, { recursive: true, force: true });
  }
}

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
    const maya = proof.getByRole("checkbox", {
      name: "Include Maya’s request",
    });
    const leo = proof.getByRole("checkbox", { name: "Include Leo’s request" });
    const forecast = proof.getByRole("status");
    await maya.focus();
    await tab.keyboard.press("Space");
    assert.match(await forecast.innerText(), /Leo’s request alone/);
    assert.match(await forecast.innerText(), /\$800 in ticket sales/);
    assert.match(await forecast.innerText(), /\$50 to spare/);
    await leo.uncheck();
    assert.match(await forecast.innerText(), /Original plan/);
    assert.match(await forecast.innerText(), /\$150 to spare/);
    await maya.check();
    assert.match(await forecast.innerText(), /Maya’s request alone/);
    assert.match(await forecast.innerText(), /\$700 in ticket sales/);
    assert.match(await forecast.innerText(), /\$50 to spare/);
    await leo.check();
    assert.match(await forecast.innerText(), /Both requests together/);
    assert.match(await forecast.innerText(), /\$50 short/);
    const targets = await main
      .getByRole("list")
      .getByRole("link")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    assert.deepEqual(targets, [
      "/tour?view=requests#clarification",
      "/tour?view=comparison",
      "/tour?view=options",
      "/form-evolution",
      "/collaboration",
      "/workspace?from=tour&inspect=price",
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
      "https://github.com/danielbao11/IntentForge#readme",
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
    await tab.addStyleTag({ content: "html { font-size: 200% !important }" });
    await maya.uncheck();
    await forecast.getByText("Leo’s request alone").waitFor();
    assert.equal(
      await tab.evaluate(() => document.documentElement.scrollWidth <= 390),
      true,
      "The forecast must fit a 390px phone with enlarged text.",
    );
    assert.deepEqual(apiRequests, []);
    ok(
      "The overview shows the individual and combined forecasts, links all six capabilities and the film, and supports a keyboard-operated mobile menu without creating a room.",
    );
  } finally {
    await tab.context().close();
  }
}
