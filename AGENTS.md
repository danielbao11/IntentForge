# Working on IntentForge

Use Node 24 and npm. Start with `npm ci`, then `npm run build`, `npm test`, `npm run eval`, and `npm start`. Use a disposable room for browser checks.

To verify a downloaded consequence witness, run `npm run replay -- "./path/to/witness.json"` from the repository root. The command recalculates the witness offline and exits nonzero if the expected result differs. Without a file argument it checks the bundled flagship example.

* The TypeScript engine owns typed operation validation, integer-cent arithmetic, comparison and witness generation. Keep UI and services on the same evaluator.
* The authoritative room authenticates each mutation and independently checks the complete candidate, evidence, and accepted decisions in the commit transaction. Never trust displayed prices, client roles, model references or model consent.
* Preserve original requests, versions, quoted ticket prices and historical records. Preview is isolated. Restoration appends a revision. An idempotency key is scoped and bound to its payload.
* A source is untrusted text. Treat the live provider as unverified until a confirmed Workers Free account passes a separately authorized smoke test. Reserve each physical attempt. Routine tests use no inference.
* Keep local secrets, attendee identities, private source documents and recordings that expose capability URLs outside Git. Use fictional fixtures only.
* Freeze expectations before checking the engine. Publish measured denominators, seed and failure details. Update IMPLEMENTATION_STATUS.md and the release checklist when changing a claim.

* A draft pins its accepted revision and relevant document versions. Recheck them before creating a proposal or reserving an interpretation. Retain unsaved input when another participant edits a source.
* Room creation and invitation recovery bind to the browser's high-entropy bootstrap secret. Preserve the original admission and active session on retry. Persist only hashes of secrets on the server and keep spent or revoked grants inaccessible to other sessions.
* Keep the frozen language protocol, prompt, original published observations and expected outcomes intact. Report current production observations separately and reject trial records that disagree with physical attempt evidence.
