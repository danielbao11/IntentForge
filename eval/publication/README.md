# Build the release evaluation PDF

These instructions rebuild the edited public reports from recorded observations. The reports cite revision IDs from the private development history. Download the selected program and data for independent checks from the [source package index](../../docs/SOURCE_REVISIONS.md).

## Release candidate

The four-page release-candidate report describes the original offline benchmark. From the repository root, use the fixture-backed report generator and print the resulting HTML.

```sh
node eval/report.mjs
node eval/publication/candidate-report.mjs /tmp/intentforge-candidate.pdf
```

## Archived release 1.0

The first four pages come from the checked-in release-candidate PDF. Page 5 scores the four recorded hosted trials in `eval/results/hosted-language-2026-12-02.ndjson` and uses the original report’s browser stylesheet. Its application smoke measurement comes from `docs/HOSTED_VERIFICATION.md`. Page 6 records the separate application checks across model protocol revisions and identifies the application source tested. To audit that observation, consult the dated QA section in `docs/HOSTED_VERIFICATION.md`. Before rendering, the build checks the PDF against the SHA-256 of the published edition and the trial file against its original SHA-256. It makes no model calls.

Use Node 24 and the repository’s lockfile dependencies. The optional report tools are an installed Chromium browser and Python 3 with `pypdf` (tested with 6.21.4). The default launcher uses Playwright’s Chromium. With an existing Google Chrome installation, set `CHROME_CHANNEL=chrome`. Set `PYTHON` to the path of a Python interpreter containing pypdf if it differs from `python3`.

From the repository root, run:

```sh
node eval/language.mjs eval/results/hosted-language-2026-12-02.ndjson
node eval/publication/release-report.mjs /tmp/intentforge-v1.0.pdf
```

The report keeps the pagination of the four historical pages. Browser versions, installed system fonts and PDF metadata can affect output bytes. Pass a separate output path, as above, to retain the pinned publication inputs in `docs/evidence`.

## Archived release 1.0.1

The seven-page update adds the recorded eight-trial comparison and the hosted source-history check to the six-page report. Its generator pins the checksums of the published six-page PDF, the original eight observations and the original hosted receipt. With Node 24 and Python 3 containing `pypdf` and `reportlab`, run this command from the repository root.

```sh
python3 eval/publication/release-101.py /tmp/intentforge-v1.0.1.pdf
```

The cover uses Arial and Georgia where installed in the macOS supplemental fonts directory. On other systems, it uses ReportLab’s bundled Vera fonts. The cover cites the recorded private revision and links to its public program and data package.
