# Standing and time-limited workshop settings

The workshop stores one ticket price, expense total, capacity, and complimentary allocation at a time. A contributor can decide to change any of them. A request to charge $37 **on Mondays** would require a schedule. Simply saving $37 would change every new paid quote.

A local HTTP/SQLite check found that the frozen candidate 22 stored three such unconditional drafts. Revision 22.1 checks a proposed setting’s applicable period before saving the draft. It checks both the original request and its cited documents. The check distinguishes the date a decision was signed from an effective date, a recurring schedule, or a limit that will expire. Accepted workshop configuration and quoted registrations remain under the room’s usual explicit approval rules.

## Evidence for the correction

Five synthetic requests were submitted in an ordinary room for each revision. Each request was retried under its original idempotency key. If a revision called the provider, it received the same fixed clarification. New model calls were zero.

| Revision | Time-limited requests stored as standing edits | Standing controls producing drafts | Fixed provider replies |
| --- | ---: | ---: | ---: |
| Shipped 18.1 | 0/3 | 0/2 | 5 |
| Historical 21.3 | 0/3 | 1/2 | 4 |
| Withheld 22 | 3/3 | 2/2 | 0 |
| Corrective 22.1 | 0/3 | 2/2 | 0 |

The three limits specified a price in March, a price on Mondays, and a capacity through February. The accepted room specification remained unchanged in all 20 observations. The tested setting scope is bounded. This diagnostic cannot establish correct interpretation of arbitrary wording. [Exact requests and saved operations](./calendar.json)

The amendment occurred before any of the 720 planned confirmation generations were dispatched. It preserved the independent 22 commit and its previous evidence. The calendar diagnostic is a development finding. Its cases and fixes cannot count as fresh evaluation.

## Archived interpretation results

The original 600 disclosed requests include 360 actionable edits. The replay verifies the original study arms against their recorded typed outputs, codes, physical attempt numbers and complete native request bodies. Each later revision sees the archived response only for an exactly matching invocation. These results are retrospective. The 12 additional valid edits relative to 21.3 were deterministically grounded assignments, consisting of six direct expense totals, three direct prices, two document prices and one complimentary allocation.

| Revision | Exact actionable edits | Incorrect drafts | All exact outcomes |
| --- | ---: | ---: | ---: |
| 18.1 | 33/360 | 19 | 117/600 |
| 21.2 | 39/360 | 13 | 132/600 |
| 21.3 | 46/360 | 0 | 148/600 |
| 22 | 58/360 | 0 | 160/600 |
| 22.1 | 58/360 | 0 | 160/600 |

Of the 360 actionable edits, 302 still lacked an exact proposal in 22.1. On the seven preceding corpora, 22.1 preserved 22’s 695 exact outcomes across 2,160 requests. It introduced zero new wrong drafts and lost zero exact outcomes against each of 18.1, 21.3 and 22. The separate 660-case and 72-case pricing archives also had no new wrong drafts or losses against those three revisions. [All 600 outcomes and citations](./casewise.ndjson) · [Independent summary](./summary.json) · [Source-locked preservation checks](./historical.json)

## Reproduce locally from the research checkout

Use Node 24 and Python 3. The following commands write no hosted state and use no model credentials. Set `REVIEW` to the repository-relative directory containing this file.

```sh
REVIEW=eval/interpreter-remediation-22-1
node "$REVIEW/calendar.mjs" .
node --test tests/server-setting-proof.test.ts tests/server-setting-applicability.test.ts
python3 -B "$REVIEW/check.py"
for baseline in 18.1 21.3 22
do
  python3 -B "$REVIEW/earlier.py" --baseline "$baseline"
done
python3 -B "$REVIEW/archive.py"
```

The first command recreates the 20 SQLite observations and compares them to the saved rows. The tests exercise all four numeric fields, cited versus unrelated records, issue dates, effective dates, recurrence, expiry, prior values and exact source citations. The three Python commands independently grade or compare archived outputs using the original study rubrics. The confirmation study’s prospective report, if subsequently completed, is separate from this evidence.

From a full clone, `python3 -B eval/interpreter-remediation-22-1/verify-frozen.py` runs the historical comparisons above against the exact Git source that entered the 720-request study. It works even after the application code changes.
