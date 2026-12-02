# Hosted workshop verification

The public workshop runs on Cloudflare Workers Free with SQLite-backed Durable Objects. On December 2, 2026, a hosted room retained a fictional registration across a retry, one live model request produced a reviewable proposal, and bookings from a second browser session invalidated an organizer's approval. [Open the workshop](https://intentforge.danielb292749.workers.dev)

## Plan and deployment

The Cloudflare Workers plans view for the selected account identified **Free** as the **Current plan**. The deployment used the account's existing `workers.dev` subdomain. The first version enabled public assets and room storage. The second added the Workers AI binding after the storage check passed. No payment method, paid model, credit purchase or plan upgrade was used.

| Deployment | Cloudflare Worker version | Observed check |
| --- | --- | --- |
| Storage only | `84610d75-59bc-4f0c-bbf3-951c72bea46c` | Room creation returned HTTP 201. An idempotent retry of the fictional paid registration left one record with its original $25 quote. The registration event appeared in ordered replay. |
| Storage and live AI | `956ad172-1f13-4040-b527-10e081887de4` | The live request produced a typed, attributed proposal. The public browser check exercised independent sessions and stale evidence. |

## One live interpretation

The model returned a bounded operation setting `freePlaces` to `12`. Its quotation matched the supplied `access-note` excerpt. The server stored a pending proposal. The accepted head stayed at its original revision, and a preview of that proposal calculated a $50 surplus.

| Measurement | Observed value |
| --- | --- |
| Model | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` |
| Physical attempts completed / attempted | 1 / 1 |
| Recorded model-attempt latency | 2,035 ms |
| Provider-reported tokens | 487 input, 62 output |
| Application budget reservation | 200 estimated neurons |
| Repair attempts | 0 |

The 200-neuron reservation is the application's conservative allowance for this attempt. Actual billed neurons were not measured. A single valid interpretation establishes that the hosted path worked for this request. The frozen interpretation comparison in the published evaluation remains at **0 of 56 live arm–case pairs attempted**. No accuracy estimate or shared-context comparison follows from the smoke test. [Archived evaluation](../eval/REPORT.md)

## Browser verification

Chromium 151 exercised the hosted workshop in a desktop view and a 390 × 844 mobile viewport. The organizer reviewed the guided requests while a separate editor session registered four fictional paid attendees.

| Observed state | Full-capacity calculation | Result |
| --- | --- | --- |
| Accepted workshop | 32 × $25 − $650 | +$150 |
| Maya's request alone | 28 × $25 − $650 | +$50 |
| Leo's request alone | 32 × $25 − $750 | +$50 |
| Combined requests | 28 × $25 − $750 | −$50 |
| Organizer's reviewed replacement price | 28 × $27 − $750 | +$6 |
| Same $27 candidate after four earlier quotes | 4 × $25 + 24 × $27 − $750 | −$2 |

The obsolete approval action disappeared when booking evidence changed. The accepted application head and the four $25 quotes were preserved. The browser check observed 13 WebSocket notifications, zero errors and zero model calls. These results cover the recorded scenario. Further requests depend on the free account allowance and application budgets. [Operational limits and reproduction steps](OPERATIONS.md)
