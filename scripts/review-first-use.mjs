import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const [address, output] = process.argv.slice(2);
if (!address || !output)
  throw new Error("Supply a local server URL and an output directory.");
const { origin, hostname, protocol } = new URL(address);
if (
  protocol !== "http:" ||
  !["127.0.0.1", "localhost", "[::1]"].includes(hostname)
)
  throw new Error("Visual checks use a disposable local workshop.");
const directory = resolve(output);
await mkdir(directory, { recursive: true });
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const browser = await chromium.launch();
const views = [];
try {
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [768, 1024],
    [390, 844],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      hasTouch: width <= 768,
      reducedMotion: "reduce",
    });
    try {
      const page = await ctx.newPage();
      const audits = origin + "/test-assets/axe.min.js";
      await page.route(audits, (route) =>
        route.fulfill({ path: axePath, contentType: "text/javascript" }),
      );
      async function capture(view) {
        await page.evaluate(
          async (keepPosition) => {
            await document.fonts.ready;
            if (!keepPosition) window.scrollTo(0, 0);
          },
          (view === "decision" && width === 390) ||
            ["booking", "registered"].includes(view),
        );
        if (!(await page.evaluate(() => !!window.axe)))
          await page.addScriptTag({ url: audits });
        await page.mouse.move(0, 0);
        await page.screenshot({
          path: join(directory, view + "-" + width + ".png"),
          animations: "disabled",
        });
        const result = await page.evaluate(async () => {
          const { violations, incomplete, passes } = await window.axe.run(
            document,
            {
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
              },
            },
          );
          const format = (arr) =>
            arr.map((v) => ({
              id: v.id,
              targets: v.nodes.map((n) => n.target),
            }));
          const contrast = passes.find((rule) => rule.id === "color-contrast");
          const samples = (contrast?.nodes ?? []).flatMap((node) =>
            node.any
              .filter((check) => Number.isFinite(check.data?.contrastRatio))
              .map((check) => ({
                target: node.target,
                ratio: check.data.contrastRatio,
                required: check.data.expectedContrastRatio,
                ink: check.data.fgColor,
                paper: check.data.bgColor,
              })),
          );
          samples.sort((a, b) => a.ratio - b.ratio);
          return {
            measuredTextContrast: { count: samples.length, lowest: samples[0] },
            pageWidth: document.documentElement.scrollWidth,
            violations: format(violations),
            incomplete: format(incomplete),
          };
        });
        const actionNames = {
          introduction: "Try the interactive demo",
          requests: "Compare their requests",
          compare: "See ways to cover the shortfall",
          applied: "Try the updated form",
        };
        const label = actionNames[view];
        const box =
          label &&
          (await page
            .getByRole(view === "introduction" ? "link" : "button", {
              name: label,
              exact: true,
            })
            .boundingBox());
        const nextAction = box && {
          label,
          top: Math.round(box.y),
          bottom: Math.round(box.y + box.height),
        };
        views.push({ view, width, height, ...result, nextAction });
        console.log(
          view,
          width,
          result.pageWidth,
          JSON.stringify(result.violations),
        );
      }
      await page.goto(origin);
      const open = page.getByRole("link", { name: "Try the interactive demo" });
      await open.waitFor();
      await capture("introduction");
      const box = await open.boundingBox();
      assert.ok(
        box && box.y + box.height <= height,
        "First action must fit the opening viewport at " + width,
      );
      await open.click();
      const compare = page.getByRole("button", {
        name: "Compare their requests",
      });
      await compare.waitFor();
      await capture("requests");
      await compare.click();
      await page.locator(".tour-combined").waitFor();
      const disclosures = page.locator(
        ".tour-individual button[aria-controls]",
      );
      for (const [index, disclosure] of (await disclosures.all()).entries()) {
        const target = page.locator(
          "#" + (await disclosure.getAttribute("aria-controls")),
        );
        assert.equal(await disclosure.getAttribute("aria-expanded"), "false");
        assert.equal(
          await target.isVisible(),
          false,
          "An unopened source must be visually collapsed at " + width,
        );
        await disclosure.click();
        assert.equal(await disclosure.getAttribute("aria-expanded"), "true");
        assert.ok(
          await target.isVisible(),
          "A selected request must show its original text",
        );
        if (index === 0) {
          const source = target.locator("summary").first();
          await source.click();
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({
            path: join(directory, "trace-" + width + ".png"),
            animations: "disabled",
          });
          await source.click();
        }
        await disclosure.click();
        assert.equal(
          await target.isVisible(),
          false,
          "Closing the request must hide its original text",
        );
      }
      await capture("compare");
      await page
        .getByRole("button", { name: "See ways to cover the shortfall" })
        .click();
      await capture("options");
      await page
        .getByRole("button", { name: /Raise the ticket to \$27/ })
        .click();
      await page.waitForFunction(() =>
        document
          .querySelector(".tour-resolution")
          ?.textContent?.includes("These terms cover"),
      );
      await capture("decision");
      await page
        .getByRole("button", { name: "Approve and update the app" })
        .click();
      await page.getByLabel("Attendee name").waitFor();
      await capture("applied");
      await page
        .getByRole("button", { name: "View Jo Park’s booking" })
        .click();
      const jo = page.locator(".record-list li").filter({ hasText: "Jo Park" });
      await jo.waitFor();
      assert.match(await jo.innerText(), /\$0/);
      await capture("booking");
      await page.getByRole("button", { name: "Try the updated form" }).click();
      await page.getByLabel("Attendee name").fill("River Gray");
      await page.getByRole("button", { name: "Reserve place" }).click();
      await page.getByText(/Registered · River Gray/).waitFor();
      await page.getByRole("button", { name: /Records 2/ }).click();
      const river = page
        .locator(".record-list li")
        .filter({ hasText: "River Gray" });
      await river.scrollIntoViewIfNeeded();
      assert.match(await river.innerText(), /\$27/);
      assert.match(await jo.innerText(), /\$0/);
      await capture("registered");
    } finally {
      await ctx.close();
    }
  }
} finally {
  await writeFile(
    join(directory, "checks.json"),
    JSON.stringify({ chromium: browser.version(), views }, null, 2) + "\n",
  );
  await browser.close();
}
assert.equal(views.length, 32);
for (const entry of views) {
  assert.equal(
    entry.pageWidth,
    entry.width,
    entry.view + " horizontally overflows",
  );
  assert.deepEqual(
    entry.violations,
    [],
    entry.view + " has accessibility violations at " + entry.width,
  );
}
