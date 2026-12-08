# Recovering a workshop request with its original source

The automatic 23.2 comparison left 168 of 180 valid requests without an exact draft. This separate exercise gives an editor the intended operation and the sentence they select as evidence. It submits through the structured proposal endpoint with inference disabled. Each request gets its own SQLite database.

| Measured on the same 168 requests | Original room | Room accepting multiline sources |
| --- | ---: | ---: |
| Exact pending operation and editor attribution | 81 | 168 |
| Original sentence and source version pinned | 81 | 168 |
| Accepted settings, approvals, existing quote and answer verified after reopening | 81 | 168 |

All 87 original failures returned HTTP 422 while saving a document. The source editor supported pasted paragraphs, but the server’s single-line validator rejected a newline anywhere in the note. The isolated repair accepts ordinary line breaks and tabs inside the original bounded source document. The room still rejects oversized text, empty content and disallowed control characters. Single-line titles retain their original validation. The regression checks that a quoted sentence and the original CRLF, LF and tab survive reopening the database. [Room regression](../../tests/server-source-paragraphs.test.ts)

The original 900 automatic observations and scores remain available. This replay uses the answer key to simulate a contributor selecting the field, value and evidence. It measures whether that operation can be saved with its source. It supplies no independent evidence of automatic interpretation accuracy or human discoverability. [Original result](results.json) · [After the source repair](after-paragraphs.json) · [Fresh automatic comparison](../source-intent-300/RESULTS.md)

From a full checkout with Node 24 and Git, run both original and repaired room versions without credentials.

```sh
node eval/structured-recovery-240/replay.mjs --cohort 300 --verify
node eval/structured-recovery-240/replay.mjs --cohort 300 --source-paragraphs --verify
```
