# Contributor-assisted recovery after 23.1 missed a valid edit

The sealed 240-request study contained 144 valid workshop changes. Revision 23.1 proposed five exactly, leaving 139 valid requests for this separate replay. A simulated contributor supplied the required typed edit and selected the original request or named document identified by the independent answer key.

All **139 of 139** submissions produced a pending draft with the expected operation, original request, editor identity, room revision, and a complete verbatim sentence from the correct source version. All **139 of 139** remained inspectable after reopening the SQLite database, with the accepted workshop and existing registration intact.

| Valid request missed by the interpreter | Submitted | Correct pending draft with pinned sentence |
| --- | ---: | ---: |
| Capacity | 24 | 24 |
| Expense | 24 | 24 |
| Optional dropdown | 24 | 24 |
| Free-place allocation | 23 | 23 |
| Ticket price | 24 | 24 |
| Workshop title | 20 | 20 |

Each test creates a separate file-backed room, approves an example field, and registers a fictional attendee at $25 with a saved answer. A second session joins as an editor. The script supplies the expected typed operation and selects a full sentence containing the answer key’s evidence term. The room handles the submission through its normal HTTP request handler. For a document citation, the test then edits the document before closing the database. After reopening, it checks the draft’s original citation and version, the accepted settings, decisions and approvals, and the attendee’s original quote and answer. Inference is disabled throughout.

The exercise measures whether a knowledgeable contributor can stage the correct source-linked edit. It supplies the intended operation and citation to the contributor. It does not measure whether people discover the editor or make the correct choice, the independent quality of the model, or the outcome of approving these 139 drafts. Every cited sentence contains an answer-key evidence term. Some dropdown terms name the field; proving the entire option list by that sentence alone was outside this check.

From the research checkout with Node 24 and Git, run:

```sh
node eval/structured-recovery-240/replay.mjs --verify
```

The replay checks the frozen input hashes, all 720 completed automatic observations, and the exact candidate commit `0adb2e01afac480f778a78c1ded131b4a25e949d`. It recreates a fresh database for every missed request and compares the resulting casewise JSON byte for byte with `results.json`. To write a separate result, supply `--output /path/to/new-results.json` in place of `--verify`. The script requires the committed Git source objects and uses the bundled SQLite implementation in Node 24.
