import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { basename, extname, join } from "node:path";
import { chromium } from "playwright";

const repo = "https://github.com/danielbao11/IntentForge";
const fallback =
  "https://raw.githubusercontent.com/danielbao11/IntentForge/main/docs/demo/intentforge-review.mp4";
const policy = (await readFile("dist/_headers", "utf8")).match(
  /Content-Security-Policy: (.+)/,
)[1];
const standalone = await readFile("docs/demo/intentforge-review.mp4");
const captions = await readFile("docs/demo/intentforge-review.en.vtt", "utf8");
const digest = (data) => createHash("sha256").update(data).digest("hex");
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
  ".vtt": "text/vtt",
};
let failVideo = false;
let serveRanges = false;
let archiveDownloads = 0;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const file = path.startsWith("/assets/")
    ? join("dist/assets", basename(path))
    : join("dist", basename(path));
  try {
    const bytes = await readFile(file);
    if (extname(file) === ".mp4") {
      if (basename(file).startsWith("IntentForge-workshop")) archiveDownloads++;
      if (failVideo) {
        res.writeHead(503);
        return res.end();
      }
    }
    const range =
      serveRanges &&
      extname(file) === ".mp4" &&
      /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
    if (range) {
      const start = Number(range[1]);
      const end = Math.min(
        range[2] ? Number(range[2]) : bytes.length - 1,
        bytes.length - 1,
      );
      if (start > end) {
        res.writeHead(416, { "Content-Range": "bytes */" + bytes.length });
        return res.end();
      }
      res.writeHead(206, {
        "Content-Type": "video/mp4",
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${end}/${bytes.length}`,
        "Content-Length": end - start + 1,
      });
      return res.end(bytes.subarray(start, end + 1));
    }
    // Some static hosts return the whole MP4 even when the browser asks for a range.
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
    serveRanges = width === 390;
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      hasTouch: width === 390,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const priorArchives = archiveDownloads;
    await page.goto(url);
    const tour = page.getByRole("link", { name: "Try the interactive demo" });
    assert.equal(await tour.getAttribute("href"), "/tour");
    const film = page.locator("#product-film");
    const bounds = await film.boundingBox();
    assert.ok(
      bounds && bounds.y < 430 && bounds.width > Math.min(width * 0.6, 700),
      "The film is prominent in the initial viewport",
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    assert.equal(await page.locator("#recording").getAttribute("open"), null);
    assert.equal(
      archiveDownloads,
      priorArchives,
      "The archival MP4 remains on demand",
    );
    await page.waitForFunction(() => {
      const el = document.querySelector("#product-film");
      return (
        el.duration >= 60 &&
        el.duration <= 75 &&
        el.textTracks[0].cues?.length >= 8
      );
    });
    const mediaSource = await film.evaluate((el) => el.currentSrc);
    assert.equal(
      new URL(mediaSource).protocol,
      serveRanges ? "http:" : "blob:",
    );
    assert.equal(await film.evaluate((el) => el.textTracks[0].mode), "showing");
    assert.equal(await film.evaluate((el) => el.textTracks[0].language), "en");
    const trackUrl = await page.locator("#narration").evaluate((el) => el.src);
    const cueResponse = await context.request.get(trackUrl);
    assert.equal(cueResponse.ok(), true);
    assert.equal(await cueResponse.text(), captions);

    // Measure decoded speech during playback, separately from track metadata.
    await film.evaluate((el) => {
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      context.createMediaElementSource(el).connect(analyser);
      analyser.connect(context.destination);
      el.addEventListener("play", () => void context.resume(), { once: true });
      const samples = new Float32Array(analyser.fftSize);
      window.detectFilmAudio = () => {
        analyser.getFloatTimeDomainData(samples);
        return samples.some((sample) => Math.abs(sample) > 0.005);
      };
    });
    const play = page.getByRole("button", { name: "Play film" });
    assert.ok(
      await play.isVisible(),
      "The stopped film has an explicit play action",
    );
    if (width === 390) await play.tap();
    else {
      await play.focus();
      await page.keyboard.press("Enter");
    }
    assert.equal(await film.evaluate((el) => el.controls), true);
    assert.equal(await play.isVisible(), false);
    await page.waitForFunction(
      () =>
        document.querySelector("#product-film").currentTime > 0 &&
        window.detectFilmAudio(),
    );
    await film.evaluate((el) => el.pause());
    const cues = await film.evaluate((el) =>
      Array.from(el.textTracks[0].cues, (c) => ({
        start: c.startTime,
        end: c.endTime,
        text: c.text,
      })),
    );
    const duration = await film.evaluate((el) => el.duration);
    assert.ok(
      cues[0].start < 3 &&
        cues.at(-1).end <= duration + 0.15 &&
        cues.at(-1).end > duration - 12,
      "Narration captions span the film",
    );
    for (const index of [
      0,
      Math.floor(cues.length / 3),
      Math.floor((2 * cues.length) / 3),
      cues.length - 1,
    ]) {
      const cue = cues[index];
      const seconds = (cue.start + cue.end) / 2;
      await film.evaluate((el, t) => {
        el.currentTime = t;
      }, seconds);
      await page.waitForFunction(
        ({ seconds, text }) => {
          const el = document.querySelector("#product-film");
          return (
            !el.seeking &&
            Math.abs(el.currentTime - seconds) < 0.12 &&
            document.querySelector("#inline-caption").textContent === text &&
            Array.from(el.textTracks[0].activeCues || []).some(
              (c) => c.text === text,
            )
          );
        },
        { seconds, text: cue.text },
      );
    }
    const pictureBounds = await film.boundingBox();
    const captionBounds = await page.locator("#inline-caption").boundingBox();
    assert.ok(
      captionBounds.y >= pictureBounds.y + pictureBounds.height - 1,
      "Inline captions stay out of the recorded application and its controls",
    );
    const previous = cues.find((cue) => cue.text.includes("new booking"));
    const jo = cues.find((cue) => cue.text.includes("earlier booking"));
    assert.ok(
      previous.end < jo.start,
      "A gap separates adjacent native captions",
    );
    // Cross the handoff at 1× without seeking over it, as a first-time viewer does.
    await film.evaluate((el, t) => {
      el.currentTime = t;
    }, previous.end - 0.55);
    const rail = page.locator("#inline-caption");
    await page.waitForFunction(
      (text) => document.querySelector("#inline-caption").textContent === text,
      previous.text,
    );
    await film.evaluate((el) => el.play());
    await page.waitForFunction(
      (t) => document.querySelector("#product-film").currentTime >= t,
      jo.start + 0.5,
    );
    await film.evaluate((el) => el.pause());
    assert.equal(await rail.textContent(), jo.text);
    assert.deepEqual(
      await film.evaluate((el) =>
        Array.from(el.textTracks[0].activeCues, (cue) => cue.text),
      ),
      [jo.text],
    );
    // Reproduce an engine returning both expired and current entries at 52.1s.
    await film.evaluate((el) => {
      const track = el.textTracks[0];
      Object.defineProperty(track, "activeCues", {
        configurable: true,
        value: Array.from(track.cues).filter((cue) =>
          cue.text.includes("booking"),
        ),
      });
      track.dispatchEvent(new Event("cuechange"));
    });
    assert.equal(
      await rail.textContent(),
      jo.text,
      "Expired browser cues never repeat",
    );
    await film.evaluate((el) => {
      delete el.textTracks[0].activeCues;
      el.textTracks[0].mode = "disabled";
    });
    await page.waitForFunction(
      () => !document.querySelector("#inline-caption").textContent,
    );
    await film.evaluate((el) => {
      el.textTracks[0].mode = "showing";
    });
    await page.waitForFunction(
      (text) => document.querySelector("#inline-caption").textContent === text,
      jo.text,
    );
    await film.evaluate((el) => {
      el.textTracks[0].mode = "disabled";
    });
    await page.waitForFunction(
      () => !document.querySelector("#inline-caption").textContent,
    );
    await page.locator("#transcript > summary").click();
    const expectedTranscript = cues
      .map((c) => c.text.replace(/<[^>]+>/g, ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    await page.waitForFunction(
      () =>
        document.querySelector("#transcript-text").textContent.trim().length >
        0,
    );
    assert.equal(
      (await page.locator("#transcript-text").innerText())
        .replace(/\s+/g, " ")
        .trim(),
      expectedTranscript,
    );
    assert.notEqual(
      await film.evaluate((el) => el.textTracks[0].mode),
      "showing",
      "Reading the transcript respects the viewer's closed-caption preference",
    );
    const signedDownload = await page
      .locator("#film-download")
      .getAttribute("href");
    const separateCopy = await context.request.get(
      new URL(signedDownload, url).href,
    );
    assert.ok(separateCopy.ok());
    assert.equal(
      digest(await separateCopy.body()),
      digest(standalone),
      "The download is the standalone captioned film",
    );
    assert.equal(
      await page
        .getByRole("link", { name: "How it works" })
        .getAttribute("href"),
      repo + "#how-it-works",
    );
    assert.equal(
      await page
        .getByRole("link", { name: "Read the evaluation" })
        .getAttribute("href"),
      "/evaluation.pdf",
    );
    await page.goto(url + "#recording");
    const archive = page.locator("#archive-film");
    await page.waitForFunction(
      () => document.querySelector("#archive-film").duration === 93,
    );
    assert.ok(
      await archive.isVisible(),
      "The historical link opens the archived player",
    );
    await archive.evaluate((el) => {
      el.textTracks[0].mode = "hidden";
    });
    await page.waitForFunction(
      () =>
        document.querySelector("#archive-film").textTracks[0].cues?.length ===
        15,
    );
    for (const [t, phrase] of [
      [34, "$700"],
      [48, "reduce the expense"],
      [86, "Field lineage"],
      [91, "npm run replay"],
    ]) {
      await archive.evaluate((el, t) => {
        el.currentTime = t;
      }, t);
      await page.waitForFunction(
        ({ t, phrase }) => {
          const el = document.querySelector("#archive-film");
          return (
            !el.seeking &&
            el.currentTime === t &&
            el.textTracks[0].activeCues?.[0]?.text.includes(phrase)
          );
        },
        { t, phrase },
      );
    }
    const summary = page.locator("#recording > summary");
    await summary.click();
    await summary.click();
    assert.equal(
      archiveDownloads - priorArchives,
      1,
      "Archive reopening reuses the same download",
    );
    await page
      .getByRole("link", {
        name: "Calculate the effect of earlier $25 bookings",
      })
      .click();
    await page.getByLabel("Preview a replacement price").check();
    await page.getByLabel("Paid places already booked at $25").fill("4");
    assert.equal(await page.locator(".verdict strong").innerText(), "$2 short");
    await context.close();
  }
  failVideo = true;
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(url + "#earlier-workspace");
  await page
    .locator("#film-status")
    .getByText(/GitHub copy/)
    .waitFor();
  assert.equal(
    await page.locator("#film-download").getAttribute("href"),
    fallback,
  );
  await page
    .locator("#archive-status")
    .getByText(/release copy/)
    .waitFor();
  assert.equal(
    await page
      .getByRole("link", { name: "Download earlier MP4" })
      .getAttribute("href"),
    repo + "/releases/download/v1.1.4/IntentForge-workshop-v1.1.4.mp4",
  );
  console.log(
    "Primary speech, caption toggle and full transcript, four synchronized seeks, standalone download, archived playback and source links passed at 1440px and 390px. Both download fallbacks remained available after a 503.",
  );
} finally {
  await browser?.close();
  server.close();
}
