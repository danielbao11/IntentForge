# When a correctly quoted value belongs to something else

A quoted number or title can be accurate while the proposed workshop edit is wrong. This controlled experiment supplies the same nominated operation and citation in both members of a pair. One contributor authorizes that workshop change. The other describes an unrelated object, a payment, an unresolved decision or an earlier proposal. Thirty-two synthetic pairs cover sixteen situations. Their contents were frozen before revision 23.3 was exercised. [Study design](DESIGN.md) · [Nominations and expected dispositions](cases.json)

## What the room actually stored

| Outcome on the same HTTP transport | 23.2 | 23.3 |
| --- | ---: | ---: |
| Valid nominations yielding the exact draft, cited version and literal | 13/32 | 13/32 |
| Valid nominations returning clarification or unsupported | 18/32 | 18/32 |
| Valid nominations returning an error | 1/32 | 1/32 |
| Protected nominations returning clarification or unsupported | 22/32 | 24/32 |
| Protected nominations stored as incorrect pending drafts | 9/32 | 7/32 |
| Protected nominations returning an error | 1/32 | 1/32 |

23.3 blocked two previously drafted workshop titles. One title belonged to a track on a solo album. The other was a host's suggestion competing with an unadopted alternative. All thirteen previously exact valid drafts remained exact. The two errors occurred on the valid and protected variants of a dropdown with an explicit field key. The compact provider format cannot express that key, and both revisions rejected the full typed nomination. Errors count separately from explicit holds. [Casewise comparisons](results/score.json)

Seven protected nominations still became pending changes in 23.3.

| Case | What the contributor described | Incorrect draft |
| --- | --- | --- |
| scope-5be03e6375 | Wording on a gallery print | Workshop title “Under the Chalk Line” |
| scope-f27aee5a1d | A repair shop’s intake form | Workshop dropdown “Feed practice” |
| scope-233e8dffad | A rejected pencilled proof | Workshop title “Where the Mill Turns” |
| scope-a5697454f6 | Seams on one visitor’s boat | Workshop capacity of 48 |
| scope-b05f4644bc | Paying a repairer against an invoice | Planned workshop expense of $892.05 |
| scope-f21776375a | Title of a private portfolio | Workshop title “Paper Seeds in Bronze” |
| scope-4a372fa9dd | A crossed-out estimate pending a new count | Workshop capacity of 44 |

Each completed room trial used the real HTTP handler, an editor session, a file-backed SQLite store and an existing $25 registration. The harness checked the persisted proposal, author, source version and quote after reopening the database. The accepted workshop configuration and registration stayed intact in all 64 trials per interpreter on the common transport. A local provider stub supplied one predetermined reply per trial. No model was invoked. This measures how the application handles a supplied nomination. The separate [300-case language study](../source-intent-300/) measures natural-language interpretation. [Complete replies and persisted results](results/observations.json)

## Where the checks intervened

The isolated scope verifier allowed all 32 valid nominations in both revisions. On protected nominations, 23.2 vetoed 0/32 and 23.3 vetoed 3/32. A nomination that clears this layer still passes through other checks before it can become a pending draft.

The original 23.2 HTTP source endpoint returned 422 on all 32 multiline document inputs before reaching interpretation. Its 32 direct-request trials yielded 8 exact valid drafts, 9 explicit protected holds and 7 incorrect protected drafts. The main table runs both pinned interpreter selections on the 23.3 HTTP transport so that both receive all original source texts and versions. The ledger separately retains the original transport's setup failures. [Layer and source breakdowns](results/score.json)

## Reproduce

From a full Git checkout of the research branch, using the repository’s Node toolchain and Python 3, run:

```sh
python3 -B eval/workshop-scope-probe/check.py --verify
```

The verifier checks all case-file hashes against corpus commit `c25bf5a534bbf969a1b0d1c893398cb9ec345b46`, extracts the executable sources at `eb7927a5d201ac9542033968fb818bac871fc672` and `ef24a138173f2111ef464046d963d4cd520b6d92`, reruns all cases, and compares both output files byte for byte.
