// From the repository root, build the client, then run:
// node scripts/record-demo.mjs docs/design/review/video
// Requires Playwright Chromium and ffmpeg with H.264 encoding. The entire room is local.
import { createRequire } from "node:module";
const { chromium } = createRequire(process.cwd() + "/package.json")("playwright");
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
const out = resolve(process.argv[2] || "test-results/recording");
await mkdir(out, { recursive: true });
const scratch = await mkdtemp(resolve(tmpdir(), "intentforge-film-"));
const downloads=join(scratch,"downloads");
await mkdir(downloads);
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
const timing={startUtc:new Date().toISOString(),encodingThreads:2};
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
  browser = await chromium.launch({downloadsPath:downloads,args:["--disable-background-networking","--disable-sync","--disable-component-update"]});
  const ctx = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: scratch, size: { width: 1440, height: 900 } },
    reducedMotion: "reduce",
  });
  const external=[], commands={}, pageErrors=[];
  await ctx.route("**/*",r=>{
    const u=new URL(r.request().url());
    if(u.origin!=="http://127.0.0.1:"+port){external.push(u.protocol);return r.abort();}
    if(u.pathname.endsWith("/interpret"))throw Error("No inference request is permitted in this capture.");
    return r.continue();
  });
  const tab = await ctx.newPage(),
    video = tab.video(),
    start = Date.now();
  timing.captureStartUtc=new Date(start).toISOString();
  tab.on("pageerror",err=>pageErrors.push(err.name));
  tab.on("response",r=>{const req=r.request();if(req.method()==="POST"){
    const route=new URL(r.url()).pathname.split("/").at(-1);
    (commands[route]??=[]).push(r.status());
  }});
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
  await tab.goto("http://127.0.0.1:" + port);
  await tab.getByLabel("Attendee name").waitFor();
  caption(
    "This fictional workshop has 40 places. The team agreed that ticket revenue at capacity must cover its costs.",
  );
  await at(5);
  await click("Read source");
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
  await tab.getByRole("heading", { name: /\$50\s*gap/ }).waitFor();
  caption(
    "Together they leave 28 paid places at $25. The $700 in modeled revenue falls $50 short.",
  );
  await at(37);
  await click("Inspect evidence");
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
  await click("Accept revision");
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
  await tab.getByText("Lineage for Paid ticket", { exact: true }).waitFor();
  const accepted = await tab.evaluate(async()=>{
    const session=JSON.parse(sessionStorage.getItem("intentforge.active-room.v1"));
    const response=await fetch("/api/rooms/"+session.roomId+"/state",{headers:{Authorization:"Bearer "+session.token}});
    if(!response.ok)throw Error("Could not verify recorded room.");
    const {head,spec,rules,registrations}=await response.json();
    return {head,capacity:spec.capacity,freePlaces:spec.freePlaces,priceCents:spec.priceCents,expenseCents:spec.expenseCents,priceDecisionCents:rules.price.valueCents,
      registrations:registrations.map(r=>({ticketTier:r.ticketTier,quotedPriceCents:r.quotedPriceCents,creationRevision:r.creationRevision}))};
  });
  assert.equal(accepted.head,2);assert.equal(accepted.capacity,40);assert.equal(accepted.freePlaces,12);
  assert.equal(accepted.priceCents,2700);assert.equal(accepted.expenseCents,75000);assert.equal(accepted.priceDecisionCents,2700);
  assert.equal(accepted.registrations.length,1);assert.equal(accepted.registrations[0].quotedPriceCents,2700);
  await at(87);
  await tab.goto("http://127.0.0.1:"+port+"/guided.html");
  const verdict=tab.locator(".verdict strong");assert.equal(await verdict.innerText(),"−$50");
  await tab.getByLabel("Preview a replacement price").check();
  assert.equal(await verdict.innerText(),"+$6");
  await tab.getByLabel("Paid places already quoted at $25").fill("4");
  assert.equal(await verdict.innerText(),"−$2");
  const witnessButton=tab.getByRole("button",{name:"Export replayable witness",exact:true});
  await witnessButton.focus();
  const dl=tab.waitForEvent("download");
  await witnessButton.click();
  const file=await dl;
  const witness=JSON.parse(await readFile(await file.path(),"utf8"));assert.equal(witness.expected.witness.balanceCents,-200);
  await verdict.scrollIntoViewIfNeeded();
  caption("In the proof sheet, four older $25 quotes turn the $6 surplus into a $2 shortfall. Export the witness to replay it.");
  assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);
  assert.ok(commands.approve?.includes(200));assert.ok(commands.apply?.includes(200));assert.ok(commands.register?.includes(200));
  await writeFile(join(out,"room-proof.json"),JSON.stringify({source:"Local SQLite room and standalone proof sheet; fictional workshop",accepted,modelRequests:0,externalRequests:external.length,pageErrors:pageErrors.length,roomPostStatus:commands,exportedWitness:{format:witness.format,filename:file.suggestedFilename(),balanceCents:witness.expected.witness.balanceCents}},null,2)+"\n");
  await at(duration);
  await ctx.close();
  timing.captureEndUtc=new Date().toISOString();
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
  timing.encodingStartUtc=new Date().toISOString();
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
      "-threads",
      "2",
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
  timing.encodingEndUtc=new Date().toISOString();
  await writeFile(join(out,"capture-timing.json"),JSON.stringify(timing,null,2)+"\n");
  console.log(
    "Recorded and captioned the workshop, including approval and persisted registration.",
  );
} finally {
  if (browser) await browser.close();
  service.kill();
  await rm(scratch, { recursive: true, force: true });
}
