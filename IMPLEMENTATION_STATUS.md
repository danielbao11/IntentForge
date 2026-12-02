# Implementation status

The public workshop runs on the verified Workers Free account. Hosted SQLite storage, one real Workers AI interpretation, and independent desktop/mobile browser sessions passed their launch checks on December 2, 2026. [Public workshop](https://intentforge.danielb292749.workers.dev) · [Hosted evidence](docs/HOSTED_VERIFICATION.md)

The original release candidate includes the offline proof sheet, captioned recording and measured evaluation. The evaluation identifies application revision `2348cfc0c407e2a9a0713eeeac865cd6d4e95a7b`. The `v1.0.0-rc.1` evidence package points to `22d1bf13815b23c1d9f19a6c9ac4c958862b9e38`. [Release assets](https://github.com/danielbao11/IntentForge/releases/tag/v1.0.0-rc.1)

| Gate | Outcome and evidence |
| --- | --- |
| G0 environment | Passed locally and on the selected Workers Free account. The two-phase deployment verified a remote SQLite write/read and one reserved live structured response. |
| G1 kernel | Passed. Frozen fixtures, independent oracle, same-base checks, disjoint composition, typed rule results, alternative search and replayable redacted JSON. |
| G2 runtime | Passed locally. A hosted registration also preserved its original $25 quote through an idempotent retry. Paid/free allocation, per-tier waitlist, immutable quotes, optional field proposal, old/new registration answers and restore verified. |
| G3 authority | Passed on the tested local paths. Scoped sessions, exact evidence binding, stale approvals, atomic configuration/decision updates, retry after interrupted response, race and ordered replay tests passed. Hosted checks additionally observed one row after retry, ordered replay, and invalidation of a stale review. |
| G4 collaboration and AI | Separate hosted organizer/editor sessions observed the stale-evidence case via WebSocket notifications. One Workers AI launch smoke returned a valid proposal with a checked source quotation on the first attempt. Its preview passed without advancing the accepted head. |
| G5 interface | Actual screenshots at four widths, two composition studies, multiple failure states, visual corrections, keyboard and reflow checks recorded in the design audit. |
| G6 evidence | The original benchmark records 33 unit/integration tests, six browser workflows, 426 inputs per structural comparison arm, eight changed-record approvals, four schedules across eight reopened rooms, and eight synthetic interpretation checks. A December 2 supplement covers 4/56 live arm–case trials, with 3/4 valid outputs and 2/4 matching the expected task outcome. [Paired trial results](eval/LIVE.md) |
| G7 release | Public workshop and GitHub release available. Captioned video, evidence PDF and offline archive published. The hosted smoke and browser checks passed. The owner learning exercise and independent human usability review remain pending. |

## Reproduction evidence

The release check cloned the private GitHub repository into an empty directory, installed from the lockfile using the local npm cache, and ran lint, strict TypeScript, production build, all tests, fixture replay, evaluation, browser workflows and a Wrangler dry-run. Chromium 151.0.7922.34 exercised the six automated browser workflows. The separate visual audit identifies its own Chrome build. The walkthrough records the same measured application revision. This reproduction used local services and consumed zero provider quota.

## Current boundaries

The app assembles one supported fictional workshop from seeded knowledge. Generic application synthesis, arbitrary business rules and enterprise identity are outside the implemented scope. A room snapshot preserves discussions and sources. Event projection reconstructs accepted configuration, decisions and registration quotes. A lost initial room-creation response can require a fresh room, and a consumed invitation with a lost bootstrap response can require a new invite. Durable key-bound retries apply to authenticated room commands. The local default omits the AI binding. The public deployment binds the fixed model after account verification. The live comparison covers two synthetic cases. Overall interpretation accuracy, load capacity, billed cost per request and independent usability remain unmeasured.
