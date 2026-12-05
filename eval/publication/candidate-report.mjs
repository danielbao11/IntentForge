// Print the original synthetic benchmark from its generated, offline report.
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(import.meta.dirname, "../..");
const output = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, "docs/evidence/IntentForge-Evaluation.pdf");
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 816, height: 1056 },
  });
  await page.route(/^https?:/, (request) => request.abort());
  await page.goto(pathToFileURL(path.join(root, "eval/REPORT.html")).href);
  await page.emulateMedia({ media: "print" });
  const clearances = await page
    .locator(".page footer")
    .evaluateAll((footers) =>
      footers.map(
        (footer) =>
          footer.getBoundingClientRect().top -
          footer.previousElementSibling.getBoundingClientRect().bottom,
      ),
    );
  assert.equal(clearances.length, 4);
  assert(
    clearances.every((space) => space >= 12),
    "The report crosses a footer",
  );
  await page.pdf({
    path: output,
    printBackground: true,
    preferCSSPageSize: true,
  });
} finally {
  await browser.close();
}
