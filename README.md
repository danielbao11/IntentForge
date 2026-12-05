# IntentForge

Maya wants twelve free places. Leo raises the workshop expense to $750. Either request leaves $50 at full capacity. Accepting both would leave a $50 gap. IntentForge shows the arithmetic, keeps the source requests intact, and lets an organizer decide what to change in a working registration app.

[Watch the 93-second captioned demonstration](docs/demo/IntentForge-workshop.mp4) · [Read the evaluation](docs/evidence/IntentForge-Evaluation.pdf) · [Inspect a replayable witness](eval/counterexamples/flagship.json)

![The two requests, the working registration preview and its fifty-dollar shortfall](docs/design/screens/conflict-1440x900.png)

## Run the workshop

Install Node 24 with npm. From the repository root run the following commands.

```sh
npm ci
npm run build
npm start
```

Open [the local workshop](http://127.0.0.1:8787). The server saves rooms to SQLite. Open **Share room** and exchange an editor or viewer invitation in another browser profile to collaborate. A fresh browser starts its own fictional workshop. During development, `npm run dev` starts the local authority and Vite together.

Select **Compare 2 changes**, inspect the individual and combined checks, then choose an alternative. At $27, keeping both requests leaves a modeled $6 surplus. Enter a rationale, review the updated terms, approve them, and accept the revision. A subsequent paid registration records $27. Open **Propose change** to add the optional experience-level dropdown. A preview never submits a registration.

To challenge the arithmetic with the room API offline, serve the built `dist/` directory and open [the static proof sheet](http://127.0.0.1:8787/guided.html). Four existing $25 bookings change the $27 candidate to a $2 shortfall. Change the price or expense and export your own replayable JSON.

## Reproduce the evidence

```sh
npm run replay
npm run lint
npm run check
npm test
npm run eval
npx playwright install chromium
npm run test:browser
```

For a file you can open without a server, run `node scripts/export-guided.mjs workshop-proof.html` after installing dependencies. The standalone replay CLI needs only Node 24. Run `node eval/replay.mjs path/to/witness.json` to check an export. The benchmark uses frozen synthetic inputs, an independent arithmetic oracle, and the same cases in both comparison arms. On the measured 426 cases the structural baseline accepted 103 of 313 unsafe candidates. The full engine accepted 0 of 313. Both completed all 113 valid candidates. The report separates generated cases, authored cases, approval ablation, durable-room schedules, and offline interpretation protocol checks. [Measured results and source fingerprints](eval/results/measured.json)

## Read the implementation

| Directory | Engineering boundary |
| --- | --- |
| `packages/semantic-engine/` | Bounded types, normalizer, rule expressions, composition, integer-cent accounting, deterministic alternatives and redacted exports |
| `server/` | Authority, SQLite transaction adapter, scoped sessions, source/version history, key-bound retries and budgeted provider interface |
| `worker/` | Target Worker routing, SQLite Durable Objects, hibernating sockets and a global admission/budget coordinator |
| `web/` | React workbench, live registration and records, source threads, decision history and a standalone proof sheet |
| `eval/` and `tests/` | Frozen cases, independent oracle, isolated baseline, full engine, SQLite schedules and independent browser contexts |

The most consequential boundary is approval. Candidate identity includes the configuration and proposed decision replacement. Evidence also includes source and rule versions, checker version and current record state. The server checks both again inside the transaction that advances the revision. [Decision record](docs/adr/002-exact-review.md) · [HTTP contracts](server/api.md)

## Operating limits

This release includes a verified local multiplayer workshop and a separately verified local Worker emulator. Hosted deployment and Workers AI inference await a confirmed Free account. The Maya and Leo requests are curated and labeled. A structured editor remains available without inference. The static proof sheet runs exclusively in the browser. Routine tests use no model quota.

The supported family is a single workshop with bounded fields and actions. Two executable decisions concern cost coverage and the agreed ticket price. Coverage assumes all remaining paid places sell. Waitlisted attendees contribute zero to planning revenue. There are no payments, refunds, email delivery, production identity, or permanent storage guarantees. Use fictional attendee data. [Operations](docs/OPERATIONS.md) · [Release checklist](docs/RELEASE.md)

The work draws on prior research on preserving invariants under composition and the design of reviewable collaborative artifacts. This implementation demonstrates one concrete failure and repair within its published model. [Coordination Avoidance in Database Systems](https://arxiv.org/abs/1402.2237) · [Fluid Framework discussion draft](https://github.com/microsoft/FluidFramework/blob/main/docs/content/whitepapers/collaborative-human-ai-artifacts.mdx)

## Authorship and license

An AI coding assistant implemented the software, authored the synthetic cases, ran the recorded checks, inspected the interface and prepared the documentation and demonstration. The project owner supplied the product direction and constraints. Independent user validation and the owner's personal walkthrough remain pending. The [engineering log](docs/ENGINEERING_LOG.md) records observed failures and fixes.

The Git author and committer fields use the project owner’s publishing account.

MIT license for original project code. The self-hosted IBM Plex fonts retain their licenses in `web/public/licenses/`. Other dependencies retain their respective notices. [Design review](docs/design/audit.md) · [Requirement-to-test traceability](docs/TRACEABILITY.md)
