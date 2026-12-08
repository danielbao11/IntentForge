import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const [address, output] = process.argv.slice(2);
if (!address || !output)
  throw Error("Supply a local workshop URL and an output directory.");
const { origin, protocol, hostname } = new URL(address);
if (
  protocol !== "http:" ||
  !["localhost", "127.0.0.1", "[::1]"].includes(hostname)
)
  throw Error("Use a disposable room on the local SQLite server.");
await mkdir(output, { recursive: true });
const axe = fileURLToPath(import.meta.resolve("axe-core/axe.min.js"));
const browser = await chromium.launch();
const measurements = {
  chromium: browser.version(),
  comparisonPaintMs: [],
  views: [],
};
try {
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [768, 1024],
    [390, 844],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: width <= 768,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.route("**/interpret", (route) => route.abort());
    const button = (name) =>
      page
        .getByRole("button", { name, exact: true })
        .filter({ visible: true })
        .first();
    const capture = async (name) => {
      await page.mouse.move(0, 0);
      await page.evaluate(async () => {
        await document.fonts.ready;
        window.scrollTo(0, 0);
        await new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        );
      });
      const filename = name + "-" + width + "x" + height + ".png";
      await page.screenshot({
        path: join(output, filename),
        animations: "disabled",
      });
      const result = await page.evaluate(async () => {
        const { violations, incomplete } = await window.axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          },
        });
        const nodes = (entries) =>
          entries.map(({ id, nodes }) => ({
            id,
            targets: nodes.map((node) => node.target),
          }));
        return {
          pageWidth: document.documentElement.scrollWidth,
          axeVersion: window.axe.version,
          violations: nodes(violations),
          incomplete: nodes(incomplete),
        };
      });
      measurements.views.push({ filename, width, height, ...result });
      console.log(filename, result.violations.length, "axe violations");
    };
    await page.goto(origin + "/workspace");
    await page.getByLabel("Attendee name").waitFor();
    const auditScript = origin + "/test-assets/axe.min.js";
    await page.route(auditScript, (route) =>
      route.fulfill({ path: axe, contentType: "application/javascript" }),
    );
    await page.addScriptTag({ url: auditScript });
    await capture("workshop");
    if (width === 390) {
      await button("Requests").tap();
      await capture("requests");
      await button("App").tap();
    }
    const compare = button("Compare 2 changes");
    await page.evaluate(() => {
      document.addEventListener(
        "click",
        () => {
          const start = performance.now();
          const observe = () => {
            const visibleGap = [
              ...document.querySelectorAll(".proof-total"),
            ].some(
              (el) =>
                el.getClientRects().length &&
                /\$50\s*short/.test(el.textContent),
            );
            if (visibleGap)
              requestAnimationFrame(() => {
                window.comparisonPaintMs = performance.now() - start;
              });
            else if (performance.now() - start < 8000)
              requestAnimationFrame(observe);
          };
          requestAnimationFrame(observe);
        },
        { capture: true, once: true },
      );
    });
    if (width <= 768) await compare.tap();
    else await compare.click();
    const offer = page
      .getByRole("button", { name: /Set ticket to \$27/ })
      .filter({ visible: true })
      .first();
    await offer.waitFor();
    await page.waitForFunction(() => Number.isFinite(window.comparisonPaintMs));
    measurements.comparisonPaintMs.push({
      width,
      height,
      ms: await page.evaluate(() => Math.round(window.comparisonPaintMs)),
    });
    await capture("witness");
    if (width === 1440) {
      await button("Read agreement").click();
      await page.getByRole("dialog").waitFor();
      await capture("source");
      await page.keyboard.press("Escape");
      await offer.click();
      await page
        .getByLabel("Reason for the decision")
        .fill("Keep twelve free places and cover the updated expense.");
      await capture("decision");
      await button("Review updated terms").click();
      await button("Approve these terms").click();
      await button("Apply these changes").click();
      await page.getByText(/Revision 2 accepted/).waitFor();
      await capture("accepted");
      await button("Propose change").click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Propose change", exact: true })
        .click();
      await button("Preview this request").click();
      await page.getByLabel(/Experience level/).waitFor();
      await capture("field");
      await button("Apply these changes").click();
      await page.getByText(/Revision 3 accepted/).waitFor();
      await page.getByLabel("Attendee name").fill("River Ellis");
      await page.getByLabel(/Experience level/).selectOption("Advanced");
      await button("Reserve place").click();
      await button("View record").click();
      await page.getByText("Advanced", { exact: true }).waitFor();
      await capture("record");
    }
    await context.close();
  }
  await writeFile(
    join(output, "screen-checks.json"),
    JSON.stringify(measurements, null, 2) + "\n",
  );
  for (const view of measurements.views) {
    assert.equal(view.pageWidth, view.width, view.filename + " overflowed");
    assert.deepEqual(
      view.violations,
      [],
      view.filename + " has accessibility findings",
    );
  }
} finally {
  await browser.close();
}
