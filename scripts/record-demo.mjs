// From the repository root, build the client, then run:
// node scripts/record-demo.mjs docs/design/review/video
// Requires Playwright Chromium and ffmpeg with H.264 encoding. The entire room is local.
import { chromium } from "playwright";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
const out = resolve(process.argv[2] || "test-results/recording");
await mkdir(out, { recursive: true });
const scratch = await mkdtemp(join(tmpdir(), "intentforge-film-"));
const probe = createServer().listen(
  Number(process.env.CAPTURE_PORT || 0),
  "127.0.0.1",
);
await once(probe, "listening");
const port = probe.address().port;
await new Promise((done) => probe.close(done));
const duration = 93;
const clock = (seconds) =>
  new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23);
const service = spawn(process.execPath, ["server/local.ts"], {
  env: {
    ...process.env,
    PORT: String(port),
    HOST: "127.0.0.1",
    INTENTFORGE_DB: ":memory:",
  },
  stdio: "ignore",
});
let browser;
try {
  let ready = false;
  for (let i = 0; i < 50 && !ready; i++) {
    try {
      ready = (await fetch("http://127.0.0.1:" + port)).ok;
    } catch {}
    if (!ready) await delay(100);
  }
  assert.ok(ready, "Start from a built application");
  browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: scratch, size: { width: 1440, height: 900 } },
    reducedMotion: "reduce",
  });
  const tab = await ctx.newPage(),
    video = tab.video(),
    start = Date.now();
  tab.setDefaultTimeout(6000);
  const at = async (seconds) =>
    delay(Math.max(0, start + seconds * 1000 - Date.now()));
  const captions = [];
  const caption = (s) =>
    captions.push({
      start: captions.length ? (Date.now() - start) / 1000 : 0,
      text: s,
    });
  const click = (name) =>
    tab.getByRole("button", { name, exact: true }).first().click();
  await tab.goto("http://127.0.0.1:" + port + "/workspace");
  await tab.getByLabel("Attendee name").waitFor();
  caption(
    "This fictional workshop has 40 places. The team agreed that a full workshop should cover its costs.",
  );
  await at(5);
  await click("Read agreement");
  caption(
    "The accepted budget rule comes from a versioned source in the workshop brief.",
  );
  await at(11);
  await click("Close dialog");
  await click("Discussion for 12 free places");
  await click("Earlier request and clarification");
  caption(
    "Maya asks for more access. The organizer asks how many free places to reserve.",
  );
  await at(16);
  await click("Close dialog");
  await click("Discussion for 12 free places");
  caption("Maya confirms twelve free places, with total capacity held at 40.");
  await at(21);
  await click("Close dialog");
  await click("$750 planned cost");
  caption(
    "Leo revises the expense to $750. These are separate curated requests against the same revision.",
  );
  await at(26);
  await click("Close dialog");
  caption(
    "Each request on its own leaves a $50 surplus. Both proposals are still pending.",
  );
  await at(32);
  await click("Compare 2 changes");
  await tab.getByRole("heading", { name: /\$50\s*short/ }).waitFor();
  caption(
    "Together they leave 28 paid places at $25. The $700 in modeled revenue falls $50 short.",
  );
  await at(37);
  await click("How this was checked");
  await tab.getByRole("dialog").waitFor();
  caption(
    "The witness identifies the exact candidate and the evidence used for this check.",
  );
  await at(43);
  await click("Close dialog");
  await tab
    .getByRole("button", { name: /Set ticket to \$27/ })
    .scrollIntoViewIfNeeded();
  caption(
    "The organizer can change the price, reduce the expense, or reserve fewer free places.",
  );
  await at(50);
  await tab.getByRole("button", { name: /Set ticket to \$27/ }).click();
  await tab
    .getByLabel("Reason for the decision")
    .evaluate((field) => field.scrollIntoView({ block: "center" }));
  caption(
    "At $27, both requests fit with $6 to spare. Earlier registrations keep their original quotes.",
  );
  await at(54);
  await tab
    .getByLabel("Reason for the decision")
    .pressSequentially(
      "Keep twelve free places and cover the revised venue cost.",
      { delay: 43 },
    );
  await at(59);
  await click("Review updated terms");
  caption(
    "The organizer records a reason for replacing the $25 price decision and checks the exact terms.",
  );
  await at(64);
  await click("Approve these terms");
  await at(69);
  await click("Apply these changes");
  await tab.getByText("Revision 2 accepted.", { exact: false }).waitFor();
  await tab.evaluate(() => window.scrollTo(0, 0));
  caption(
    "The application and the price decision advance together to revision 2.",
  );
  await at(73);
  await tab
    .getByLabel("Attendee name")
    .pressSequentially("Avery Reed", { delay: 85 });
  await at(77);
  await click("Reserve place");
  await at(80);
  await click("View record");
  caption("The new registration is stored at $27 with its creation revision.");
  await tab.getByText("Avery Reed", { exact: true }).waitFor();
  await at(84);
  await click("Ticket decision");
  caption(
    "Field lineage preserves the original decision, both source requests, and the organizer’s rationale.",
  );
  await tab
    .getByText("Change history for Paid ticket", { exact: true })
    .waitFor();
  await at(88);
  await tab.goto("http://127.0.0.1:" + port + "/demo.html#recording");
  const evidence = tab.getByRole("link", {
    name: "Read the engineering experiment",
  });
  await evidence.focus();
  await evidence.scrollIntoViewIfNeeded();
  caption(
    "Open the engineering experiment below the film. Run npm run replay to check the witness yourself.",
  );
  await at(duration);
  await ctx.close();
  const rawVideo = await video.path();
  const vtt = ["WEBVTT", ""];
  const frames = [];
  const captionsPage = await browser.newPage({
    viewport: { width: 1440, height: 94 },
    deviceScaleFactor: 1,
  });
  await captionsPage.setContent(`<style>
    * { box-sizing:border-box }
    body { margin:0; height:94px; background:#18242e; color:#fff; padding:0 54px; display:flex; align-items:center; font:500 26px/1.25 Arial,sans-serif; }
    p { margin:0; max-width:100%; text-wrap:pretty; }
  </style><p></p>`);
  for (const [i, cue] of captions.entries()) {
    const end = captions[i + 1]?.start ?? duration;
    vtt.push(clock(cue.start) + " --> " + clock(end), cue.text, "");
    await captionsPage.locator("p").evaluate((p, text) => {
      p.textContent = text;
    }, cue.text);
    assert.ok(
      await captionsPage.locator("p").evaluate((p) => p.clientHeight <= 90),
      "Caption fits the track",
    );
    const name = "caption-" + i + ".png";
    await captionsPage.screenshot({ path: join(scratch, name) });
    frames.push("file " + name, "duration " + (end - cue.start).toFixed(3));
    if (i === captions.length - 1) frames.push("file " + name);
  }
  await captionsPage.close();
  const captionPath = join(out, "workshop.vtt");
  await writeFile(captionPath, vtt.join("\n"));
  await writeFile(join(scratch, "frames.txt"), frames.join("\n"));
  execFileSync(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      rawVideo,
      "-f",
      "concat",
      "-safe",
      "1",
      "-i",
      join(scratch, "frames.txt"),
      "-filter_complex",
      "[0:v]fps=25,tpad=stop_mode=clone:stop_duration=1[app];[1:v]fps=25[captions];[app][captions]vstack=inputs=2[v]",
      "-map",
      "[v]",
      "-an",
      "-t",
      String(duration),
      "-c:v",
      "libx264",
      "-crf",
      "21",
      "-pix_fmt",
      "yuv420p",
      "-preset",
      "fast",
      "-movflags",
      "+faststart",
      join(out, "IntentForge-workshop.mp4"),
    ],
    { stdio: "inherit" },
  );
  console.log(
    "Recorded and captioned the workshop, including approval and persisted registration.",
  );
} finally {
  if (browser) await browser.close();
  service.kill();
  await rm(scratch, { recursive: true, force: true });
}
