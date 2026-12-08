# Room API and operating limits

The same command handler serves local Node SQLite and the Cloudflare room object. The browser sends JSON to its own origin. Every mutation of an existing room uses an authenticated bearer session and an 8–96 character idempotency key. A retry under the same session, key, endpoint and canonical payload returns the stored result. A different payload conflicts. Read-only previews and fictional exports do not need a key.

## Open a workshop

| Request | Result |
| --- | --- |
| POST /api/rooms with optional bootstrapKey | New isolated fictional workshop, owner session, room ID and token |
| POST /api/join with code and optional bootstrapKey | Consumes one ten-minute invitation and returns a new scoped session |
| GET state | Authoritative head, actor, rules, registrations, requests, source history, discussion, revisions and sequence |
| GET events?after=N | At most 200 ordered events after N, latest sequence and a continuation flag |
| GET receipt?id=ID | Frozen approval, exact evidence input and computed witness. Scoped to the room. |

After the first two routes, the base path is `/api/rooms/{roomId}/`. Use the token in `Authorization: Bearer …`. A room identifier grants no access. Editor and viewer tokens have independent actor IDs. An owner can revoke a session or invitation. Invite delivery uses a short-lived capability derived from the owner's session and the idempotency key. Only hashes and the nonsensitive return descriptor are stored.

A browser generates a 32-byte random, unpadded base64url `bootstrapKey` and saves it for the outstanding operation in the current tab before sending. If a response is lost, the same create key recovers the one previously admitted room and owner session during its lifetime. An invitation exchange needs the same code and key to recover its original still-active editor or viewer session. Another visitor cannot reuse a spent invitation. The server persists hashes and the room admission, and the response payload is reconstructed for the original bearer. A revoked grant stays revoked. Earlier clients can omit the optional key for single-use bootstrap. A user who entered an invalid invitation can return to a previously saved workshop.

## Make and discuss a request

| POST | JSON fields and effect |
| --- | --- |
| propose | request, ops, optional sourceIds, parentId, baseHead and sourceVersions. The server assigns authorship. Presets experience, clarify and unsupported provide labeled curated requests. |
| confirmprice | An editor or organizer selects a USD literal and complete passage from an immutable original request or versioned source. Creates one structured price proposal for review. |
| interpret | request, optional sourceIds, parentId, baseHead and sourceVersions. Freezes the current context and stores an attributed draft. A verified provider binding is required. |
| refresh | proposalId. The requester or organizer carries existing operations forward as a new structured version bound to current evidence. Changed live source versions require an explicitly revised request. |
| comment | proposalId, kind and text. Kinds are comment, question, objection and resolution. |
| reject | proposalId and reason. A requester or organizer closes the request. |
| source | id, title, text and expected version. The owner can add a source with version 0 or append a new version to an existing source. |
| invite | name and role. Owner chooses editor or viewer; response includes code and expiry. |
| revoke | id of another session or invitation. Owner only. |

The browser pins the accepted revision and relevant document versions when the contributor starts a draft. The server rejects a mismatched draft before creating a request or reserving inference. The editor can review the current source text and continue with the draft they already entered. Clients that omit these optional preconditions begin their request against the server's current snapshot.

Clarification, objection and rejection preserve the thread. They never advance the accepted head. Guided seed actors are fictional. Participants in independently exchanged sessions have distinct server-assigned identities.

The room advertises its live interpreter revision in `state.ai.promptRevision`. Release v1.1.3 reports `workshop-interpreter/17.2.1`. The prompt and native model transport remain those of 17.2. The scope check returns an attributed response before reservation for recognized payment-collection and companion-ticket requests. For a new, standalone free-place instruction that names exactly the accepted count, `allocation_already_accepted` returns a clarification with the accepted free and total places. It produces zero operations and zero attempts, and retains the author and original text. A different count, changed capacity, source-dependent reading or revision of an earlier request still needs the normal interpretation path.

The optional ticket shortcut calls the existing `confirmprice` command directly following an explicit selection. The browser shows the original monetary passages without preselecting an amount. The authority verifies the literal, complete source passage, source versions and role, and requires explicit assignment of an individual rate when the source describes a group entitlement. Organizer approval and application remain separate. [Preflight regression](../tests/server-cent-transport.test.ts) · [Authority and retries](../tests/server-ai.test.ts) · [Human price contract](../tests/server-human-price.test.ts)

Revision 11 accepts a nested optional-dropdown response only when its label and ordered choices pass the existing checks. It can ground an explicit price for future registrations in the contributor's cited amount. A recognized instruction to modify an existing form control returns an explanation of that operation's limit. A proposal still needs review and authorization before it changes the workshop. [Regression cases](../tests/server-ai.test.ts)

## Review and use a revision

| POST | JSON fields and effect |
| --- | --- |
| preview | proposalIds, optional alternative, alternativeValue, rationale, replacePrice. Returns individual results, combined witness, normalized candidate, alternatives and digest pair. |
| export | Send the selection and both preview digests, candidateHash and evidenceHash, to export exactly what was reviewed. An intervening change returns HTTP 409. Omitting both digests exports the current checked selection. The fictional redacted counterexample replays with the CLI. |
| approve | Exact preview selection plus candidateHash and evidenceHash. The owner supplies the rationale for alternatives. Returns approvalId and persists the evidence receipt. |
| apply | approvalId, candidateHash and evidenceHash. Rechecks the full bundle including current records, then atomically writes head, rule revisions, event and retry response. |
| register | name, ticketTier, answers, head and quotedPriceCents. One place is confirmed or waitlisted in its requested tier with the reviewed quote. |
| restore | Historical head and rationale. Creates a reviewable proposal under current decisions. Existing registration rows and answers survive. |

Preview keeps each selected contributor's submitted operations and individual result. The organizer's alternative appears separately in `candidate.resolution`. A restore uses the currently accepted configuration as `candidate.baseSpec` and identifies the requested historical revision in `candidate.restoration`. A rule cites the document version at adoption. The current versions of relevant documents also participate in the evidence hash. The v3 export and workshop/1.1.0 witness carry these pins, alternatives and restorations through redaction and offline replay. The CLI still verifies v1 and v2 fixtures with their original witness contract. An outstanding approval created with an earlier receipt format can require a new review.

Alternative names are price, free and expense. To preserve a reviewed alternative as data changes, send its returned alternativeValue. Approval always pins the value on the server. A custom price edit requires an explicit replacePrice choice and rationale. Financial values use integer cents. A receipt retains the immutable selected edits even when a later revision changes the workshop.

A snapshot contains the current accepted spec and every revision. The ordered room.created and revision.applied events contain accepted revisions. Each registration.created event contains an immutable quoted record. These events reconstruct the accepted configuration and records. Other events identify discussion and lifecycle updates; fetch the authoritative snapshot to recover the full collaboration history after a gap.

Local clients read ordered events over HTTP. The Worker additionally supports a receive-only hibernating WebSocket on the socket endpoint. The requested protocols are intentforge-v1 and a session-prefixed bearer capability, sent through a protocol header. Only intentforge-v1 is echoed. Notifications carry the latest sequence, and reconnect uses the durable event route. Revoking a connected session sends a terminal session.ended notification without room data and closes the socket. The client clears the cached workshop on the notification. Expired sockets also close. The token never enters a query string.

## Errors and recovery

A manual price selection works even when inference is unavailable or out of quota. Send the original `request`, linked `sourceIds`, selected `sourceId`, verbatim `quote` and `literal`, and the reviewed `baseHead` and `sourceVersions`. Use `@request` to select the original request. When revising a request, include its `parentId`. The room checks the full quote and USD amount against its own source text and records the actor, original request, source versions, prior accepted price, and typed edit. The action neither reserves inference nor changes ticket terms. The organizer reviews the proposal and explicitly replaces the prior ticket decision to accept it. If a cited source or workshop revision changes, open the current evidence and choose the amount again.

Errors return an object with error.code and error.message. A stale_evidence conflict means the exact reviewed state changed. Reopen the preview. A stale_proposal or stale_source conflict requires an explicit refresh. A terms_changed conflict requires reviewing the attendee's form and quote again. A disconnected client retries its original request key. A 410 room_expired response offers a fresh example. Expect permission_denied for read-only sessions and a 422 validation error for malformed operations and incompatible allocations.

An unresolved registration stays in the submitting tab with its exact body, accepted revision, quote, answers, room expiry and request key. Recovering a committed command returns its original receipt. When the server confirms the old terms are stale, the attendee reviews the new terms before sending another command. The tab clears the pending attendee details after acknowledgement, definitive rejection, a session change, terminal access failure or expiry. Suspended tabs check the deadline when execution resumes.

The local server binds loopback by default. Room snapshots use at most 900,000 serialized bytes, 24 hours of retention, 96 proposal versions, 256 comments, 512 registrations, 128 approvals, 16 sessions and 16 Worker sockets. The authority admits at most 100 writes per room per minute and stops admitting new commands when the event cursor reaches 1,000. Completion events for work already admitted can still arrive. Requests are limited to 16 KiB. Room creation is capped at 64 per peer and 500 globally per UTC day. Local periodic cleanup removes expired rooms in bounded batches. The Worker room uses a storage alarm. The optional local INTENTFORGE_LOG=1 setting emits request ID, route category, status and duration. Logs omit bearer tokens, room IDs, request text, names and answers.

## Inference containment

The public Worker uses the Workers AI binding after verification of the selected Workers Free account and model. The checked-in default has no AI binding. Operators enable live inference only after verifying the target account, model terms and available usage. The candidate model ID is fixed in the Worker. No endpoint accepts a provider URL or model identifier. The credential-free suite uses injected synthetic responses only.

The coordinator caps all callers together at 30 attempts and 6,000 estimated neurons per UTC day, with eight attempts per room and four per session. Each production and frozen JSON-object attempt reserves 200 estimated neurons before calling the model. The app limits the combined UTF-8 system and user message content to 2,700 bytes. A 3,000-input-token estimate including chat framing and 512 output tokens projects about 185 neurons at 26,668 input and 204,805 output neurons per million tokens. The provider’s Free account allowance is the spending boundary. A structure repair reserves separately, and timeouts retain their reservation. The app records provider usage when available. [Cloudflare model rates](https://developers.cloudflare.com/workers-ai/platform/pricing/)

On December 6, 2026 UTC, an initial recorded election let the named private evaluator use the remaining shared 30-attempt allowance. A separate completion election for its outstanding fixed case/arm pairs raised only the private authority’s ceiling to 49 physical reservations and 9,800 estimated neurons on that UTC day. It required both the authorized date and the explicit completion binding. The ordinary production path kept its 30/6,000 ceiling. It retains the same operator, room, durable trial receipts, and existing debits. The server checks the date before each physical reservation. Ordinary workshop sessions continue to use their usual limits. When the shared budget is exhausted, structured proposals, approval, registration and replay remain available. [Budget tests](../tests/server-frozen-budget.test.ts) · [Workshop continuity test](../tests/server-authority.test.ts)

The interpreter captures the actor role, base revision, current relevant source excerpts and versions, the original request, applicable discussion, and the record summary. Its response must be proposal, clarification or unsupported. Only server-validated typed proposals reach review. Revocation or state changes during an inference make the result stale. A rejected draft stays rejected. A duplicate delivery during interpretation returns HTTP 202 and the same proposal ID. After two minutes, the next authenticated room activity settles an abandoned draft once and appends an interruption event. A late provider response cannot reactivate it. A settled retry recovers the original proposal ID. A quota denial or an interpretation that could not fit in the full room retains its terminal 429 receipt. The ledger records late and storage-limited attempts without applying their output. A hosted tab with an interpreting draft checks for missed notifications every 30 seconds until settlement. Running another attempt requires a new explicit submission.

A pending revision leaves its parent's active intent available until a current, valid response arrives. A proposal, clarification or unsupported response can supersede that earlier version. The first valid competing revision to finish closes the sibling branches. Late responses remain inspectable under their original authors and cannot reopen the withdrawn version. A newly recorded objection or comment on the relevant request makes an in-flight answer stale. Errors and stale replies leave the active predecessor in place. Earlier room histories with ambiguous competing executable versions require a fresh request.

### Dollar amounts in live requests

The revised local protocol `workshop-interpreter/8` can offer typed, quoted readings for an explicit change to a single numeric setting. A selected document takes precedence when it supports the requested value. Otherwise, an explicit value can cite the contributor's immutable original request, provided that the contributor did not require a particular document. The latter citation establishes who asked for that value. A choice between two amounts requires clarification even if the model prefers one. An exact reply to an offered clarification can bind the chosen value to the contributor's new reply. A fresh discussion or a more substantive revision uses the full interpretation context. When the full form would exceed preflight limits, an explicit standalone numeric request can use the numeric-settings/1 input profile. It sends the scalar settings and field count to the provider. The frozen proposal context retains all original field definitions. Unrelated large forms still use the normal limits for other requests. An exact offered numeric reply also binds the contributor's selection when a colleague has commented. The full-context call includes the discussion. A conflicting model reading returns a clarification with zero edits. The frozen rules include their adoption source versions alongside the current selected documents. The validator checks quoted numbers as complete values in context. A different quantity or missing required source returns the question to the contributor.


A provider failure retains a bounded diagnostic when available. The local deadline records `timeout`. An explicit HTTP status maps to `access_denied`, `rate_limited`, `request_rejected` or `upstream_failure`. Other failures record `unclassified`. Raw provider exception messages and headers are excluded from the room record. The failed submission has no executable operations.

As in v3, a production response can return an exact dollar literal for a ticket price or planned expense. The interpreter checks that the full literal occurs inside the actual cited quotation before converting it to integer cents. If the same quotation also occurs inside a longer amount, the contributor needs a more specific citation. Source excerpts end on whole tokens. An integer returned by the model is already denominated in cents. For example, a request setting the ticket price to $39.45 requires `priceCents: 3945`. Other targets retain their original operation types.

For a directly named setting and amount, the server checks the proposed target and value against the request. It can bind separately named prices and expenses in the same request. An unresolved mapping, including alternative amounts for the same setting, or a mismatch generates a clarification with no executable operations. A contributor can explicitly revise that request. Single-setting USD and “dollars” directives also require a consistent citation. For a direct copy request such as “Use the expense from the invoice,” the proposed setting and integer cents must agree with a single full dollar amount in the cited evidence. Computed changes and other source-only phrasing still rely on interpretation and human review. The published v1.0.2 model observations used protocol v7. Historical records keep their original prompt revision. The frozen comparison continues to run and score the measured `workshop-interpreter/2` contract.

### Passage selections in workshop-interpreter/9

The provider receives numbered passages for a new request that falls outside the numeric reading menu. Each passage represents an exact sentence from one version of a selected source or from the contributor’s immutable request. A model can return a question, an explanation of an unsupported action, or up to four edits. An edit identifies the setting, the literal to copy, and its passage. The server resolves passage IDs to real source IDs and exact quotes, converts amounts to integer cents, and validates the same operation and output types used by the room. An optional dropdown carries its label and ordered choices. Model responses cannot approve or apply a proposal.

For example, the source “Quote $13.48 for future paid registrations.” can support a future price of 1,348 cents. An excerpt such as “$13” cannot support that change. The original request, a cited sentence and an explicit instruction remain separate evidence. A cited sentence may still be irrelevant or contain competing quantities. A valid proposal therefore requires human review. Numeric English count words up to ninety-nine are supported on this path. Nonliteral transformations, long text and unsupported wording can require clarification or a structured edit.

Numeric readbacks and discussion-based revisions retain the existing protocol. A long or truncated passage uses the full source context, as does a passage map that exceeds the binding budget. Every attempted model dispatch reserves quota. The frozen v2 study and the pre-change v8 comparison keep their respective messages and validation behavior. [Interpreter regression tests](../tests/server-passage-interpretation.test.ts)

### Evidence decoding in workshop-interpreter/10

Revision 10 uses the same first-call model instructions as revision 9. A count returned in digits can resolve to an equivalent complete English number phrase in the selected passage. A model may cite the contributor’s lookup instruction alongside a value-bearing document. The decoder can retain the document citation when one selected source supplies the value and the instruction contains none. Competing evidence from multiple documents still needs review.

A projected future ticket price can coexist with an instruction to preserve earlier quotes. A request to rewrite a confirmed registration’s quote remains outside the interpreter’s scope. A well-formed but ungrounded quantity can produce a focused clarification. A field envelope is accepted only when it contains the exact optional dropdown shape, with every label and choice still subject to the usual source checks. All three public result variants still require a reserved model call.

### Ticket prices in workshop-interpreter/12

For a supported absolute price change, the decoder identifies the operative instruction, its exact amount in integer cents, and the passage that supports it. It can distinguish a prior quote or an administrative note from a new instruction. For a lookup it can match a selected source by title, identifier, or an unambiguous reference and inspect the rate it actually states. The model must identify the matching price and supporting passage. Ambiguous targets, conflicting rates, uncertain conditions, and demands to rewrite existing records can require clarification or an unsupported response. The organizer reviews a proposal and authorizes any replacement of the accepted price decision. Registration records retain their quoted prices. [Implementation](ticket-price.ts) · [Regression cases](../tests/server-passage-interpretation.test.ts) · [Pricing study](../eval/pricing/REPORT.md)

### Ticket prices in workshop-interpreter/13

The server checks what role each quoted amount plays in the contributor's request. A proposed price must match the one applicable amount for a future paid ticket and cite its immutable passage. A background expense or a prior ticket quote can coexist with the new rate. A model's extra expense edit can be dropped only when its cited amount describes money already spent. Asking what a ticket costs, proposing a conditional rate, and authorizing a new price are distinct outcomes. A supported price proposal still passes through preview, approval and application. [Price interpretation](price-intent.ts) · [Independent confirmation](../eval/price-confirmation/REPORT.md)

### Ticket prices in workshop-interpreter/14

The interpreter can use a handout to set the prospective ticket price when an invoice in the same request describes supplies. The model must still cite the monetary token from the selected source. For a change from one amount to another, the stated starting price must match the current setting. A background venue cost does not authorize a change to planned expense. A price for two people cannot set the one-person rate, and an attachment supplied for background cannot replace a missing pricing document. Editing a cited handout after approval requires a new review. [Interpreter](price-intent.ts) · [Room-level regression](../tests/server-ai.test.ts) · [Pricing evaluation](../eval/price-expansion/REPORT.md)

## Local verification

Run the Node room suite from the repository root.

    node --test tests/server*.test.ts

The Worker check needs the repository dependencies and a free loopback port. Start Wrangler in one terminal, then run the smoke in another. These commands use only local emulation and do not call AI.

    npm run build
    npm run worker:local -- --port 8796
    node tests/server-worker-smoke.mjs

This smoke verifies a stored quote, notification and ordered replay in local workerd. In a second room two independent editors submit the access and expense requests. The smoke verifies both authors, the $50 shortfall, the proposed $6 surplus and the stale 409 after four $25 bookings move the balance to −$2. The public deployment has a separate record covering the Free plan, production SQLite storage, WebSocket behavior and a live application smoke. The private service binding supports all 56 frozen case–condition slots and retains the original four-slot schedule. A single operator identity shares the daily four-attempt cap across both schedules. Eight observed attempts across two collection dates have published receipts. [Hosted verification](../docs/HOSTED_VERIFICATION.md) · [Paired language evaluation](../eval/LIVE.md)

## Directly interpreted proposals in v1.1.4

A standalone `interpret` request can produce a pending proposal with `mode: "explicit directive"`, `inference.code: "explicit_directive"`, and an empty attempts list. The server binds a supported edit to a literal passage in the immutable original request. Some adjacent sentences can jointly state the affected setting and its new value. The proposal must pass the ordinary room validation. It requires the same organizer review and exact approval as other price changes.

The direct path defers when an additional document is selected, a discussion must be resolved, or a passage leaves the scope unsettled. Other language still uses the bounded provider path when available. A recognized unresolved choice between workshop titles produces an attributed clarification. No model quota is reserved for either deterministic result. [Tests](../tests/server-explicit-directive.test.ts) · [Confirmation](../eval/interpreter-confirmation-200/RESULTS.md)

A structured `propose` request may include `citation: {sourceId, quote}` with `baseHead` and `sourceVersions`. Use the ID of a linked document or `@request` for the submitted request text. The authority checks the selected full sentence or line against the reviewed version. The contributor supplies the operation and takes responsibility for its relationship to the passage. The resulting draft remains pending until organizer review. An unchanged human-selected citation survives refresh; changing its source requires a new selection. [Server contract tests](../tests/server-contributor-citation.test.ts)

## Source-defined optional questions in the research interpreter

Opt-in revision 23.4.1 can read a complete optional dropdown from a document that the contributor names for the workshop signup form. The pending change preserves the source's storage key, label and ordered choices. An organizer can inspect and approve it through the ordinary review process. Earlier submissions retain their original answers.

The server applies the same source version, identity, room and input limits as ordinary interpretation. A local result that supplies a complete draft, clarification or refusal requires zero inference reservations. A request that still needs the model must pass the existing serialized-input budget before any reservation or dispatch. The room keeps the accepted configuration available when checking for duplicate keys. [Budget regression](../tests/server-local-reading-budget.test.ts) · [Independent room comparisons](../eval/named-dropdown-20/README.md)
