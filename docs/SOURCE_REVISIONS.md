# Measured source and data

Each revision below identifies the private development checkout recorded when the files were frozen or the checks ran. The public Git history records release snapshots. The ZIPs collect selected program files, tests, fixtures and machine-readable observations available at each revision. The earliest package contains only the fixture freeze. Documentation, report layouts and media are distributed separately.

Each package includes `REPRODUCTION.md` and `REPRODUCTION-MANIFEST.json`. The manifest identifies included and omitted paths and gives SHA-256 checksums for the included source files. Historical observations retain their recorded commit IDs, dates and results. Run `node verify-source.mjs` in the extracted directory to check the packaged files. For application packages, use Node 24 and follow the local setup in `REPRODUCTION.md`. Run `npm run eval -- --output reproduction-results.json` for a new observation. Outside Git, its `gitRevision` is null. Its source digest covers the packaged files and can differ from the private checkout. Compare the case hashes, expected outcomes and counts.

| Evidence | Recorded revision | Download |
| --- | --- | --- |
| Frozen fixtures and seeds | `f3be026a8e9e` | [Frozen fixtures (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-f3be026a8e9e.zip) |
| Release-candidate benchmark | `2348cfc0c407` | [Program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-2348cfc0c407.zip) |
| Release-candidate program and evidence | `22d1bf13815b` | [Program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-22d1bf13815b.zip) |
| Frozen hosted language trials | `4f3671c10e71` | [Program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-4f3671c10e71.zip) |
| Two-editor workshop check | `3e8d91054ca4` | [Program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-3e8d91054ca4.zip) |
| First application run with revised interpretation | `0384ac101f99` | [Program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-0384ac101f99.zip) |
| JSON-object mode verification | `61d3387253dd` | [Program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-61d3387253dd.zip) |
| Release 1.0 application and hosted checks | `ecdcb98aab3a` | [Program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-ecdcb98aab3a.zip) |
| Release 1.0.1 application and hosted checks | `e83e758c3a07` | [Program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-e83e758c3a07.zip) |
| Release 1.0.2 application and measured comparison | `298d4c465107` | [Program and data (ZIP)](https://github.com/danielbao11/IntentForge/releases/download/v1.0.2/IntentForge-source-298d4c465107.zip) |
