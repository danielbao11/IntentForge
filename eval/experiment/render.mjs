import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { pages, title } from "./report-content.mjs";

const root = new URL("../../", import.meta.url);
const output = (name) => fileURLToPath(new URL(name, root));
const esc = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const base =
  "https://github.com/danielbao11/IntentForge/blob/main/eval/experiment/";
const inline = (text) =>
  esc(text)
    .replace(/([+−]?\$[\d,]+(?:\.\d{1,2})?)/g, '<span class="amount">$1</span>')
    .replace(
      /\[([^\]]+)\]\(([^)]+)\)/g,
      (_match, label, target) =>
        '<a href="' + new URL(target, base).href + '">' + label + "</a>",
    );
const font = (weight) =>
  readFileSync(
    output(
      "node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-" +
        weight +
        "-normal.woff2",
    ),
  ).toString("base64");
const type = [400, 600]
  .map(
    (w) =>
      "@font-face{font-family:Plex;font-weight:" +
      w +
      ";src:url(data:font/woff2;base64," +
      font(w) +
      ') format("woff2")}',
  )
  .join("\n");
const htmlBlock = (b) =>
  typeof b === "string"
    ? "<p>" + inline(b) + "</p>"
    : b.sub
      ? "<h2>" + esc(b.sub) + "</h2>"
      : b.code
        ? "<pre>" + esc(b.code) + "</pre>"
        : "<table><thead><tr>" +
          b.heads.map((k) => "<th>" + esc(k) + "</th>").join("") +
          "</tr></thead><tbody>" +
          b.rows
            .map(
              (row) =>
                "<tr>" +
                row.map((k) => "<td>" + esc(k) + "</td>").join("") +
                "</tr>",
            )
            .join("") +
          "</tbody></table>";
const mdBlock = (b) =>
  typeof b === "string"
    ? b
    : b.sub
      ? "### " + b.sub
      : b.code
        ? "```sh\n" + b.code + "\n```"
        : [b.heads, b.heads.map(() => "---"), ...b.rows]
            .map((r) => "| " + r.join(" | ") + " |")
            .join("\n");
const md =
  pages
    .map(
      (p, i) =>
        (i ? "## " : "# ") +
        p.title +
        "\n\n" +
        (i
          ? ""
          : "**IntentForge Consistency Cases · Engineering experiment · 6 December 2026**\n\n") +
        p.blocks.map(mdBlock).join("\n\n"),
    )
    .join("\n\n") + "\n";
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' +
  esc(title) +
  "</title><style>" +
  type +
  `
@page{size:letter;margin:0}*{box-sizing:border-box}body{margin:0;color:#182723;font:11.1pt/1.38 Plex,Arial,sans-serif}
article{height:11in;width:8.5in;padding:.48in .67in .44in;break-after:page;display:flex;flex-direction:column;align-items:stretch}article:last-child{break-after:auto}
header,footer{display:flex;justify-content:space-between;align-items:baseline;color:#30584e;font-weight:600;font-size:9.2pt}
header{border-bottom:1.5pt solid #275f4f;padding-bottom:7pt}
span.amount{white-space:nowrap}h1{text-wrap:balance;font:normal 30pt/1.04 Georgia,serif;letter-spacing:-.75pt;max-width:6.85in;margin:16pt 0 9pt}
h2{font-size:13.2pt;font-weight:600;color:#215449;line-height:1.16;margin:10pt 0 0}
p{margin:5.5pt 0 0}table{width:100%;border-collapse:collapse;font-size:10pt;margin:10pt 0 3pt;font-variant-numeric:tabular-nums}
th{text-align:left;font-weight:600;color:#234d40;background:#eaf0e9}
td,th{padding:5pt 6pt;border-bottom:.6pt solid #becdc4;text-align:right}td:first-child,th:first-child{text-align:left}
a{color:#1f5948;text-underline-offset:2px;text-decoration-thickness:.55pt}
pre{font:9.3pt/1.5 ui-monospace,Menlo,monospace;color:#163e34;padding:8pt 10pt;background:#f0f4ee;border-left:2pt solid #39745f;margin:8pt 0 2pt}footer{margin-top:auto;border-top:.8pt solid #b7c7bd;padding-top:6pt;font-size:8.8pt}
</style></head><body>` +
  pages
    .map(
      (p, i) =>
        "<article><header><span>IntentForge Consistency Cases</span><span>" +
        esc(p.label) +
        "</span></header><main><h1>" +
        esc(p.title) +
        "</h1>" +
        p.blocks.map(htmlBlock).join("") +
        "</main><footer><span>Engineering experiment · 6 December 2026</span><span>" +
        String(i + 1).padStart(2, "0") +
        " / " +
        String(pages.length).padStart(2, "0") +
        "</span></footer></article>",
    )
    .join("") +
  "</body></html>";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ media: "print" });
  const heights = await page.locator("article").evaluateAll((nodes) =>
    nodes.map((n) => ({
      page: n.offsetHeight,
      content:
        n.querySelector("main").getBoundingClientRect().bottom -
        n.getBoundingClientRect().top,
      footer:
        n.querySelector("footer").getBoundingClientRect().bottom -
        n.getBoundingClientRect().top,
    })),
  );
  if (heights.some((h) => h.footer > h.page - 22))
    throw Error("Text overflows the print area: " + JSON.stringify(heights));
  await page.pdf({
    path: output("docs/evidence/IntentForge-Engineering-Experiment.pdf"),
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
    outline: true,
  });
  writeFileSync(output("eval/experiment/REPORT.md"), md);
  console.log("Rendered", pages.length, "pages", heights);
} finally {
  await browser.close();
}
