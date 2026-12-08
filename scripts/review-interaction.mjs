import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const [address, output] = process.argv.slice(2);
if (!address || !output)
  throw Error("Supply a local server URL and an output directory.");
const { origin, hostname, protocol } = new URL(address);
if (
  protocol !== "http:" ||
  !["127.0.0.1", "localhost", "[::1]"].includes(hostname)
)
  throw Error("These checks create disposable local rooms.");
const directory = resolve(output);
await mkdir(directory, { recursive: true });
const report = { chromium: "", visits: [], failures: [] };
const browser = await chromium.launch();
report.chromium = browser.version();

// Text-only enlargement probe. Measure first, then double each rendered font size
// exactly once. Clearing the probe restores the product's own cascade.
async function sizeText(page, scale) {
  await page.evaluate((scale) => {
    document.getElementById("qa-font-rules")?.remove();
    document
      .querySelectorAll("[data-qa-font]")
      .forEach((el) => el.removeAttribute("data-qa-font"));
    if (scale === 1) return;
    const sizes = new Map();
    for (const el of document.querySelectorAll("body, body *")) {
      if (!(el instanceof HTMLElement)) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (!size) continue;
      if (!sizes.has(size)) sizes.set(size, String(sizes.size));
      el.setAttribute("data-qa-font", sizes.get(size));
    }
    const style = document.createElement("style");
    style.id = "qa-font-rules";
    style.textContent = [...sizes]
      .map(
        ([size, id]) =>
          '[data-qa-font="' +
          id +
          '"] { font-size: ' +
          size * scale +
          "px !important; }",
      )
      .join("\n");
    document.head.append(style);
  }, scale);
}

async function audit(browser, { width, height, input, textScale }) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: input === "touch",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const visit = { width, height, input, textScale, states: [], controls: [] };
  report.visits.push(visit);
  const fail = (message) =>
    report.failures.push({ width, input, textScale, message });
  const button = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" });
  async function readState(name) {
    await page.evaluate(() => document.fonts.ready);
    await sizeText(page, textScale);
    const state = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const overflow = [...document.querySelectorAll("body *")]
        .filter((el) => {
          if (
            !(el instanceof HTMLElement) ||
            el.hidden ||
            el.getClientRects().length === 0
          )
            return false;
          const rect = el.getBoundingClientRect();
          return (
            rect.width > 2 &&
            (rect.right > width + 1 || rect.left < -1) &&
            getComputedStyle(el).position !== "fixed"
          );
        })
        .slice(0, 8)
        .map((el) => ({
          tag: el.tagName,
          className: el.className,
          text: el.textContent.trim().slice(0, 50),
        }));
      // Ranges expose painted text overflowing its own box, such as adjacent progress
      // labels in narrow tracks. Ignore customary glyph overhang at a shared edge.
      const textRuns = [];
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      );
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const parent = node.parentElement;
        // Some browsers return ranges for the unpainted body of a closed disclosure.
        if (
          parent?.closest("details:not([open])") &&
          !parent.closest("summary")
        )
          continue;
        if (
          !node.textContent.trim() ||
          node.parentElement?.closest(
            "svg,script,style,.sr-only,.skip,[aria-hidden=true]",
          )
        )
          continue;
        if (
          !parent?.checkVisibility({
            visibilityProperty: true,
            opacityProperty: true,
          })
        )
          continue;
        let clipped = false;
        for (let el = parent; el; el = el.parentElement) {
          const box = el.getBoundingClientRect();
          if (
            box.width <= 2 &&
            box.height <= 2 &&
            getComputedStyle(el).overflow === "hidden"
          ) {
            clipped = true;
            break;
          }
        }
        if (clipped) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          if (rect.width && rect.height) textRuns.push({ node, rect });
        }
      }
      const overlaps = [];
      for (let i = 0; i < textRuns.length; i++) {
        for (let j = i + 1; j < textRuns.length; j++) {
          const a = textRuns[i],
            b = textRuns[j];
          if (a.node === b.node) continue;
          const x =
            Math.min(a.rect.right, b.rect.right) -
            Math.max(a.rect.left, b.rect.left);
          const y =
            Math.min(a.rect.bottom, b.rect.bottom) -
            Math.max(a.rect.top, b.rect.top);
          if (x > 3 && y > Math.min(a.rect.height, b.rect.height) * 0.45) {
            overlaps.push([
              a.node.textContent.trim().slice(0, 35),
              b.node.textContent.trim().slice(0, 35),
            ]);
          }
        }
      }
      const moving = document
        .getAnimations()
        .filter((animation) => {
          const timing = animation.effect?.getComputedTiming();
          return (
            animation.playState === "running" &&
            timing &&
            timing.activeDuration > 1
          );
        })
        .map((animation) =>
          String(
            animation.animationName ||
              animation.transitionProperty ||
              "active animation",
          ),
        );
      return {
        pageWidth: document.documentElement.scrollWidth,
        overflow,
        overlaps,
        moving,
      };
    });
    visit.states.push({ name, ...state });
    if (state.pageWidth > width || state.overflow.length)
      fail(name + " overflows the viewport");
    if (state.overlaps.length) fail(name + " has overlapping text");
    if (state.moving.length) fail(name + " still animates with reduced motion");
    if (
      textScale === 2 &&
      ["intro", "compare", "trace", "applied"].includes(name)
    ) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: join(directory, name + "-text-200.png"),
        animations: "disabled",
      });
    }
  }
  async function use(control, label) {
    await control.waitFor();
    if (input === "keyboard") {
      for (let i = 0; i < 40; i++) {
        if (await control.evaluate((el) => el === document.activeElement))
          break;
        await page.keyboard.press("Tab");
      }
      const state = await control.evaluate((el) => {
        const css = getComputedStyle(el);
        return {
          focused: el === document.activeElement,
          visible: el.matches(":focus-visible"),
          outline: css.outlineStyle,
          thickness: css.outlineWidth,
          color: css.outlineColor,
        };
      });
      visit.controls.push({ label, ...state });
      assert.ok(state.focused, "Tab must reach " + label);
      if (
        !state.visible ||
        state.outline === "none" ||
        parseFloat(state.thickness) < 1
      )
        fail(label + " lacks a visible keyboard focus outline");
      await page.keyboard.press("Enter");
    } else {
      await control.scrollIntoViewIfNeeded();
      const box = await control.boundingBox();
      assert.ok(box, "A touch target must have an area");
      visit.controls.push({
        label,
        width: Math.round(box.width),
        height: Math.round(box.height),
      });
      if (Math.min(box.width, box.height) < 24)
        fail(label + " is smaller than 24 CSS pixels");
      await control.tap();
    }
  }
  try {
    await page.goto(origin);
    assert.ok(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
    );
    const open = page.getByRole("link", { name: "Try the interactive demo" });
    await open.waitFor();
    await readState("intro");
    await use(open, "Try the interactive demo");
    const compare = button("Compare their requests");
    await compare.waitFor();
    await readState("requests");
    await use(compare, "Compare their requests");
    await page.locator(".tour-combined").waitFor();
    await readState("compare");
    // Earlier releases have the same comparison but no in-table request disclosure.
    const request = button("Maya’s request alone");
    visit.hasRequestTrace = (await request.count()) > 0;
    if (visit.hasRequestTrace) {
      await use(request, "Maya’s request alone");
      assert.equal(await request.getAttribute("aria-expanded"), "true");
      await readState("trace");
      const calculation = page.locator(".tour-combined summary");
      await use(calculation, "Check the calculation");
      await page.locator(".tour-combined details[open]").waitFor();
      await readState("calculation");
    }
    const source = page.locator(".tour-source summary");
    await use(source, "Read the team’s agreement");
    await page.locator(".tour-source[open]").waitFor();
    await readState("source");
    await use(
      button("See ways to cover the shortfall"),
      "See ways to cover the shortfall",
    );
    const select = button(/Raise the ticket to \$27/);
    await select.waitFor();
    await readState("options");
    await use(select, "Raise the ticket to $27");
    const approve = button("Approve and update the app");
    await approve.waitFor();
    await readState("preview");
    await use(approve, "Approve and update the app");
    const booking = button("View Jo Park’s booking");
    await booking.waitFor();
    await readState("applied");
    await use(booking, "View Jo Park’s booking");
    const row = page.locator(".record-list li").filter({ hasText: "Jo Park" });
    await row.waitFor();
    assert.ok(
      await row.evaluate((el) => el === document.activeElement),
      "The booking shortcut must focus Jo’s actual record",
    );
    await readState("booking");
  } finally {
    await context.close();
  }
}
try {
  for (const scenario of [
    { width: 320, height: 640, input: "keyboard", textScale: 1 },
    { width: 390, height: 844, input: "touch", textScale: 1 },
    { width: 390, height: 844, input: "touch", textScale: 2 },
  ])
    await audit(browser, scenario);
} finally {
  await writeFile(
    join(directory, "interaction-checks.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  await browser.close();
}
console.log(
  report.visits
    .map(
      (v) =>
        v.input +
        " at " +
        v.width +
        "px, " +
        v.textScale * 100 +
        "% text: " +
        v.states.length +
        " states, " +
        v.controls.length +
        " activations",
    )
    .join("\n"),
);
assert.deepEqual(report.failures, []);
