import { createHash } from "node:crypto";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { reportLanguage } from "../language.mjs";

// This publication describes a frozen observation, including text about specific
// responses. Refuse to reuse that text with a different PDF or set of trials.
const root = path.resolve(import.meta.dirname, "../..");
const archived = path.join(root, "docs/evidence/IntentForge-Evaluation.pdf");
const records = path.join(
  root,
  "eval/results/hosted-language-2026-12-02.ndjson",
);
async function verified(file, digest) {
  const bytes = await readFile(file);
  if (createHash("sha256").update(bytes).digest("hex") !== digest) {
    throw Error(`Content changed: ${path.basename(file)}`);
  }
  return bytes;
}

await verified(
  archived,
  "966dc112f6ac293e1ff26a1ae786e2d93ed411683c7a969caa3ec9076b90f915",
);
const source = await verified(
  records,
  "6b19fba904db55a34c617733b1e048c6bf5d798e7551b755cdae83cd5a58d090",
);
const report = reportLanguage(
  source
    .toString("utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line)),
);
const names = { "hold-06": "Expense", "hold-10": "Free tickets" };
const contexts = {
  "shared-brief": "shared brief",
  "request-only": "request only",
};
const rows = report.results
  .map((r) => {
    const result = r.correctInterpretation
      ? "Correct clarification"
      : r.validOutput
        ? "Asked for amount"
        : "Invalid field set";
    const [usage] = r.usage;
    return `<tr><th scope="row">${names[r.id]} / ${contexts[r.arm]}</th><td>${result}</td>
    <td>${(r.totalLatencyMs / 1000).toFixed(3)}</td><td>${usage.promptTokens}</td><td>${usage.outputTokens}</td></tr>`;
  })
  .join("\n");

const variables = {
  reportStyle: await readFile(path.join(root, "eval/report.css"), "utf8"),
  rows,
  attempted: report.arms.reduce((n, a) => n + a.attemptedCases, 0),
  scheduled: report.arms.reduce((n, a) => n + a.scheduled, 0),
  valid: report.results.filter((r) => r.validOutput).length,
  correct: report.results.filter((r) => r.correctInterpretation).length,
  model: report.model,
  prompt: report.promptRevision,
  temperature: report.settings.temperature,
  outputLimit: report.settings.maxOutputTokens,
};
const template = await readFile(
  path.join(import.meta.dirname, "hosted.html"),
  "utf8",
);
const html = template.replace(/{{(\w+)}}/g, (_, key) => {
  if (!(key in variables)) throw Error(`Unknown template field: ${key}`);
  return variables[key];
});

const output = path.join(root, "docs/evidence/IntentForge-Evaluation-v1.0.pdf");
const scratch = await mkdtemp(path.join(os.tmpdir(), "intentforge-report-"));
try {
  const appendix = path.join(scratch, "hosted.pdf");
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || undefined,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 816, height: 1056 },
    });
    await page.route(/^https?:/, (route) => route.abort());
    await page.emulateMedia({ media: "print" });
    await page.setContent(html);
    const gap = await page
      .locator("footer")
      .evaluate(
        (footer) =>
          footer.getBoundingClientRect().top -
          footer.previousElementSibling.getBoundingClientRect().bottom,
      );
    if (gap < 12) throw Error("The last paragraph overlaps the footer margin.");
    await page.pdf({
      path: appendix,
      preferCSSPageSize: true,
      printBackground: true,
    });
  } finally {
    await browser.close();
  }
  execFileSync(
    process.env.PYTHON || "python3",
    [path.join(import.meta.dirname, "join.py"), archived, appendix, output],
    { stdio: "inherit" },
  );
  console.log(output);
} finally {
  await rm(scratch, { recursive: true, force: true });
}
