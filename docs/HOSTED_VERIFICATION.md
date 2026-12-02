# Hosted workshop verification

The public workshop runs on Cloudflare Workers Free with SQLite-backed Durable Objects. On December 2, 2026, a hosted room retained a fictional registration across a retry, one live model request produced a reviewable proposal, and bookings from a second browser session invalidated an organizer's approval. [Open the workshop](https://intentforge.danielb292749.workers.dev)

## Plan and deployment

The Cloudflare Workers plans view for the selected account identified **Free** as the **Current plan**. The deployment used the account's existing `workers.dev` subdomain. The first version enabled public assets and room storage. The second added the Workers AI binding after the storage check passed. No payment method, paid model, credit purchase or plan upgrade was used.

| Deployment | Cloudflare Worker version | Observed check |
| --- | --- | --- |
| Storage only | `84610d75-59bc-4f0c-bbf3-951c72bea46c` | Room creation returned HTTP 201. An idempotent retry of the fictional paid registration left one record with its original $25 quote. The registration event appeared in ordered replay. |
| Storage and live AI | `956ad172-1f13-4040-b527-10e081887de4` | The live request produced a typed, attributed proposal. The public browser check exercised independent sessions and stale evidence. |
| Fixed paired evaluator | `35a19a9d-73da-4dd6-bb92-13140efc5e09` | Source revision `4f3671c` ran two frozen holdout cases in each input condition. |

## Launch smoke

The model returned a bounded operation setting `freePlaces` to `12`. Its quotation matched the supplied `access-note` excerpt. The server stored a pending proposal. The accepted head stayed at its original revision, and a preview of that proposal calculated a $50 surplus.

| Measurement | Observed value |
| --- | --- |
| Model | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` |
| Physical attempts completed / attempted | 1 / 1 |
| Recorded model-attempt latency | 2,035 ms |
| Provider-reported tokens | 487 input, 62 output |
| Application budget reservation | 200 estimated neurons |
| Repair attempts | 0 |

After the smoke call and before the live evaluation, the Workers AI dashboard showed **25.69 of 10,000 neurons used that day** across the account. The provider reported 487 input and 62 output tokens for the individual attempt. The application's 200-neuron reservation is a conservative pre-call estimate. The dashboard reading covers account-wide usage and does not establish an individual call's billing.

## Paired language evaluation

After the smoke, four of 56 scheduled arm–case trials ran on December 2. Three outputs passed validation and two matched the frozen task expectation. Both input conditions asked for clarification on the ambiguous allocation. Neither produced an accepted, cited expense update. Four physical attempts consumed the fixed evaluator's daily allowance and reserved 800 estimated neurons. The original evaluation PDF predates these trials. [Paired results, failures and scoring instructions](../eval/LIVE.md) · [Original evaluation](../eval/REPORT.md)

After the four trials, the Workers AI dashboard showed **94.76 of 10,000 neurons used that day** across the account, up from the pre-evaluation reading of 25.69. These account-wide snapshots do not isolate the usage of an individual trial.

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

### Optional field and preserved answers

A separate hosted workflow previewed the curated **Experience level** dropdown against revision 1. The preview offered **Beginner**, **Some experience**, and **Advanced**. The organizer approved the proposal, and the accepted form advanced to revision 2. After a new registration and a page reload, the earlier $25 record showed **Not provided** for the new field. The newer $25 record retained **Advanced**.

## Public continuous integration

The published branch passed the repository verification workflow at commit `f0e486d`. The job ran the deterministic checks and browser suite without model inference. [GitHub Actions run](https://github.com/danielbao11/IntentForge/actions/runs/46884874484)
