# Saving contributor-selected evidence on the 378 missed requests

The automatic interpreter produced the exact authorized draft for 54 of 432 supported requests in the 720-case comparison. This follow-up took the other 378 and supplied each correct operation and source through the structured editor. All 378 became pending drafts in both versions of the room service. The reviewed editor also saved the selected sentence from the correct source version on all 378. [Automatic study and its release decision](../interpreter-transfer-720/RESULTS.md)

| Contributor-operated workflow | Requests tested | Exact pending draft | Exact selected sentence and source version |
| --- | ---: | ---: | ---: |
| Earlier generic editor | 378 | 378 | 0 |
| Reviewed generic editor with citation selection | 378 | 378 | 378 |
| Earlier price chooser, price requests only¹ | 122 | 103 | 94 |

The existing generic editor already preserved the typed operation, original request, attribution and linked sources. The change preserves the contributor's choice of a specific passage. Of the 378 reviewed selections, 185 pointed into the original request and 193 into a named document. The cases comprised 122 prices, 86 expenses, 59 capacities, 48 optional fields, 33 titles and 30 free-place allocations. [Earlier editor receipts](previous.json) · [Reviewed editor receipts](reviewed.json)

¹ The prior price chooser received the exact printed amount from the authorized source. In 103 cases it offered that literal and saved the correct cents with a passage in the correct version. In nine of those, the passage differed from the independently selected whole sentence. For 19 cases, no option matched the complete literal and cents. Sixteen of these amounts were spelled out. Three used a number followed by “dollars even”; a separate inspection found that the chooser offered the right cents for a shorter phrase in those three. An actual submission with the shorter phrase was outside this audit. [Price submissions](legacy-price.json) · [Alternate option inspection](price-coverage.json)

## What the audit measures

The frozen answers supply the desired typed operation and authorized source. A selector takes the last complete sentence or line in that source containing the full expected term, keeping decimal points inside amounts. This rule makes the chosen span reproducible when an earlier sentence has the same value. For an optional field the operation also supplies its ID, label, optional status and ordered choices. The selected passage can require surrounding text to establish why the change is authorized.

Each case and arm runs through the regular HTTP request handler and a separate file-backed SQLite database. An owner approves an experience question and registers a fictional attendee at $25 with the answer “Advanced.” A separately invited editor submits the structured request. The test advances a named source to a later revision after submission, closes and reopens storage, then checks the saved operation, author, pending status, reviewed head, exact passage and historical source version. It checks that the prior quote, field answer, accepted configuration, earlier decisions and earlier proposals survived. All **878/878** database runs preserved these records. The script applied only the setup proposal. All measured drafts remained pending.

The 378 come from a disclosed synthetic evaluation. The exercise measures the server's ability to store an explicitly supplied answer. It did not measure whether a person can find that answer, usability, model interpretation, or automatic recovery. The original 720 scores and deployment decision stand. The price-picker row uses the earlier research snapshot's dedicated workflow and deliberately requires the full printed literal.

## Reproduce

From this directory in a full clone of the research branch, with Node 24 and Git:

```sh
node audit.mjs --verify
node price-coverage.mjs --verify
```

The verifier accepts `--repo /path/to/IntentForge` for a separate checkout. It loads the corpus from Git commit `7070d923f7283efddef9756eb6c08bdb3b4cf4d3`, then verifies the saved study score against SHA-256 `0106964601d79d01fc5caec11ef09f8ba7241ac39d4ddf97fd5be4edb8a3ed67` before selecting every supported candidate miss. The two authorities are pinned to Git commits `d58dc0b5ad09831a5e36a453306911dd85b9098a` and `a1fd20d777222984335cd10ec86714264b7e6e9e`. Every runtime file has a recorded checksum. Verification reopens every room, recomputes the normalized per-case receipts, and compares the originals byte for byte. The test uses Node's built-in SQLite, without a hosted model or API key. [Room audit](audit.mjs) · [Price-option check](price-coverage.mjs)
