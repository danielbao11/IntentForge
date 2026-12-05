# Build the release evaluation PDF

These instructions rebuild the edited public reports from recorded observations. The reports cite revision IDs from the private development history. Download the selected program and data for independent checks from the [source package index](../../docs/SOURCE_REVISIONS.md).

## Release candidate

The four-page release-candidate report describes the original offline benchmark. From the repository root, use the fixture-backed report generator and print the resulting HTML.

```sh
node eval/report.mjs
node eval/publication/candidate-report.mjs /tmp/intentforge-candidate.pdf
```
