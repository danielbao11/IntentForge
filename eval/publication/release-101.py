"""Rebuild the 1.0.1 report from the workshop’s recorded checks."""
import argparse
import hashlib
import json
import subprocess
import reportlab
from pathlib import Path
from tempfile import TemporaryDirectory

from pypdf import PdfReader, PdfWriter
from pypdf.constants import PageLabelStyle
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Paragraph

root = Path(__file__).resolve().parents[2]
evidence = root / "docs" / "evidence"
archive = evidence / "IntentForge-Evaluation-v1.0.pdf"
trials = root / "eval/results/hosted-language-through-2026-12-05.ndjson"
receipt = evidence / "2026-12-04-decision-source-hosted.json"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output", nargs="?", type=Path, default=evidence / "IntentForge-Evaluation-v1.0.1.pdf")
args = parser.parse_args()
if archive.resolve() == args.output.resolve():
    raise ValueError("Choose an output separate from the six-page report.")


def require_digest(path, expected):
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError(f"The frozen publication input changed: {path.name}")


require_digest(archive, "eb039fa2ee774c856dbc53f3348ca8c0521644836b9deac4537ccc018d6f2b5e")
require_digest(trials, "57735aea2052d160d264fdfbb6ef3489158abae892655afaf0f1378c2294abb3")
require_digest(receipt, "581a7cb2547e564567666a9acd6e7629eb0e38c37b5ef012f6e8391198e61a27")
scores = json.loads(subprocess.check_output(["node", str(root / "eval/language.mjs"), str(trials)]))
assert scores["promptRevision"] == "workshop-interpreter/2" and scores["synthetic"]
assert scores["model"] == "@cf/meta/llama-3.3-70b-instruct-fp8-fast"


def metric(key):
    return sum(arm[key] for arm in scores["arms"])


attempted, valid, matched = (metric(k) for k in ("attemptedCases", "completed", "correct"))
assert metric("scheduled") == 56 and attempted == 8
smoke = json.loads(receipt.read_text())
assert smoke["mode"] == "hosted" and smoke["passed"] and smoke["blockedInferenceRequests"] == 0
checked = "The public workshop also passed the source-history workflow in a fresh browser session."
# The cover cites the recorded revision and links to its program and data package.
recorded_commit = "e83e758c3a07f7f4c8a1e80977430ac0f3ba683f"
package_path = "/releases/download/v1.0.2/IntentForge-source-e83e758c3a07.zip"
# Use the original typefaces where available. ReportLab ships Vera for other systems.
original_fonts = Path("/System/Library/Fonts/Supplemental")
fallback_fonts = Path(reportlab.__file__).parent / "fonts"
font_files = (("Report", "Arial.ttf", "Vera.ttf"),
              ("Report-Bold", "Arial Bold.ttf", "VeraBd.ttf"),
              ("Display", "Georgia.ttf", "Vera.ttf"))
for name, preferred, fallback in font_files:
    chosen = original_fonts / preferred
    pdfmetrics.registerFont(TTFont(name, str(chosen if chosen.exists() else fallback_fonts / fallback)))
pdfmetrics.registerFontFamily("Report", normal="Report", bold="Report-Bold")
ink, muted, blue, line, wash = [HexColor(x) for x in ("#18242E", "#455563", "#244F79", "#CED6DD", "#F0F3F5")]
margin, right = 47, 565
width = right - margin
repo = "https://github.com/danielbao11/IntentForge"

with TemporaryDirectory() as tmp:
    cover = Path(tmp) / "cover.pdf"
    c = Canvas(str(cover), pagesize=letter, invariant=True)
    def txt(x, y, s, font="Report", size=10.5, color=ink, align="left"):
        c.setFillColor(color)
        c.setFont(font, size)
        if align == "right":
            c.drawRightString(x, y, s)
        else:
            c.drawString(x, y, s)
    def rule(y, color=line, weight=0.6):
        c.setStrokeColor(color)
        c.setLineWidth(weight)
        c.line(margin, y, right, y)
    def para(top, s, size=10.7, leading=15, color=ink):
        p = Paragraph(s, ParagraphStyle("body", fontName="Report", fontSize=size, leading=leading, textColor=color))
        _, h = p.wrap(width, 800)
        p.drawOn(c, margin, top - h)
        return top - h
    def section(top, s):
        txt(margin, top - 14, s, "Report-Bold", 14.2)
        return top - 24

    txt(margin, 744, "IntentForge", "Report-Bold", 10, blue)
    txt(right, 744, "Consistency Cases   /   December 4, 2026 (Pacific)", "Report-Bold", 9, muted, "right")
    rule(732, blue, 1.5)
    txt(margin, 694, "Which source authorized the decision?", "Display", 26.5)
    y = para(678, "An organizer set the ticket price at $27, then rewrote the workshop brief. On reloading the room, the original $25 decision still opened the wording that authorized it. The $27 decision opened the organizer’s replacement rationale.")
    y = para(y - 8, f"Earlier versions could show the newest brief from an accepted decision. The fix resolves the citation at the revision that adopted the decision. <b>60/60 automated tests</b> and <b>8/8 browser workflows</b> passed on the updated application. {checked}")

    y = section(y - 17, "One corpus, two acceptance policies")
    y = para(y, "Both arms evaluated 426 synthetic candidate changes against the same independent oracle. The structural baseline checked permissions, versions, seat allocation and patch validity. The full engine also enforced the two accepted business decisions.")
    y -= 10
    c.setFillColor(wash)
    c.rect(margin, y - 21, width, 21, fill=1, stroke=0)
    txt(margin + 7, y - 14, "Accepted outcomes", "Report-Bold", 9, muted)
    txt(424, y - 14, "Structural baseline", "Report-Bold", 9, muted, "right")
    txt(right - 7, y - 14, "Full engine", "Report-Bold", 9, muted, "right")
    for name, before, after in (("Unsafe changes accepted", "103 / 313", "0 / 313"), ("Valid changes completed", "113 / 113", "113 / 113")):
        y -= 22
        txt(margin + 7, y - 14, name, size=10)
        txt(424, y - 14, before, size=10, align="right")
        txt(right - 7, y - 14, after, "Report-Bold", 10, align="right")
        rule(y - 21)
    y = para(y - 31, "When bookings changed after review, a candidate-only approval honored 8/8 stale approvals. Binding approval to the candidate and its evidence rejected all 8/8.")

    y = section(y - 15, "What the live model returned")
    y = para(y, f"The frozen v2 comparison ran <b>{attempted}/56</b> scheduled trials pairing a request with an input condition. Of those {attempted}, <b>{valid}</b> produced valid outputs and <b>{matched}</b> matched the expected interpretation. The model appropriately requested clarification in {metric('correctClarifications')}/{metric('clarificationDenominator')} cases and supplied the expected source reference in {metric('correctSource')}/{metric('sourceDenominator')} cases requiring a proposal.")
    new = [r for r in scores["results"] if r["id"] in {"dev-01", "dev-02"}]
    assert len(new) == 4 and all(not r["validOutput"] for r in new)
    latencies = [r["totalLatencyMs"] for r in new]
    usage = [u for r in new for u in r["usage"]]
    assert all(usage)
    y = para(y - 5, f"On December 4 Pacific (December 5 UTC), all four new responses failed validation. The calls took {min(latencies)/1000:.2f}–{max(latencies)/1000:.2f} seconds and used {sum(u['promptTokens'] for u in usage):,} input and {sum(u['outputTokens'] for u in usage):,} output tokens in total. Across both dates there were {metric('physicalAttempts')} physical calls and {metric('repairs')} repairs. The daily cap stopped the next trial before dispatch.", 9.65, 13.5, muted)

    y = section(y - 15, "Read and reproduce the evidence")
    y = para(y, "The six historical pages retain their original numbering. Pages 1–4 document the offline cases, oracle, approval ablation and replay. Page 5 covers the December 2 model trials. Page 6 records a separate v6 app check in which two editors submitted two source-backed requests and both passed.", 9.9, 13.8)
    y = para(y - 5, "With Node 24, run <b>npm ci</b>, <b>npm test</b> and <b>npm run eval</b> from the project root. The source package contains the measured program and synthetic fixtures. Human usability and general model accuracy remain unmeasured.", 9.65, 13.7, muted)
    links = [("Program and data " + recorded_commit[:7], package_path),
             ("Eight trial records", "/blob/v1.0.1/eval/results/hosted-language-through-2026-12-05.ndjson"),
             ("Scoring and methods", "/blob/main/eval/LIVE.md"),
             ("Hosted verification", "/blob/main/docs/HOSTED_VERIFICATION.md")]
    x = margin
    for title, suffix in links:
        w = pdfmetrics.stringWidth(title, "Report", 9.5)
        txt(x, y - 17, title, size=9.5, color=blue)
        c.setStrokeColor(blue)
        c.setLineWidth(.45)
        c.line(x, y - 19, x + w, y - 19)
        c.linkURL(repo + suffix, (x, y - 22, x + w, y - 5), thickness=0)
        x += w + 23
    assert x - 23 < right
    assert y - 25 > 45, f"Summary overflow: bottom {y-25}"
    rule(41)
    txt(margin, 27, "IntentForge Consistency Cases", size=8.4, color=muted)
    txt(right, 27, "Release update   /   v1.0.1", size=8.4, color=muted, align="right")
    c.save()
    w = PdfWriter()
    w.append(str(cover))
    w.append(str(archive), import_outline=False)
    for i, title in enumerate(("Release v1.0.1 findings", "The funding gap", "Approval under changed bookings", "Recovery and replay", "Methods and limits", "December 2 interpretation trials", "Historical workshop application checks")):
        w.add_outline_item(title, i)
    w.set_page_label(0, 0, prefix="Update")
    w.set_page_label(1, 6, style=PageLabelStyle.DECIMAL, start=1)
    w.metadata = {"/Title": "IntentForge Consistency Cases | Release v1.0.1", "/Subject": "Updated measured results and six historical evaluation pages"}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    w.write(str(args.output))
    out = PdfReader(args.output)
    old = PdfReader(archive)
    assert len(out.pages) == 7
    assert all(a.extract_text() == b.extract_text() for a, b in zip(out.pages[1:], old.pages))
    assert len(out.pages[0].get("/Annots", [])) == len(links)
