import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const [address, directory] = process.argv.slice(2);
if (!address || !directory)
  throw Error("Supply a local server URL and an output directory.");
const { origin, hostname, protocol } = new URL(address);
if (
  protocol !== "http:" ||
  !["127.0.0.1", "localhost", "[::1]"].includes(hostname)
)
  throw Error("Use a disposable local workshop.");
await mkdir(directory, { recursive: true });
const browser = await chromium.launch();
const rows = [];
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
      isMobile: width <= 768,
      reducedMotion: "reduce",
    });
    const tab = await context.newPage();
    const buttons = (name) =>
      tab
        .getByRole("button", { name, exact: typeof name === "string" })
        .filter({ visible: true })
        .first();
    const dialog = () => tab.getByRole("dialog");
    async function capture(state) {
      await tab.evaluate(() => document.fonts.ready);
      const scrollWidth = await tab.evaluate(
        () => document.documentElement.scrollWidth,
      );
      const path = state + "-" + width + ".png";
      await tab.screenshot({
        path: join(directory, path),
        animations: "disabled",
      });
      rows.push({ state, width, height, scrollWidth, path });
      assert.equal(scrollWidth, width, state + " overflowed");
    }
    const edit = async () => {
      if (width === 390) await buttons("Requests").click();
      await buttons("Propose change").click();
    };
    try {
      // Pause the first response so a real in-flight state can be inspected.
      const release = Promise.withResolvers();
      await tab.route(
        "**/api/rooms",
        async (route) => {
          await release.promise;
          await route.continue();
        },
        { times: 1 },
      );
      await tab.goto(origin + "/workspace");
      await tab.getByRole("heading", { name: /Opening workshop/ }).waitFor();
      await capture("loading");
      release.resolve();
      await tab.getByLabel("Attendee name").waitFor();
      await buttons(/^Records 0/).click();
      await tab.getByText("No registrations yet").waitFor();
      await capture("empty");
      await buttons("Compare 2 changes").click();
      const proof = tab.locator(".proof-sheet:visible");
      await proof.getByText("Decision required").waitFor();
      const separate = proof.getByRole("heading", {
        name: "If applied separately",
      });
      const verdict = proof.locator(".proof-total");
      assert.ok(
        (await separate.boundingBox()).y < (await verdict.boundingBox()).y,
      );
      await capture("conflict");
      await buttons(/Set ticket to \$27/).click();
      await tab
        .getByRole("textbox", { name: "Reason for the decision" })
        .fill("Keep the free places and cover the updated cost.");
      await buttons("Review updated terms").click();
      await buttons("Approve these terms").waitFor();
      await capture("compatible");
      // New real bookings invalidate the preview while its original price is still in effect.
      await tab.evaluate(async () => {
        const { roomId, token } = JSON.parse(
          sessionStorage.getItem("intentforge.active-room.v1"),
        );
        for (let i = 1; i <= 4; i++) {
          const response = await fetch("/api/rooms/" + roomId + "/register", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: "Bearer " + token,
              "Idempotency-Key": crypto.randomUUID(),
            },
            body: JSON.stringify({
              name:
                i === 1
                  ? "River " + "Alexanderson".repeat(5)
                  : "Morning booking " + i,
              ticketTier: "paid",
              head: 1,
              quotedPriceCents: 2500,
              answers: {},
            }),
          });
          if (!response.ok) throw Error("Could not save the older quote.");
        }
      });
      await proof.getByText("Review out of date").waitFor();
      const earlierDetails = proof.getByText(
        "Inspect the earlier calculation",
        { exact: true },
      );
      const recovery = buttons("Check again");
      assert.ok(
        (await recovery.boundingBox()).y < (await verdict.boundingBox()).y,
      );
      assert.ok(!(await proof.locator(".proof-equation").isVisible()));
      await capture("stale");
      await earlierDetails.click();
      await proof.locator(".proof-equation").waitFor();
      await earlierDetails.click();
      await buttons("Check again").click();
      await proof.getByText("Decision required").waitFor();
      assert.match(
        await proof.locator(".proof-total").innerText(),
        /\$2\s*short/,
      );
      await buttons(/Set ticket to \$28/).click();
      await proof.getByText("Ready for review").waitFor();
      const reason = tab.getByRole("textbox", {
        name: "Reason for the decision",
      });
      if (await reason.isVisible()) {
        await reason.fill(
          "Cover the cost and preserve the four earlier quotes.",
        );
        await buttons("Review updated terms").click();
      }
      await buttons("Approve these terms").click();
      await buttons("Apply these changes").click();
      await tab.getByText(/Revision 2 accepted/).waitFor();
      await capture("accepted");
      if (width === 390) await buttons("App").click();
      await buttons(/^Records 4/).click();
      await tab.getByText(/^River (Alexanderson){5}$/).waitFor();
      await capture("records");
      await edit();
      await buttons("Write a request").click();
      await dialog()
        .getByText(/unavailable in this room/)
        .waitFor();
      await capture("unavailable-inference");
      await buttons("Prepared examples").click();
      await buttons("Open clarification").click();
      await buttons("Answer clarification").waitFor();
      await capture("ambiguous");
      await tab.keyboard.press("Escape");
      assert.equal(await dialog().count(), 0);

      // The local service offers no live model. Only the capability and the
      // refusal are injected to exercise the shipped recoverable quota state.
      await tab.route("**/api/rooms/*/state", async (route) => {
        const response = await route.fetch();
        const snapshot = await response.json();
        snapshot.ai.available = true;
        await route.fulfill({ response, json: snapshot });
      });
      await tab.route("**/api/rooms/*/interpret", (route) =>
        route.fulfill({
          status: 429,
          json: {
            error: {
              code: "quota_exhausted",
              message: "The daily inference allowance is exhausted.",
            },
          },
        }),
      );
      await tab.reload();
      await tab.getByLabel("Attendee name").waitFor();
      await edit();
      await buttons("Write a request").click();
      const request = dialog().getByRole("textbox");
      await request.fill("Reserve ten free places for this workshop.");
      await dialog()
        .getByRole("button", { name: "Propose change", exact: true })
        .click();
      await dialog()
        .getByText("The daily inference allowance is exhausted.")
        .waitFor();
      await capture("quota");
      await buttons("Choose the field yourself").click();
      assert.equal(
        await request.inputValue(),
        "Reserve ten free places for this workshop.",
      );
      await tab.keyboard.press("Escape");
      await tab.route("**/events?**", (route) =>
        route.abort("internetdisconnected"),
      );
      await buttons("Reconnect").waitFor();
      if (width === 390) await buttons("App").click();
      await tab.getByText("Last synced app").waitFor();
      await capture("disconnected");
      await tab.unroute("**/events?**");
      await buttons("Reconnect").click();
      await buttons("Reconnect").waitFor({ state: "hidden" });
      await tab.getByText("Current app", { exact: true }).waitFor();
      await tab.evaluate(
        () => (document.documentElement.style.fontSize = "175%"),
      );
      assert.equal(
        await tab.evaluate(
          () => getComputedStyle(document.documentElement).fontSize,
        ),
        "28px",
      );
      if (width === 390) await buttons("App").click();
      const shareTextLines = await buttons("Share room").evaluate((control) => {
        const label = document.createRange();
        label.selectNodeContents(control.querySelector("span").firstChild);
        return label.getClientRects().length;
      });
      assert.equal(
        shareTextLines,
        1,
        "Share wraps inside a word at double text size",
      );
      const countFits = await tab
        .locator(".app-tabs .counter")
        .evaluate((el) => {
          const text = document.createRange();
          text.selectNodeContents(el);
          const label = text.getBoundingClientRect();
          const box = el.getBoundingClientRect();
          return label.top >= box.top - 1 && label.bottom <= box.bottom + 1;
        });
      assert.ok(
        countFits,
        "The enlarged registration count fits its background",
      );
      await capture("double-text");
    } finally {
      await context.close();
    }
  }
} finally {
  await writeFile(
    join(directory, "checks.json"),
    JSON.stringify({ chromium: browser.version(), rows }, null, 2) + "\n",
  );
  await browser.close();
}
console.log(rows.length + " workspace state captures passed.");
