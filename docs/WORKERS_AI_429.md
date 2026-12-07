# Why the public model returned HTTP 429

The public workshop requested an individual ticket price on December 7, 2026 at 05:05 UTC. The Workers AI binding returned HTTP 429 after one physical attempt. The room retained the failed reservation, proposed no changes and preserved the five existing quotes. The same deployment handled an explicit group-ticket request before dispatch, using zero attempts. [Hosted room receipt](evidence/v16-2-hosted.json)

## What Cloudflare recorded

| UTC observation | Requests | Reported neurons |
| --- | ---: | ---: |
| December 7, 00:00:00–06:57:43, successes (code 0) | 169 | 2,911.76 |
| Same interval, provider error 4006 | 3 | 0 |
| Previous dashboard view, “Last 24 hours” | — | 10.98k displayed |

Cloudflare's account event dataset recorded error 4006 at 05:00:12, 05:00:13 and 05:05:10 UTC. Each event identifies the Llama 3.3 70B FP8 Fast model, reports zero neurons, has a sampling interval of one and labels the request source “unknown.” The public receipts cover the same failure period. Matching by time and model leaves the identity of each individual attempt uncertain. [Sanitized account observations with UTC query bounds and fields](evidence/2026-12-07-workers-ai-allocation.json) · [Earlier public attempts](evidence/v16-1-hosted.json)

The UTC-day total had reached 2,911.75528049469 neurons when the query ended. The wider hourly query from December 6 at 06:00 through December 7 at 06:57:43 yielded 10,978.65 neurons, which rounds to the earlier dashboard figure. Those windows measure different periods. The account's quota ledger, its enforcement window and the instant when a new request would succeed remain unknown. A UTC-day dashboard reading below 10,000 did not guarantee that the public binding would admit another call. [Query fields and aggregate rows](evidence/2026-12-07-workers-ai-allocation.json)

## How to interpret error 4006

Cloudflare's published error table distinguishes daily free-allocation exhaustion (3036) from temporary model capacity (3040). Both can produce HTTP 429. The table checked for this investigation did not list 4006. A report on Cloudflare's public documentation tracker records 4006 accompanied by an explicit free-allocation message on two Workers Free accounts. Taken together with the three account events, allocation enforcement is the best-supported explanation for these failures. Cloudflare has not confirmed which accounting window applied to this account. [Cloudflare error reference](https://developers.cloudflare.com/workers-ai/platform/errors/) · [External report of error 4006](https://github.com/cloudflare/cloudflare-docs/issues/34137)

## Behavior after a refusal

The Worker now checks an HTTP 429 response for a numeric provider code in a bounded response body. It classifies 3036 or 4006 as a free-allocation refusal, 3040 as temporary capacity and a bare 429 as an unspecified rate limit. The public diagnostic retains the recognized code and attempt outcome. A failed dispatch consumes its reservation and produces zero editable operations. These classifications have tests using simulated provider responses. [Binding implementation](../worker/model-reply.ts) · [Failure classification tests](../tests/server-binding-reply.test.ts)

Contributors can continue with a structured proposal or confirm a price by selecting its source passage. An organizer must still review the proposed change and approve the resulting candidate before it can affect registration. The stored $24.18 registration demonstrates this path after a hosted provider failure. [Hosted source confirmation](evidence/v16-1-hosted.json)
