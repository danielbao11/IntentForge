import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { basename, extname, join } from "node:path";
import { chromium } from "playwright";

// Run from the repository root after npm run build. Use Chrome's H.264 decoder.
const { version } = JSON.parse(await readFile("package.json", "utf8"));
const tag = `v${version}`;
const repository = "https://github.com/danielbao11/IntentForge";
const policy = (await readFile("dist/_headers", "utf8")).match(
  /Content-Security-Policy: (.+)/,
)[1];
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".png": "image/png",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
  ".vtt": "text/vtt",
};
let downloads = 0;
let failVideo = false;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const file = ["/demo.html", "/guided.html"].includes(url.pathname)
    ? join("dist", basename(url.pathname))
    : join("dist/assets", basename(url.pathname));
  try {
    const bytes = await readFile(file);
    if (extname(file) === ".mp4") {
      downloads++;
      if (failVideo) {
        res.writeHead(503);
        return res.end();
      }
    }
    // This host deliberately ignores Range, as observed on the public endpoint.
    res.writeHead(200, {
      "Content-Type": mime[extname(file)],
      "Content-Length": bytes.length,
      "Content-Security-Policy": policy,
    });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const url = "http://127.0.0.1:" + server.address().port + "/demo.html";
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
    });
    const page = await context.newPage();
    const count = downloads;
    const allowDownload = Promise.withResolvers();
    await page.route("**/*.mp4", async (route) => {
      await allowDownload.promise;
      await route.continue();
    });
    await page.goto(url);
    page.setDefaultTimeout(8000);
    const primary = page.getByRole("link", {
      name: "Try the interactive demo",
    });
    assert.equal(await primary.getAttribute("href"), "/tour");
    const actionBox = await primary.boundingBox();
    assert.ok(
      actionBox && actionBox.y + actionBox.height <= 844,
      "The tour action is visible before scrolling",
    );
    const summary = page.locator("#recording > summary");
    assert.equal(await page.locator("video").isVisible(), false);
    assert.equal(
      downloads,
      count,
      "Opening the tour invitation does not download a film",
    );
    await summary.focus();
    await page.keyboard.press("Enter");
    await page
      .getByRole("status")
      .filter({ hasText: "Loading the recording" })
      .waitFor();
    allowDownload.resolve();
    await page.waitForFunction(
      () => document.querySelector("video").duration === 93,
    );
    assert.equal(
      await page.getByRole("status").innerText(),
      "English captions available",
    );
    const video = page.locator("video");
    await video.focus();
    await page.keyboard.press("Space");
    await page.waitForFunction(
      () => document.querySelector("video").currentTime > 0,
    );
    await video.evaluate((el) => {
      el.pause();
      el.textTracks[0].mode = "hidden";
    });
    await page.waitForFunction(
      () => document.querySelector("video").textTracks[0].cues?.length === 15,
    );
    for (const [seconds, phrase] of [
      [34, "$700"],
      [48, "reduce the expense"],
      [86, "Field lineage"],
      [91, "npm run replay"],
    ]) {
      await video.evaluate((el, time) => {
        el.currentTime = time;
      }, seconds);
      await page.waitForFunction(
        ({ seconds, phrase }) => {
          const film = document.querySelector("video");
          return (
            !film.seeking &&
            film.currentTime === seconds &&
            film.textTracks[0].activeCues?.[0]?.text.includes(phrase)
          );
        },
        { seconds, phrase },
      );
    }
    assert.equal(downloads - count, 1, "One full MP4 download per visit");
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await summary.click();
    assert.equal(await page.locator("video").isVisible(), false);
    await summary.click();
    assert.equal(
      downloads - count,
      1,
      "Reopening the recording reuses the loaded film",
    );
    const bookings = page.getByRole("link", {
      name: "Calculate the effect of earlier $25 bookings",
    });
    const experiment = page.getByRole("link", {
      name: "Read the engineering experiment results",
    });
    await bookings.focus();
    await page.keyboard.press("Tab");
    assert.ok(
      await experiment.evaluate((link) => link === document.activeElement),
    );
    assert.equal(
      await experiment.getAttribute("href"),
      `${repository}/blob/${tag}/eval/RELEASE.md`,
    );
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    await page.getByLabel("Preview a replacement price").check();
    await page.getByLabel("Paid places already booked at $25").fill("4");
    assert.equal(await page.locator(".verdict strong").innerText(), "$2 short");
    await context.close();
  }
  failVideo = true;
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    await page.goto(url + "#recording");
    await page
      .getByRole("status")
      .filter({ hasText: "Playback is unavailable here. Use Download MP4" })
      .waitFor();
    const download = page.getByRole("link", { name: "Download MP4" });
    assert.ok(await download.isVisible());
    assert.equal(
      await download.getAttribute("href"),
      `${repository}/releases/download/${tag}/IntentForge-workshop-${tag}.mp4`,
    );
    await page.close();
  }
  console.log(
    "Tour entry, deferred playback, four seeks and matching captions passed at 1440px and 390px. The release download remained available after a 503.",
  );
} finally {
  await browser?.close();
  server.close();
}
