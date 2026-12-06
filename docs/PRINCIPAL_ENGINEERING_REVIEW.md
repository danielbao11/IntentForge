# Principal engineering review

This document records the first review and its measurements. The follow-up examined commit `1420791` and reproduced additional failures. [Second review and current local results](SECOND_ENGINEERING_REVIEW.md)

**December 5, 2026.** The highest-impact defect was a duplicate booking after a perfectly ordinary retry. The server correctly deduplicated matching commands, but the browser turned a lost $25 receipt into a new $27 command after the organizer changed the price. Two other defects made the decision record misleading even when the arithmetic was right.

The comparison point is public v1.0.2, commit `659b2f7c023e7c2edc37e796b84fbc74f9ca0969`. Findings below concern the local revised source. The release video, hosted measurements and published evaluation describe their original builds. This was an automated engineering review against the final build contracts, with fictional participants, isolated browsers, temporary SQLite files and local workerd.

## Severity-ranked findings

High means a normal workflow could duplicate a business record or show false evidence to a decision maker. Medium means a supported workflow could stall, report a misleading outcome or require manual recovery. The cases marked “during repair” were caught before this revision shipped.

| Severity and defect | Reproduction and root cause | Change and observed result |
| --- | --- | --- |
| **High · A retry booked a second place** | Drop the response after a $25 registration commits. A separate organizer accepts $27. Reload the attendee tab and retry. The original client rebuilt the body from the new head, selected a different idempotency key and created two rows. | The tab retains the exact submitted terms, answers and key until delivery is resolved. The same sequence now returns one row at $25. Dropping the request before commit instead forces an explicit review of $27. A previous-release key can recover a committed booking by matching both the stored key and the digest of its reconstructed original command. |
| **High · An organizer’s alternative changed a contributor’s apparent request** | Select the $700 expense alternative. The receipt used the synthetic ID `leo-cost-alternative` and replaced Leo’s submitted $750. Reviewing the alternative changed the individual explanation. | The candidate retains each original request and represents the organizer’s choice separately. The individual comparisons still show +$50 and +$50. The combined $700 alternative breaks even. The normalized choice participates in the approval hash and portable replay. |
| **High · An accepted rule cited a later document** | Amend the brief from v1 to v2 and make a fresh proposal. The budget rule was adopted from v1, but the prior witness cited v2 because it looked up the current document. | Resolve the version from the adoption revision and source history. The fresh proposal watches v2 for staleness. Its witness, approval receipt and export cite v1 for the accepted rule. A missing adoption record blocks review. Previously issued receipts retain their original contents. |
| **Medium · Restore misreported the currently accepted plan** | Approve $27 and preview restoring revision 1. The “accepted” column said +$150 when the current plan had +$6. The historical configuration had been passed to the checker as its starting point. | Compare the accepted spec with a separately identified historical revision. The recovered witness reads +$6 → +$150, identifies free allocation, expense and price, and names the restore proposal. Applying a restoration still preserves registration records. |
| **Medium · A successful registration could appear to fail** | Allow the registration POST to succeed, then fail only the following snapshot GET. The browser withheld success until both succeeded. | Show the authoritative receipt immediately and refresh the records view independently. The receipt remained visible after a simulated 503 and the records view recovered. |
| **Medium · An interrupted interpretation could remain pending indefinitely** | Stop the handler after committing its draft, reopen the SQLite file and advance the clock. The draft still said “interpreting.” A duplicate request for a live draft returned HTTP 200. A quiet socket sent nothing to prompt recovery. | In-flight duplicates return 202 and the same ID. After two minutes, authenticated room activity settles an abandoned version once. A hosted client checks every 30 seconds while a request is pending. A late output produces evidence with zero executable edits. Reopen, duplicate and delayed-response tests checked reservation and dispatch counts. |
| **Medium · Small numeric requests failed after form growth** | Accept six optional fields, then request twelve free places. Serializing every option exhausted the input budget. The legitimate numeric request returned 422 before interpretation. | For recognized standalone numeric requests that exceed preflight with the full form, send the scalar settings and field count. Keep the full form, source selections and original request in the frozen draft. The same case now produces a pending typed edit with one synthetic reserved attempt. Other oversized inputs still fail preflight. |
| **Medium · Pending attendee details survived loss of room access (during repair)** | The first delivery fix retained the name, answers and quote after a 410 on initial load, a 401 on replay or an offline expiry, including expiry during an interrupted invitation. | Discard pending data and credentials on terminal authenticated reads and the room deadline. Timers and resume checks cover loss of connectivity. Tests inspected tab storage after all four transitions. |
| **Medium · Recovery could fill the last bytes of a room (during repair)** | At the 900,000-byte snapshot limit, adding a verbose interruption record caused an authenticated read to return 429. Growing the cursor from three to four digits could likewise make terminal bookkeeping fail. | A compact interruption record fits in place of a pending draft. The bounded snapshot accounts for cursor growth. Late attempt details are stored in the ordered event ledger. The full-size recovery test crossed sequence 999 → 1,000, recovered the original receipt and kept the accepted revision. An on-time result that exceeded the remaining space previously lost its completion receipt. It now returns the same 429, proposal ID and event evidence on retry, with zero executable operations. |
| **Medium · An export advertised the wrong replay contract (during repair)** | The released CLI tried to open a new source-pinned document labeled v2 and rejected the additional budget-rule fields. | Source pins, organizer alternatives and restoration now use v3 and checker contract workshop/1.1.0. Earlier fixtures still replay with workshop/1.0.0. Ran both historical v1 fixtures, three v2 exports made by the original API, and three v3 exports made by the revised API. |

The original retry, approval, permissions and field-history tests remain in the suite. A real browser was necessary for the duplicate-booking reproduction because its error arose before the request reached SQLite. [Browser delivery tests](../tests/browser-delivery.mjs) · [Authority tests](../tests/server-authority.test.ts) · [Recovery tests](../tests/server-interpretation-recovery.test.ts) · [Engine and replay tests](../packages/semantic-engine/engine.test.mjs) · [Interpretation tests](../tests/server-ai.test.ts)

## Two decisions, calculated independently

| State at full capacity | Ticket revenue | Expense | Balance |
| --- | ---: | ---: | ---: |
| Accepted workshop, 32 paid places at $25 | $800 | $650 | +$150 |
| Maya alone, 28 paid places at $25 | $700 | $650 | +$50 |
| Leo alone, 32 paid places at $25 | $800 | $750 | +$50 |
| Both original requests, 28 paid places at $25 | $700 | $750 | **−$50** |
| Explicit replacement, 28 paid places at $27 | $756 | $750 | **+$6** |
| Four existing $25 quotes and 24 future $27 tickets | $748 | $750 | **−$2** |

Independent browser sessions reproduced the two shortfalls. A separate run through the actual HTTP endpoints on local workerd created two editor sessions, verified their proposal authors, submitted four $25 registrations and received HTTP 409 for the old approval. In the last row the old approval failed, the accepted head stayed in place, and the four $25 quotes remained intact. In a separate room, accepting an optional experience dropdown and registering an attendee persisted “Advanced.” Restoring the earlier form kept that answer visible on the historical record. The earlier attendee’s record retained its absent answer. [End-to-end workflows](../tests/browser.mjs)

## Other invariants exercised

- **Simultaneous writes.** Four synchronized races used real independent connections to file-backed WAL SQLite. Each final-seat race yielded one confirmation and one waitlist entry in the requested tier. Each competing-approval race returned one 200 and one 409. Retrying returned the original receipts. Reopening recovered the accepted head and ordered events. Paid and free races also run in the permanent suite. [Racing clients](../tests/sqlite-race.ts) · [Authority integration](../tests/server-authority.test.ts)
- **Discussion, revisions and roles.** Independent editor sessions submitted requests at the same base. Objections retained the editor identity and kept head 1 until explicit owner acceptance advanced it to 2. A viewer could read. Revoked and wrong-room grants failed authorization. A stale proposal required fresh review. A later clarification could supersede its parent, while an obsolete response could not reopen it. An objection is recorded for human resolution and carries no automatic veto. [Room tests](../tests/server-authority.test.ts) · [Versioned interpretation](../tests/server-ai.test.ts)
- **Model containment and quota.** Inspected the public room handler, internal coordinator, fixed model binding and bounded response parser. The server chooses the actor, validates typed changes and quoted source membership, and performs approvals in a separate transaction. Existing contract tests cover rejected output and malformed edits. Each physical attempt reserves separately, including repair. A timed-out dispatch retains its reservation. The checked-in Worker has no AI binding. The live configuration requires a separate operator selection. [Binding](../worker/index.ts) · [Input limits](../worker/model-input.ts) · [Budget transactions](../server/store.ts) · [Frozen collection tests](../tests/server-frozen.test.ts)
- **Replay, process loss and storage.** Tested pre-commit rollback, post-commit response loss, restart on an actual SQLite file, stale evidence, scoped retries and frozen receipt recovery. Local workerd created a SQLite Durable Object, persisted a $25 registration, delivered an authenticated WebSocket notification and replayed the matching event sequence. The silent-socket timeout case used a simulated transport. [Worker smoke](../tests/server-worker-smoke.mjs) · [Room API](../server/api.md)

## Measured coverage

The final local run passed **84/84 deterministic and integration tests** and **23/23 Chromium workflows** with zero uncaught page exceptions. Lint, strict TypeScript, the production build and the Worker bundle dry run passed. The integrated run used Node 24.1.0 and Chromium 151.0.7922.34 on macOS arm64. The supplemental file-backed races also ran on Node 24.22.1.

The unmodified frozen benchmark completed 426/426 synthetic cases per arm. The structural baseline accepted 103/313 invalid cases. The full checker accepted 0/313 invalid cases and all 113/113 valid cases. Candidate-only approval honored 8/8 obsolete approvals. Exact evidence binding honored 0/8. Four generated schedules reopened eight rooms, and eight injected interpretation checks passed. [Manifest and seeds](../eval/cases/) · [Independent benchmark oracle](../eval/oracle.mjs)

A separate seat-by-seat sweep covered 720 configurations, including 480 deficits and 1,164 offered resolutions. It summed each existing quote, filled unsold paid places individually, and independently searched for the smallest whole-dollar price or largest viable free allocation. The sweep verified both revenue and each offered alternative, including the original individual results retained after resolution. [Reproducible seat sweep](../eval/quoted-seat-sweep.mjs)

## Engineering judgment and limits

- React and the room authority share a pure TypeScript checker. Source adoption now has a single resolver for browser and server. SQLite serializes room acceptance and writes its event and retry receipt in the same transaction. Provider work happens outside that transaction. The repairs introduced no dependencies or database migration. [Shared source resolver](../packages/semantic-engine/rule-source.ts) · [Server review](../server/review.ts)
- Room writes still serialize the bounded snapshot. The concurrency measurements cover small workshop rooms. They do not establish sustained throughput, multi-region failover, or a production latency distribution. One quiet, closed room may retain an interrupted draft until the next authenticated activity or room expiry.
- A valid citation establishes that the quoted text exists. Whether that text justifies the proposed edit still needs human judgment. Re-scoring the published frozen language sample yielded 3 valid responses and 2 correct outcomes in 8 attempted trials out of 56 scheduled. The revised compact profile has synthetic coverage only. [Archived trial records and scoring](../eval/LIVE.md)
- The app reserves up to 30 physical attempts and 6,000 estimated neurons daily, with additional room and session limits. Provider billing is account-wide. A timed-out call can finish upstream and remains reserved. The audit made zero hosted model calls, deployments or billing changes. Current Cloudflare documentation places usage above the free allocation behind a Paid upgrade. This run did not inspect the account’s current plan or invoice. [Official Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Durable Objects Free limits](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- Current receipts preserve corrected attribution. A historical export reproduces the comparison actually issued, including its historical limitations. Affected outstanding approvals require a fresh review. An uncommitted booking begun in the previous release stored only an opaque key. Its unsent name and answers cannot be recovered when the page has been lost. A suspended browser tab clears expired local data when its JavaScript resumes.
- This audit exercised the revised build locally. The hosted deployment and independent human usability exercise remain separate verification steps. [Hosted release record](HOSTED_VERIFICATION.md) · [Human usability protocol](design/usability.md)

## Reproduce

Use Node 24, the checked-in lockfile and Chromium for Playwright. The browser script starts a loopback server and creates fresh isolated sessions. The Worker smoke requires a second terminal.

```sh
npm ci
npm run lint
npm run check
npm run build
npm test
npm run eval
node eval/quoted-seat-sweep.mjs
npm run replay
node eval/replay.mjs eval/counterexamples/different-numbers.json
node eval/language.mjs eval/results/hosted-language-through-2026-12-05.ndjson
npx playwright install chromium
npm run test:browser
npm run worker:check
npm run worker:local -- --port 8796
# In the second terminal
node tests/server-worker-smoke.mjs
```
