# Contributor-selected evidence on 314 missed workshop requests

A contributor who already knew the intended operation could create a pending structured draft on **314/314** requests in the existing research version. The reviewed change also stored the contributor's selected full sentence, linked to the exact source and version, on **314/314**. Its contribution is preserving that choice through the ordinary structured editor. These are the 314 previously disclosed valid requests missed by interpreter 21.3 in its retrospective replay of the 600-case study. [Original results](../interpreter-remediation-21-3/README.md)

| Workflow through the local room authority | Cases | Exact typed pending draft | Exact independently selected sentence and source version |
| --- | ---: | ---: | ---: |
| Existing generic structured editor | 314 | 314 | 0 |
| Reviewed generic structured editor with a chosen citation | 314 | 314 | 314 |
| Existing price-specific confirmation, applicable price requests only | 118 | 118 | 110 |

The price-specific comparison matters. The existing price chooser already grounded **118/118** of the missed price requests in a passage containing the full correct amount from the intended source and version. In 110 it used exactly the complete sentence independently chosen for this audit. In eight it used a different passage or span containing the same authorized literal. A contributor could already record well-grounded price drafts. The generic editor extends exact passage selection across fields and allows the contributor to choose the particular sentence. Read the [existing generic receipts](previous.json), [reviewed generic receipts](reviewed.json), and [existing price receipts](legacy-price.json).

## What was supplied and checked

This is a known-answer, no-model test of a contributor-operated recovery path on disclosed synthetic cases. An oracle supplies the complete desired edit, including numeric cents or a dropdown's exact ID, label, optional status and ordered choices. The selector independently takes the last complete sentence or line in the authorized source containing the whole literal. For 245 cases the source is the original request; for 69 it is a named document. The numbers below sum to 314.

| Supplied edit | Cases |
| --- | ---: |
| Ticket price | 118 |
| Planned expense | 63 |
| Capacity | 47 |
| Optional registration dropdown | 36 |
| Free places | 30 |
| Title | 20 |

Each case and arm gets a separate file-backed SQLite workshop. The setup uses the normal owner session to approve an optional experience question and creates a real paid registration with a $25 quote and the answer “Advanced.” It creates each case document through the ordinary source endpoint, recreating its specified version count. Earlier document versions have labeled placeholder contents. A separate invited editor submits the structured edit with the actual current head and source versions. Both generic arms receive the same original request, complete operation and linked document set. The former generic editor gets its supported payload; the reviewed editor also gets the explicitly chosen source and sentence. The price-specific arm uses its existing offered monetary literal and its ordinary contributor confirmation control.

For each named-source case the audit then revises that document, closes the database, reopens it, and checks the cited historical version as well as the newer current version. All 746 runs reopened SQLite and retained the earlier registration, ticket quote, field answer, accepted configuration, decisions, revision head and prior proposals. A passing draft also retained the original request, author, role, expected operation, pending status, reviewed head and linked source versions. The submitted edit was never approved or applied as part of this measurement. Dynamic room/attendee identifiers and session secrets are omitted from saved receipts, which retain case IDs, exact selected text, operations and normalized observations.

The old generic payload had no control to select a passage. It still preserved the request text and linked sources. The study exercises the normal HTTP authority against SQLite, without interacting with a rendered browser or measuring whether a person can identify the right answer. A selected sentence can be insufficient to establish intent without surrounding context, especially for a multi-part form field. Correctly storing the supplied operation and quotation is not autonomous interpretation accuracy or independently verified human judgment.

## Reproduce the original receipts

With a full clone of the research branch and Node 24, run from this directory:

```sh
node audit.mjs --verify
```

From a separate directory, pass `--repo /path/to/IntentForge`. The script reads the original corpus and retrospective grades from immutable commit `d58dc0b5ad09831a5e36a453306911dd85b9098a` and validates their SHA-256 hashes. It extracts the complete server and engine for both measured versions from exact public Git objects. Previous and dedicated-price behavior is pinned to that commit; the reviewed generic editor is pinned to `a1fd20d777222984335cd10ec86714264b7e6e9e`. This project runs with the built-in Node SQLite implementation, without package installation, network requests, model calls or deployment. The output records each runtime source file hash and the exact commit. The verifier compares the casewise observations, runtime digests and summaries against all three original receipts.

A separate full, single-branch clone with no working-tree checkout and no shared Git objects reproduced all three receipts byte-for-byte on Node 24.22.1. CI needs the relevant branch history, including both commits, available locally; a shallow checkout of the latest commit alone may omit the old snapshot.
