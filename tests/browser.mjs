import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { tourRecovery } from "./browser-tour-recovery.mjs";
import { offlineOverview, overview } from "./browser-overview.mjs";
import { decisionStory } from "./browser-decision-story.mjs";
import { concurrencyShowcase } from "./browser-collaboration-showcase.mjs";
import { formEvolution } from "./browser-form-evolution.mjs";
import { firstUse } from "./browser-first-use.mjs";
import { chromium } from "playwright";
import {
  acknowledgedRegistration,
  eraseExpiredRegistration,
  recoveryAcrossRevision,
  idleHostedRecovery,
  revokedSocket,
} from "./browser-delivery.mjs";
import {
  reviewedExport,
  selectionChange,
  staleFieldDiff,
} from "./browser-review-integrity.mjs";
import { draftRaces } from "./browser-room-drafts.mjs";
import { humanPriceUI } from "./browser-price-confirmation.mjs";
import { reviewerEntry } from "./browser-reviewer-entry.mjs";
import { interpretationUI } from "./browser-interpretation.mjs";
import { reviewFromPhone, reviewFromRequest } from "./browser-design.mjs";

const listener = createServer();
listener.listen(0, "127.0.0.1");
await once(listener, "listening");
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const base = "http://127.0.0.1:" + port;
const service = spawn(process.execPath, ["server/local.ts"], {
  env: {
    ...process.env,
    PORT: String(port),
    HOST: "127.0.0.1",
    INTENTFORGE_DB: ":memory:",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
let passed = 0;
const errors = [];
const ok = (message) => {
  console.log("PASS", message);
  passed++;
};
try {
  let ready = false;
  for (let n = 0; n < 80 && !ready; n++) {
    if (service.exitCode !== null)
      throw Error("Room service exited before readiness");
    try {
      ready = (await fetch(base)).ok;
    } catch {}
    if (!ready) await delay(100);
  }
  assert.ok(ready, "Build the production client before running browser checks");
  browser = await chromium.launch();
  console.log("Browser", browser.version());
  const page = async () => {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    const tab = await ctx.newPage();
    tab.on("pageerror", (e) => errors.push(e.message));
    return tab;
  };
  async function room(tab) {
    await tab.goto(base + "/workspace");
    await tab.getByLabel("Attendee name").waitFor();
  }
  const button = (tab, name) => tab.getByRole("button", { name, exact: true });
  async function click(tab, name) {
    await button(tab, name).first().click();
  }
  async function command(tab, route, data) {
    return tab.evaluate(
      async ({ route, data }) => {
        const session = JSON.parse(
          sessionStorage.getItem("intentforge.active-room.v1"),
        );
        const res = await fetch("/api/rooms/" + session.roomId + "/" + route, {
          method: "POST",
          headers: {
            Authorization: "Bearer " + session.token,
            "Content-Type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
          },
          body: JSON.stringify(data),
        });
        return { status: res.status, result: await res.json() };
      },
      { route, data },
    );
  }
  async function joined(owner, role, name) {
    const invite = await command(owner, "invite", { role, name });
    assert.equal(invite.status, 200);
    const tab = await page();
    await tab.goto(base + "/#join=" + encodeURIComponent(invite.result.code));
    await tab.getByLabel("Attendee name").waitFor();
    assert.equal(new URL(tab.url()).hash, "");
    return tab;
  }
  async function compare(tab) {
    await click(tab, "Compare 2 changes");
    await tab.getByRole("button", { name: /Set ticket to \$27/ }).waitFor();
    assert.match(
      await tab.locator(".proof-total:visible").innerText(),
      /\$50\s*short/,
    );
  }
  async function approvePrice(tab) {
    await tab.getByRole("button", { name: /Set ticket to \$27/ }).click();
    await tab
      .getByLabel("Reason for the decision")
      .fill("Keep twelve free seats and cover the revised venue cost.");
    await click(tab, "Review updated terms");
    await click(tab, "Approve these terms");
    await button(tab, "Apply these changes").waitFor();
    assert.match(
      await tab.locator(".proof-total:visible").innerText(),
      /\$6\s*to spare/,
    );
  }
  async function register(tab, name, experience) {
    await tab.getByLabel("Attendee name").fill(name);
    if (experience)
      await tab.getByLabel(/Experience level/).selectOption(experience);
    await click(tab, "Reserve place");
    await tab.getByText(new RegExp("Registered · " + name)).waitFor();
  }
  await overview({ page, base, ok });
  await decisionStory({ page, base, ok });
  await concurrencyShowcase({ page, base, ok });
  await formEvolution({ page, base, ok });
  await offlineOverview({ page, base, ok });
  await reviewerEntry({ page, base, joined, ok });
  await firstUse({ page, base, ok });
  await tourRecovery(await page(), base, ok);
  await reviewFromRequest({ page, room, ok });
  await reviewFromPhone({ page, room, ok });
  await reviewedExport({
    page,
    room,
    joined,
    compare,
    approvePrice,
    command,
    click,
    ok,
  });
  await selectionChange({ page, room, compare, approvePrice, click, ok });
  await staleFieldDiff({ page, room, joined, compare, command, ok });
  const owner = await page();
  await room(owner);
  const editor = await joined(owner, "editor", "Fictional editor");
  const viewer = await joined(owner, "viewer", "Fictional observer");
  assert.ok(await button(viewer, "Viewer access").isDisabled());
  assert.equal(
    (await command(viewer, "propose", { preset: "experience" })).status,
    403,
  );
  ok(
    "Independent browser contexts exchange scoped invitations and enforce viewer permissions",
  );
  const draftingOwner = await page();
  await room(draftingOwner);
  const draftingEditor = await joined(
    draftingOwner,
    "editor",
    "Source reviewer",
  );
  await draftRaces(draftingOwner, draftingEditor, command, ok);
  await compare(owner);
  await owner.getByRole("button", { name: /Set cost to \$700/ }).click();
  await owner.getByLabel("Reason for the decision").waitFor();
  const allocation = owner.locator(".allocation-values");
  assert.match(
    await allocation
      .locator("div")
      .filter({ hasText: "Planned cost" })
      .innerText(),
    /Resolution option/,
  );
  assert.match(
    await allocation
      .locator("div")
      .filter({ hasText: "Free places" })
      .innerText(),
    /Requested by Maya/,
  );
  assert.doesNotMatch(await allocation.innerText(), /Requested by Leo/);
  assert.match(
    await owner.locator(".proof-total:visible").innerText(),
    /Break even/,
  );
  for (const author of ["Maya", "Leo"]) {
    assert.match(
      await owner
        .getByRole("button", { name: new RegExp(author + " alone") })
        .innerText(),
      /\$50 to spare/,
    );
  }
  ok(
    "The $700 expense alternative breaks even and preserves both separate original $50 surpluses",
  );
  await compare(owner);
  await approvePrice(owner);
  for (let i = 1; i <= 4; i++) await register(editor, "Sample " + i);
  await owner
    .getByText("The workshop changed during review", { exact: true })
    .waitFor({ timeout: 12000 });
  assert.equal(await button(owner, "Apply these changes").count(), 0);
  await click(owner, "Check again");
  await owner.waitForFunction(() =>
    document.querySelector(".proof-total")?.textContent.includes("$2 short"),
  );
  ok(
    "Four earlier quotes invalidate an approved $27 candidate and recheck gives a $2 gap",
  );
  const fresh = await page();
  await room(fresh);
  await compare(fresh);
  await approvePrice(fresh);
  await click(fresh, "Apply these changes");
  await fresh.getByText("Revision 2 accepted.", { exact: false }).waitFor();
  const dialog = fresh.getByRole("dialog");
  await click(fresh, "Cover costs at capacity");
  const originalBrief = await dialog.locator("blockquote").innerText();
  assert.match(originalBrief, /Set paid tickets at \$25/);
  await click(fresh, "Revise source");
  const updatedBrief =
    "Discuss sponsorship at the next workshop planning meeting.";
  await dialog.getByLabel("Revised source text").fill(updatedBrief);
  await click(fresh, "Save source version");
  await button(fresh, "View current source (v2)").waitFor();
  assert.equal(await dialog.locator("blockquote").innerText(), originalBrief);
  await click(fresh, "View current source (v2)");
  assert.equal(await dialog.locator("blockquote").innerText(), updatedBrief);
  await fresh.keyboard.press("Escape");
  await register(fresh, "Avery Reed");
  await click(fresh, "Propose change");
  await dialog.getByLabel("What should change?").selectOption("experience");
  await dialog
    .getByRole("button", { name: "Propose change", exact: true })
    .click();
  await click(fresh, "Preview this request");
  await fresh.getByLabel(/Experience level/).waitFor();
  await click(fresh, "Experience level Added to form");
  await dialog.getByText("Change history for Experience level").waitFor();
  await dialog
    .getByText("This question has not been added to the app yet.")
    .waitFor();
  await dialog
    .getByRole("button", { name: /Organizer · .*experience/i })
    .click();
  await dialog.getByRole("button", { name: /Workshop brief/ }).click();
  await dialog.getByText("Workshop brief", { exact: true }).first().waitFor();
  await fresh.keyboard.press("Escape");
  await click(fresh, "Apply these changes");
  await fresh.getByText("Revision 3 accepted.", { exact: false }).waitFor();
  await click(fresh, "History for Experience level");
  await dialog.getByRole("heading", { name: "Added to form" }).waitFor();
  await dialog.getByText("Beginner · Some experience · Advanced").waitFor();
  await fresh.keyboard.press("Escape");
  await register(fresh, "River Ellis", "Advanced");
  await fresh.reload();
  await fresh.getByRole("button", { name: /^Records 2/ }).click();
  const records = fresh.locator(".record-list li");
  assert.match(
    await records.filter({ hasText: "Avery Reed" }).innerText(),
    /Not provided/,
  );
  assert.match(
    await records.filter({ hasText: "River Ellis" }).innerText(),
    /Advanced/,
  );
  assert.match(
    await records.filter({ hasText: "River Ellis" }).innerText(),
    /\$27/,
  );
  ok(
    "Decision supersession, field addition and registration preserve historical and new records after reload",
  );
  for (const name of ["Cover costs at capacity", "Read agreement"]) {
    await click(fresh, name);
    assert.equal(await dialog.locator("blockquote").innerText(), originalBrief);
    assert.ok(await button(fresh, "View current source (v2)").isVisible());
    await fresh.keyboard.press("Escape");
  }
  await click(fresh, "Paid ticket $27");
  const replacedTicket = await dialog.locator("blockquote").innerText();
  assert.match(
    replacedTicket,
    /Replace the \$25.00 ticket with a \$27.00 ticket/,
  );
  await fresh.keyboard.press("Escape");
  for (const [head, expected] of [
    [1, originalBrief],
    [2, replacedTicket],
  ]) {
    await click(fresh, "Ticket decision");
    await dialog
      .getByRole("article")
      .filter({ hasText: "Revision " + head })
      .getByRole("button", { name: "Read ticket decision source" })
      .click();
    assert.equal(await dialog.locator("blockquote").innerText(), expected);
    await fresh.keyboard.press("Escape");
  }
  ok(
    "Accepted rules and superseded ticket decisions retain their original sources across a brief edit and a new revision",
  );
  // Restore an accepted form that predates the optional dropdown.
  const restore = await command(fresh, "restore", {
    head: 2,
    rationale: "Return to the original registration form.",
  });
  const selection = { proposalIds: [restore.result.proposalId] };
  const review = await command(fresh, "preview", selection);
  const hashes = {
    candidateHash: review.result.candidateHash,
    evidenceHash: review.result.evidenceHash,
  };
  const approval = await command(fresh, "approve", { ...selection, ...hashes });
  const applied = await command(fresh, "apply", {
    approvalId: approval.result.approvalId,
    ...hashes,
  });
  assert.equal(applied.result.head, 4);
  await fresh.reload();
  await fresh.getByRole("button", { name: /^Records 2/ }).click();
  assert.match(
    await fresh
      .locator(".record-list li")
      .filter({ hasText: "River Ellis" })
      .innerText(),
    /Advanced/,
  );
  await fresh
    .locator(".record-list li")
    .filter({ hasText: "River Ellis" })
    .getByRole("button", { name: "Experience level history" })
    .click();
  const removal = dialog.locator(".revision").filter({ hasText: "Revision 4" });
  await removal.getByRole("heading", { name: "Removed from form" }).waitFor();
  await dialog
    .locator(".revision")
    .filter({ hasText: "Revision 3" })
    .getByRole("heading", { name: "Added to form" })
    .waitFor();
  assert.equal(await dialog.locator(".revision").count(), 2);
  if (process.env.INTENTFORGE_FIELD_LINEAGE_SCREEN)
    await fresh.screenshot({
      path: process.env.INTENTFORGE_FIELD_LINEAGE_SCREEN,
    });
  await fresh.keyboard.press("Escape");
  ok(
    "Historical answers remain visible when the accepted form drops a field through restoration",
  );

  const recovery = await page();
  await room(recovery);
  await recovery.route(
    "**/register",
    async (route) => {
      const committed = await route.fetch();
      assert.equal(committed.status(), 200);
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "internal_error",
            message: "Test response interrupted after commit.",
          },
        }),
      });
    },
    { times: 1 },
  );
  await recovery.getByLabel("Attendee name").fill("Sample retry");
  await click(recovery, "Reserve place");
  await recovery.getByText("Test response interrupted after commit.").waitFor();
  await recovery.reload();
  await recovery
    .getByRole("button", { name: "Retry original registration" })
    .waitFor();
  assert.equal(
    await recovery.getByLabel("Attendee name").inputValue(),
    "Sample retry",
  );
  await click(recovery, "Retry original registration");
  await recovery.getByText(/Registered · Sample retry · \$25/).waitFor();
  await recovery.getByRole("button", { name: /^Records / }).click();
  assert.equal(await recovery.locator(".record-list li").count(), 1);
  ok(
    "Retrying the same registration after a committed 500 response and reload preserves one original row",
  );
  await recoveryAcrossRevision({ page, room, joined, compare, click, ok });
  await acknowledgedRegistration(await page(), base, ok);
  for (const cause of [
    "initial state",
    "events",
    "deadline",
    "interrupted join",
  ])
    await eraseExpiredRegistration(await page(), base, ok, cause);
  await idleHostedRecovery(await page(), base, ok);
  await revokedSocket({ page, base, room, command, ok });
  // Lose each successful bootstrap response after the server already committed.
  async function loseBootstrap(tab, endpoint) {
    let original;
    await tab.route(
      "**/api/" + endpoint,
      async (route) => {
        const accepted = await route.fetch();
        assert.ok(accepted.ok());
        original = await accepted.json();
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "disconnected",
              message: "The bootstrap response was interrupted.",
            },
          }),
        });
      },
      { times: 1 },
    );
    return async () => {
      await tab.getByText("The bootstrap response was interrupted.").waitFor();
      assert.equal(new URL(tab.url()).hash, "");
      await tab.reload();
      await tab.getByLabel("Attendee name").waitFor();
      const saved = await tab.evaluate(() => ({
        session: JSON.parse(
          sessionStorage.getItem("intentforge.active-room.v1"),
        ),
        pending: sessionStorage.getItem("intentforge.bootstrap.v1"),
      }));
      assert.ok(
        saved.session.roomId === original.roomId &&
          saved.session.token === original.token,
        "Reload must recover the original room and capability.",
      );
      assert.equal(saved.pending, null);
    };
  }
  const interruptedOwner = await page();
  const recoverOwner = await loseBootstrap(interruptedOwner, "rooms");
  await interruptedOwner.goto(base + "/workspace");
  await recoverOwner();
  const oneUse = await command(interruptedOwner, "invite", {
    role: "editor",
    name: "Fictional reconnecting editor",
  });
  assert.equal(oneUse.status, 200);
  const interruptedEditor = await page();
  const recoverEditor = await loseBootstrap(interruptedEditor, "join");
  await interruptedEditor.goto(
    base + "/#join=" + encodeURIComponent(oneUse.result.code),
  );
  await recoverEditor();
  await register(interruptedEditor, "Example recovered session");
  await interruptedOwner.getByRole("button", { name: /^Records 1/ }).waitFor();
  ok(
    "Lost create and invite bootstrap responses recover the original room and editor after reload",
  );
  await interruptedOwner.goto(
    base + "/#join=" + encodeURIComponent(oneUse.result.code),
  );
  await click(interruptedOwner, "Return to previous workshop");
  await interruptedOwner.getByRole("button", { name: /^Records 1/ }).waitFor();
  assert.ok(await button(interruptedOwner, "Compare 2 changes").isEnabled());
  ok(
    "Opening a spent invitation lets the participant return to their existing workshop",
  );
  const proof = await page();
  await proof.route("**/api/**", (route) => route.abort());
  await proof.goto(base + "/guided.html");
  const verdict = proof.locator(".verdict strong");
  assert.equal(await verdict.innerText(), "$50 short");
  await proof.getByLabel("Preview a replacement price").check();
  assert.equal(await verdict.innerText(), "$6 to spare");
  const replacementPrice = proof.getByLabel(
    "Organizer · Future paid ticket ($)",
  );
  await replacementPrice.fill("");
  assert.match(
    await proof.getByRole("alert").innerText(),
    /Enter a ticket price/,
  );
  assert.equal(await replacementPrice.getAttribute("aria-invalid"), "true");
  await proof.getByLabel("Combine both requests").check();
  assert.equal(await verdict.textContent({ timeout: 2000 }), "$50 short");
  assert.equal(await proof.getByRole("alert").count(), 0);
  const freePlaces = proof.getByLabel(/Requested free places/);
  await freePlaces.fill("");
  assert.match(
    await proof.getByRole("alert").innerText(),
    /free places from 0 to 40/,
  );
  assert.equal(
    await freePlaces.getAttribute("aria-describedby"),
    "calculation-error",
  );
  await freePlaces.fill("12");
  await proof.getByLabel("Preview a replacement price").check();
  assert.equal(await replacementPrice.inputValue(), "");
  await replacementPrice.fill("27");
  await proof.getByLabel("Paid places already booked at $25").fill("4");
  assert.equal(await verdict.innerText(), "$2 short");
  await proof.getByLabel("Organizer · Future paid ticket ($)").fill("28");
  assert.equal(await verdict.innerText(), "$22 to spare");
  const downloaded = proof.waitForEvent("download");
  await click(proof, "Download calculation (JSON)");
  const download = await downloaded;
  assert.equal(download.suggestedFilename(), "workshop-counterexample.json");
  const exported = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.equal(exported.format, "intentforge-counterexample/v2");
  assert.equal(exported.expected.witness.balanceCents, 2200);
  assert.deepEqual(
    exported.expected.sourceVersions,
    exported.input.sourceVersions,
  );
  await proof.setViewportSize({ width: 390, height: 844 });
  await proof.getByRole("link", { name: "See estimated result" }).click();
  assert.equal(
    await proof.evaluate(() => document.activeElement?.id),
    "witness",
  );
  await proof.getByRole("link", { name: "Back to the requests" }).click();
  assert.equal(
    await proof.evaluate(() => document.activeElement?.id),
    "inputs",
  );
  ok(
    "Static guided route recomputes custom inputs and exports a portable witness without the API",
  );
  await interpretationUI(await page(), base);
  ok(
    "Pinned citations, read-only request sources and an editable keyboard clarification reply with zero provider calls",
  );
  await humanPriceUI(await page(), base);
  ok(
    "A quota refusal becomes a cited human proposal, survives a lost reply, and changes future tickets after explicit approval",
  );
  assert.deepEqual(errors, []);
  console.log(
    passed + " browser workflows passed; zero uncaught page exceptions",
  );
} finally {
  if (browser) await browser.close();
  service.kill("SIGTERM");
}
