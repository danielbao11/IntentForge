// Offline UI review. The real SQLite API has an advertised development binding
// with both methods set to fail. Any attempted provider call fails this check.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, writeFile, mkdtemp, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { resolve, join, extname } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const [root, out] = process.argv.slice(2).map((p) => resolve(p));
const from = (p) => import(pathToFileURL(join(root, p)));
const { createLocalStore } = await from("server/local-store.ts");
const { createApp } = await from("server/http.ts");
const { chromium } = await from("node_modules/playwright/index.mjs");
const tmp = await mkdtemp(join(tmpdir(), "intentforge-money-review-"));
let physical = 0,
  reserved = 0;
const store = createLocalStore(join(tmp, "rooms.sqlite"));
const app = createApp(store, {
  provider: {
    model: "offline test binding",
    supportsReadbacks: true,
    async reserve() {
      reserved++;
      throw Error("No model allowance in this offline check");
    },
    async run() {
      physical++;
      throw Error("No inference in this offline check");
    },
  },
});
const mime = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".woff2": "font/woff2",
  ".html": "text/html",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};
const assets = join(root, "dist");
const errors = [];
const server = createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://127.0.0.1");
    if (u.pathname.startsWith("/api/")) {
      const chunks = [];
      for await (const part of req) chunks.push(part);
      const r = await app.fetch(
        new Request("http://" + req.headers.host + req.url, {
          method: req.method,
          headers: req.headers,
          ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
        }),
      );
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    const path = resolve(
      assets,
      "." + (u.pathname === "/" ? "/index.html" : u.pathname),
    );
    assert.ok(path.startsWith(assets + "/"));
    const raw = await readFile(path);
    res.writeHead(200, {
      "Content-Type": mime[extname(path)] || "application/octet-stream",
    });
    res.end(raw);
  } catch (e) {
    errors.push(String(e));
    res.writeHead(500);
    res.end("local verification error");
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  args: [
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
  ],
});
const report = {
  commit: execFileSync("git", ["-C", root, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  chromium: browser.version(),
  network: "local loopback only",
  provider: "disabled sentinel; real SQLite authority",
  checks: [],
};
await mkdir(out, { recursive: true });
try {
  for (const [id, width, height] of [
    ["desktop", 1440, 900],
    ["phone", 390, 844],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: "reduce",
      hasTouch: id === "phone",
      serviceWorkers: "block",
    });
    const external = [],
      responseCodes = [],
      page = await context.newPage();
    page.setDefaultTimeout(4500);
    page.on("pageerror", (e) => errors.push(e.message));
    let access, proposalId;
    await context.route("**/*", (route) => {
      if (new URL(route.request().url()).origin !== origin) {
        external.push("external");
        return route.abort();
      }
      return route.continue();
    });
    page.on("response", async (r) => {
      const u = new URL(r.url());
      if (
        u.pathname === "/api/rooms" &&
        r.request().method() === "POST" &&
        r.ok()
      ) {
        const b = await r.json();
        access = { room: b.roomId, token: b.token };
      }
      if (
        u.pathname.endsWith("/confirmprice") &&
        r.request().method() === "POST"
      ) {
        responseCodes.push(r.status());
        const b = await r.json();
        proposalId = b.proposalId;
      }
    });
    const btn = (name) =>
      page.getByRole("button", { name, exact: true }).first();
    const dialog = page.getByRole("dialog");
    const pressed = async (button) => {
      await button.focus();
      await page.keyboard.press("Enter");
    };
    const focusStyle = async () =>
      page.evaluate(() => {
        const e = document.activeElement,
          paint = e.matches("input[type=radio]") ? e.closest("label") : e,
          s = getComputedStyle(paint);
        return {
          paint: paint.tagName,
          tag: e.tagName,
          visible: e.matches(":focus-visible"),
          width: s.outlineWidth,
          style: s.outlineStyle,
          color: s.outlineColor,
        };
      });
    const snap = async (name) => {
      await dialog.screenshot({
        path: join(out, id + "-" + name + ".png"),
        animations: "disabled",
      });
    };
    await page.goto(origin);
    await page
      .getByLabel("Attendee name")
      .waitFor()
      .catch(async (e) => {
        console.log(
          "Bootstrap:",
          JSON.stringify(await page.locator("body").innerText())
            .replace(/[a-zA-Z0-9_-]{18,}/g, "...")
            .slice(0, 280),
          "errors",
          errors.length,
        );
        throw e;
      });
    if (id === "phone") await btn("Requests").click();
    await btn("Propose change").click();
    await btn("Interpret request").click();
    const note = dialog.getByPlaceholder("Describe the change you want.");
    const choose = btn("Choose a ticket price from this request");
    const text = "My new ticket price is 36 dollars and 14 cents.";
    const bad = "My new ticket price is 36 dollars and 114 cents.";
    await note.fill(bad);
    assert.equal(await choose.count(), 0);
    await note.fill(text);
    await pressed(choose);
    const source = dialog.getByLabel("Price source");
    await source.waitFor();
    const original = dialog.getByRole("textbox", {
      name: "Original request",
      exact: true,
    });
    await original.fill(bad);
    const save = btn("Propose selected price");
    assert.equal(await dialog.getByRole("radio").count(), 0);
    assert.ok(await save.isDisabled());
    const recovery = await dialog.getByRole("status").innerText();
    assert.match(recovery, /No complete USD amount found/);
    assert.match(recovery, /Edit the request using a price such as \$24\.50, or choose another source/i);
    assert.equal(await original.inputValue(), bad);
    await snap("recovery");
    await original.fill(text);
    assert.equal(await dialog.getByRole("radio").count(), 1);
    assert.ok(await save.isDisabled());
    await source.focus();
    await page.keyboard.press("Tab");
    const radio = dialog.getByRole("radio", {
      name: /36 dollars and 14 cents/,
    });
    assert.equal(
      await radio.evaluate((e) => e === document.activeElement),
      true,
    );
    const keyboard = await focusStyle();
    assert.ok(
      keyboard.visible &&
        keyboard.style !== "none" &&
        parseFloat(keyboard.width) >= 1,
      JSON.stringify(keyboard),
    );
    await page.keyboard.press("Space");
    assert.ok(await radio.isChecked());
    const reading = await dialog.locator(".field-sample").innerText();
    assert.match(reading, /Current ticket \$25.*proposed \$36\.14/);
    assert.ok(!reading.includes("$36.00"));
    await snap("selected");
    await page.keyboard.press("Tab");
    assert.equal(
      await save.evaluate((e) => e === document.activeElement),
      true,
    );
    const focusSave = await focusStyle();
    assert.ok(
      focusSave.visible &&
        focusSave.style !== "none" &&
        parseFloat(focusSave.width) >= 1,
    );
    await page.keyboard.press("Enter");
    await dialog.getByText(/Ticket price selected by/).waitFor();
    await dialog
      .locator(".thread-change")
      .filter({ hasText: "Price for every new paid registration" })
      .waitFor();
    const pendingText = await dialog.innerText();
    assert.match(pendingText, /\$36\.14/);
    await snap("pending");
    assert.ok(access && proposalId);
    assert.deepEqual(responseCodes, [200]);
    const state = async () => {
      const r = await fetch(origin + "/api/rooms/" + access.room + "/state", {
        headers: { Authorization: "Bearer " + access.token },
      });
      assert.ok(r.ok);
      return r.json();
    };
    const verifyPending = (s) => {
      const p = s.proposals.find((x) => x.id === proposalId);
      assert.equal(p.status, "pending");
      assert.equal(p.mode, "structured");
      assert.equal(p.inference, undefined);
      assert.equal(p.priceConfirmation.literal, "36 dollars and 14 cents");
      assert.deepEqual(p.ops, [
        { op: "set", target: "priceCents", value: 3614 },
      ]);
      assert.equal(s.spec.priceCents, 2500);
      assert.equal(p.anchors[0].quote, text);
      assert.equal(s.head, 1);
    };
    verifyPending(await state());
    await page.reload();
    await page.getByLabel("Attendee name").waitFor();
    verifyPending(await state());
    const scroll = await page.evaluate(() => ({
      width: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
    }));
    assert.ok(scroll.documentWidth <= width);
    assert.deepEqual(external, []);
    report.checks.push({
      id,
      width,
      height,
      keyboardRadio: keyboard,
      keyboardSave: focusSave,
      selection: reading,
      recovery,
      pendingCents: 3614,
      acceptedCents: 2500,
      retainedAfterReload: true,
      documentWidth: scroll.documentWidth,
      confirmHttpStatus: responseCodes,
      externalRequests: external.length,
      images: ["recovery", "selected", "pending"].map(
        (n) => id + "-" + n + ".png",
      ),
    });
    await context.close();
  }
  assert.equal(physical, 0);
  assert.equal(reserved, 0);
  assert.deepEqual(errors, []);
  await writeFile(
    join(out, "browser-results.json"),
    JSON.stringify(
      { ...report, physicalModelCalls: physical, modelReservations: reserved },
      null,
      2,
    ) + "\n",
  );
  console.log(
    "Verified desktop and phone; pending 3614, accepted 2500, zero physical or external requests.",
  );
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  store.close();
  await rm(tmp, { recursive: true, force: true });
}
