# Implementation status

Private release candidate, December 2, 2026. The working local application, local Worker emulator, offline proof sheet, recording and evaluation are available. The measured application revision is `2348cfc0c407e2a9a0713eeeac865cd6d4e95a7b`. Evidence and documentation commits follow it. The release tag `v1.0.0-rc.1` identifies the complete reviewer package.

| Gate | Outcome and evidence |
| --- | --- |
| G0 environment | Passed with declared local fallback. Clean install from the lockfile, production build, local SQLite write/read and local Worker storage smoke passed. Wrangler reported an unauthenticated account. Hosted storage and structured-response smoke have zero attempts. |
| G1 kernel | Passed. Frozen fixtures, independent oracle, same-base checks, disjoint composition, typed rule results, alternative search and replayable redacted JSON. |
| G2 runtime | Passed locally. Paid/free allocation, per-tier waitlist, immutable quotes, optional field proposal, old/new registration answers and restore verified. |
| G3 authority | Passed on the tested local paths. Scoped sessions, exact evidence binding, stale approvals, atomic configuration/decision updates, retry after interrupted response, race and ordered replay tests passed. |
| G4 collaboration and AI | Local collaboration passed in separate browser contexts. The workerd socket path also passed locally. Curated and structured edits work. The provider adapter has contract and budget tests. Live provider performance and accuracy remain unmeasured. |
| G5 interface | Actual screenshots at four widths, two composition studies, multiple failure states, visual corrections, keyboard and reflow checks recorded in the design audit. |
| G6 evidence | 33 unit/integration tests; six additional browser workflows. 426 frozen/generated inputs per comparison arm; 8 changed-record approvals, 4 production-handler schedules across 8 reopened rooms and 8 synthetic interpretation protocol checks. All live-language counts remain zero. |
| G7 release | Private GitHub repository, fresh clone/browser, captioned 93-second recording, portable results and private walkthrough prepared. Public hosting, provider dashboard verification, a real structured model response and owner learning exercise remain open. |

## Reproduction evidence

The release check cloned the private GitHub repository into an empty directory, installed from the lockfile using the local npm cache, and ran lint, strict TypeScript, production build, all tests, fixture replay, evaluation, browser workflows and a Wrangler dry-run. Chromium 151.0.7922.34 exercised the six automated browser workflows. The separate visual audit identifies its own Chrome build. The walkthrough records the same measured application revision. No remote deployment or paid service was used.

## Current boundaries

The app assembles one supported fictional workshop from seeded knowledge. Generic application synthesis, arbitrary business rules and enterprise identity are outside the implemented scope. A room snapshot preserves discussions and sources; event projection reconstructs accepted configuration, decisions and registration quotes. A lost initial room-creation response can require a fresh room, and a consumed invitation with a lost bootstrap response can require a new invite. Durable key-bound retries apply to authenticated room commands. The optional Worker AI binding is disabled by default. No live accuracy, throughput, cost-per-inference or usability claims have been established.
