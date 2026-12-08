# Operation and recovery

The hosted app uses the account's existing `workers.dev` subdomain, a SQLite Durable Object per room, and a separate global budget coordinator. [Public workshop](https://intentforge.danielb292749.workers.dev) · [Launch verification](HOSTED_VERIFICATION.md)

## Local operation

Use Node 24. Keep the HTTP listener on loopback for the normal local demonstration. The default database is `.local/rooms.sqlite`. Set `INTENTFORGE_DB` to a separate file before starting another instance for testing. A room expires after 24 hours. A fresh room starts an isolated workshop. An invite can grant an editor or viewer session and expires after ten minutes. Participants use fictional names.

A stale review needs a fresh preview and approval. An old attendee form needs confirmation of the new revision and quote. Sending the same mutation again after a response interruption requires the same session, key and body. On reconnect the client reads the ordered event cursor and the authoritative room. The latest accepted configuration remains usable when interpretation is unavailable.

If the first room or invitation response is interrupted, reload the original tab. The pending recovery secret stays in session storage and is cleared once the session is established. Opening the spent invitation in a different tab or browser cannot take over the existing grant. If an invitation has expired, use a newly issued invitation or return to the previously saved room. Closing a tab or clearing its storage can discard its pending recovery secret.

The static entry at `/guided.html` runs the checker in the browser. It lets a reviewer enter new numbers, inspect quotes and export a replayable case. Shared proposals, registration and decision authority require the room service.

## Free-service preflight

Public documentation checked December 7, 2026. Workers Free has a limited request/CPU allocation. SQLite-backed Durable Objects are available on Free and fail when their relevant allowance is exhausted. Workers AI allocates 10,000 neurons per UTC day, shared at account level. Some models require paid billing. [Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) · [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/)

The selected account's Workers plans view showed **Free** as the **Current plan** at **$0** on December 7, 2026. Check the intended account immediately before deployment. Confirm available account-wide usage and model eligibility. Skip activation if the provider requests a card, credits, an upgrade, or a paid model. [Provider JSON Mode](https://developers.cloudflare.com/workers-ai/features/json-mode/) · [Model terms and rates](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/)

## Size of the reviewed Worker

Wrangler 4.171.1 measured 292.69 KiB uncompressed and 80.38 KiB gzipped for the shipped v1.1.4 Worker. The combined 21.2 research runtime measured 420.25 KiB and 116.31 KiB respectively, an increase of 35.93 KiB gzipped. Reproduce either measurement from its Git checkout with `npm ci`, `npm run build` and `npm run worker:check`. That last command performs a local dry run. These bundle sizes exclude the separately served static assets and do not measure a hosted request's CPU time. [Frozen research runtime](https://github.com/danielbao11/IntentForge/commit/147ea69defffa7fcd4edef3c3c9d9bf0a32164ac) · [Shipped runtime](https://github.com/danielbao11/IntentForge/tree/v1.1.4)

## Reproduce a hosted deployment

Use Node 24, authenticate Wrangler to the intended Free account, then install the lockfile and build the assets with `npm ci` and `npm run build`. The repository lockfile pins Wrangler 4.171.1. The commands below use that installed executable for both local verification and deployment. For an existing verified service, rebuild the assets and deploy the same verified binding mode. The storage-first sequence applies when bringing up a new service.

1. From the repository root, generate and deploy the storage-only configuration.

   ```sh
   node scripts/hosted-config.mjs storage
   ./node_modules/.bin/wrangler deploy --config .wrangler/hosted-release.json
   ```

   The generator writes an ignored configuration under `.wrangler/` and leaves the local default intact. Open the assigned public URL. Create a disposable room and register one fictional attendee. Retry the same payload with the same actor and idempotency key. Verify the original quote, a single saved row, and the ordered registration event.

2. After storage verification and the Free-plan/model checks, generate the configuration with the fixed Workers AI binding and deploy it.

   ```sh
   node scripts/hosted-config.mjs verified-free-ai
   ./node_modules/.bin/wrangler deploy --config .wrangler/hosted-release.json
   ```

   Open **Propose change → Live AI** in a fresh room and request twelve free places against the access request source. Review the stored pending proposal, source quotation, and $50 preview. Check the unchanged accepted head. Capture only the model ID, physical attempt count, observed result, latency, token usage if supplied, and app budget reservation. Keep room and session capabilities private. Each attempt, including a structure repair, consumes its own reservation.

3. For the paired evaluation, run the credential-free experiment to rescore published observations. The private collector normally gets four physical attempts per UTC day. On December 6, 2026 UTC the operator initially authorized it to use the remaining shared global allowance. A separately recorded completion run then used a private 49-attempt, 9,800-estimated-neuron ceiling on the same counters. Both were one-day elections. The verified Free binding with neither election uses the ordinary limits. The dated binding, the plan checked by the collector, and the existing quota records enforce that boundary. The UTC rollover restores the ordinary allowance. [Live collection and measured results](../eval/LIVE.md)

4. To operate the room service with AI disabled again, regenerate and redeploy the storage-only configuration. Existing room data uses the same Durable Object bindings. The hosted checker and structured editing remain available independently of inference.

The repository is public. Its CI workflow uses a standard GitHub-hosted runner for deterministic checks and browser tests. It contains no deployment step or inference calls. The workflow skips its job when run in a private repository. [Workflow](../.github/workflows/check.yml)
