# Operation and recovery

## Local operation

Use Node 24. Keep the HTTP listener on loopback for the normal local demonstration. The default database is `.local/rooms.sqlite`. Set `INTENTFORGE_DB` to a separate file before starting another instance for testing. A room expires after 24 hours. A fresh room starts an isolated workshop. An invite can grant an editor or viewer session and expires after ten minutes. Participants use fictional names.

A stale review needs a fresh preview and approval. An old attendee form needs confirmation of the new revision and quote. Sending the same mutation again after a response interruption requires the same session, key and body. On reconnect the client reads the ordered event cursor and the authoritative room. The latest accepted configuration remains usable when interpretation is unavailable.

The static entry at `/guided.html` runs the checker in the browser. It lets a reviewer enter new numbers, inspect quotes and export a replayable case. Shared proposals, registration and decision authority require the room service.

## Free-service preflight

Public documentation checked December 2, 2026. Workers Free has a limited request/CPU allocation. SQLite-backed Durable Objects are available on Free and fail when their relevant allowance is exhausted. Workers AI allocates 10,000 neurons per UTC day, shared at account level. Some models require paid billing. [Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) · [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/)

Wrangler returned no usable authenticated account here. The hosted storage operation and structured model call have zero attempts. Local SQLite write/read and local Worker verification are recorded separately in the release evidence. No deployed service or model has been provisioned.

Before a public launch the account owner verifies Workers Free and available usage in the dashboard, selects a free-eligible model with documented JSON support, and checks its per-token rate and the worst-case input/output reservation. Keep AI disabled while deploying and verifying assets and a disposable room. Then smoke-test one explicitly reserved structured response in the authorized account. Keep the result, latency and available usage without credentials. A paid plan or payment-method requirement ends that route. [Provider JSON Mode](https://developers.cloudflare.com/workers-ai/features/json-mode/)

The private GitHub repository skips hosted CI jobs to avoid private-runner charges. The deterministic workflow can run on standard public runners after an approved public release. Local verification uses the same commands. No deployment or quota-consuming evaluation runs from CI.
