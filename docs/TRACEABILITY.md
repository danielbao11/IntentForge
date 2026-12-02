# Requirement-to-test traceability

Each row names an observable result and the reproducible evidence that checks it. Commands run at the repository root.

| Contract | Evidence | Expected observation |
| --- | --- | --- |
| Common base, disjoint typed targets and checks alone | `npm run replay`, `packages/semantic-engine/engine.test.mjs` | +$50, +$50 and a combined −$50 with request IDs, versions, assumed sales and a failed comparison |
| Independent arithmetic and useful completions | `eval/cases/SHA256SUMS`, `eval/oracle.mjs`, `npm run eval` | Frozen outcomes verified before comparing both arms on the same safe and unsafe inputs |
| Whole candidate, authorized replacement with rationale | `tests/server-authority.test.ts` and browser price workflow | $27 and its replacement decision advance together. Changing the rationale changes what was reviewed. |
| Evidence changes without a config change | Browser stale-review workflow, approval ablation | Four $25 bookings turn the pinned +$6 into −$2. The old approval cannot commit. |
| Changed source or stale revision | Authority tests for source version, same-base editing and competing approvals | Old work needs a fresh review. A new comment never confers consent. |
| Original request, attributed clarification, objections, revised versions and rejection | Server clarification test, `web/src/Dialogs.tsx`, design audit | Inspect the original request and its successor and see who entered each discussion message. |
| Optional field preview, persisted answer, prior records | Browser field workflow and restored-answer workflow | Advanced is stored, earlier absent answers stay absent, historical answers remain visible through restore. |
| Reviewed registration terms and last place | Server last-seat / quote-preserving restore test, production room schedules | Concurrent bookings yield one confirmation and one waitlist entry; original tier and price survive. |
| Anonymous room isolation, role and origin | Server independent editor and revocation tests; independent Chromium contexts | Each session is distinct. A viewer cannot mutate room state. |
| Durable retries, competing callers and injected failures | Server precommit/after-commit fault tests, browser interrupted-response test | Same actor/key/body returns one result. Reusing a key with different content fails. Reload does not duplicate the interrupted booking. |
| Replay and recovery | `eval/room-schedules.mjs`, Worker emulator smoke | Ordered events reproduce the accepted head, rules and historical quotes; the snapshot supplies discussion detail. |
| Source trust and interpretation variants | `tests/server-ai.test.ts`, `eval/interpretation-checks.mjs` | Fake references, invalid operations and role claims cannot become an accepted state change. Synthetic providers exercise fallback. |
| Account and attempt budgets | Server budget test and `server/api.md` | Global daily attempts and estimated neurons, room and session limits, separate repair reservation and timeout retention |
| Guided model-free availability | Browser static workflow; quota-failure and disconnected captures | Static arithmetic and witness export work with API requests blocked. Session modes identify provenance. |
| Responsive composition, keyboard, state and visual correction | `docs/design/audit.md` and linked captures | Four specified widths, real states, keyboard recovery, 200% reflow and documented contrast measurements |
| Publication and live interpretation | `IMPLEMENTATION_STATUS.md`, `docs/RELEASE.md` | Workers Free eligibility, production SQLite read/write, one live structured smoke response and hosted browser checks passed. Owner learning remains a separate gate. [Hosted evidence](HOSTED_VERIFICATION.md) |
| Paired, frozen language comparison | `eval/language.mjs`, archived outputs and per-attempt observations | The December 2 sample covered 4/56 scheduled trials. The scorer accepted 3/4 outputs and matched 2/4 frozen task outcomes, with 2/2 correct clarifications and 0/2 correct source readbacks. [Trial evidence](../eval/LIVE.md) |

A passing check applies to its tested scope. Source text can be cited correctly yet interpreted incorrectly. No synthetic protocol test counts as an observed provider response.
