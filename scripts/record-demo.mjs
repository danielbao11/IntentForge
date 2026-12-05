// Record real interactions with an isolated local room. No provider or cloud connection.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const out = resolve(process.argv[2] || "test-results/recording");
await mkdir(out, { recursive: true });
const port = Number(process.env.CAPTURE_PORT || 8871);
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
    recordVideo: { dir: out, size: { width: 1440, height: 900 } },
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
    captions.push({ start: (Date.now() - start) / 1000, text: s });
  const click = (name) =>
    tab.getByRole("button", { name, exact: true }).first().click();
  await tab.goto("http://127.0.0.1:" + port);
  await tab.getByLabel("Attendee name").waitFor();
  caption(
    "This fictional workshop has 40 places. The team agreed that a full workshop should cover its costs.",
  );
  await at(8);
  await click("Discussion for 12 free places");
  await click("Earlier request and clarification");
  caption(
    "Maya asks for more access. The organizer asks how many free places to reserve.",
  );
  await at(13);
  await click("Close dialog");
  await click("Discussion for 12 free places");
  caption("Maya confirms twelve free places, with total capacity held at 40.");
  await at(17);
  await click("Close dialog");
  await click("$750 planned cost");
  caption(
    "Leo revises the expense to $750. These are separate curated requests against the same revision.",
  );
  await at(24);
  await click("Close dialog");
  caption(
    "Each request on its own leaves a $50 surplus. Both proposals are still pending.",
  );
  await at(31);
  await click("Compare 2 changes");
  await tab.locator(".proof-total.negative").waitFor();
  caption(
    "Together they leave 28 paid places at $25. The $700 in modeled revenue falls $50 short.",
  );
  await at(41);
  await tab
    .locator(".alternatives")
    .evaluate((list) => list.scrollIntoView({ block: "center" }));
  caption(
    "The organizer can change the price, reduce the expense, or reserve fewer free places.",
  );
  await at(48);
  await tab.getByRole("button", { name: /Set ticket to \$27/ }).click();
  await tab
    .getByLabel("Reason for the decision")
    .evaluate((field) => field.scrollIntoView({ block: "center" }));
  caption(
    "At $27, both requests fit with $6 to spare. Earlier registrations keep their original quotes.",
  );
  await at(53);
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
  await at(68);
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
  await at(85);
  await click("Ticket decision");
  caption(
    "Field lineage preserves the original decision, both source requests, and the organizer’s rationale.",
  );
  await at(93);
  await ctx.close();
  await video.saveAs(resolve(out, "workshop.webm"));
  await writeFile(
    resolve(out, "captions.json"),
    JSON.stringify(captions, null, 2),
  );
  console.log(
    "Recorded the workshop, including approval and persisted registration.",
  );
} finally {
  if (browser) await browser.close();
  service.kill();
}
