# Build the release evaluation PDF

The first four pages come from the archived release-candidate PDF. Page 5 scores the four recorded hosted trials in `eval/results/hosted-language-2026-12-02.ndjson` and uses the original report’s browser stylesheet. Its application smoke measurement comes from `docs/HOSTED_VERIFICATION.md`. Page 6 records the separate application checks across model protocol revisions and identifies the application source tested. To audit that observation, consult the dated QA section in `docs/HOSTED_VERIFICATION.md`. The build verifies the archived PDF and trial file against their release SHA-256 hashes before it renders. It makes no model calls.

Use Node 24 and the repository’s lockfile dependencies. The optional report tools are an installed Chromium browser and Python 3 with `pypdf` (tested with 6.21.4). The default launcher uses Playwright’s Chromium. With an existing Google Chrome installation, set `CHROME_CHANNEL=chrome`. Set `PYTHON` to the path of a Python interpreter containing pypdf if it differs from `python3`.

From the repository root, run:

```sh
node eval/language.mjs eval/results/hosted-language-2026-12-02.ndjson
node eval/publication/release-report.mjs
```

The resulting file is `docs/evidence/IntentForge-Evaluation-v1.0.pdf`. The report keeps the pagination of the four historical pages. Pages 5 and 6 identify the frozen model comparison and subsequent operational checks. Browser versions, installed system fonts and PDF metadata can affect output bytes.
