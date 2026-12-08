# Keeping a review on the requested field

The desktop request had one pending edit to the number of free places. When its source changed, the thread offered to choose a ticket price. The phone showed the same action on an open question about the number of free tickets, with no monetary quote anywhere in the request. Both actions sent a contributor away from the decision they needed to make.

The updated desktop thread shows the original passage, its pinned version and the action to propose a revision. The phone offers the contributor’s editable suggested replies. A failed automatic reading of a workshop expense keeps the original note visible and offers a direct correction. The underlying interpretation error remains recorded. The working price-source picker is still available for a request about a quoted ticket price.

| Surface | First render | Rechecked render |
| --- | --- | --- |
| Stale allocation, 1440 × 900 | [Before](before-desktop.png) | [After](review-desktop.png) |
| Free-place clarification, 390 × 844 | [Before](before-phone.png) | [After](clarification-phone.png) |
| Expense needing confirmation, 1440 × 900 | | [Reviewed state](unconfirmed-expense.png) |

The screenshots show the real browser client. The stale and clarification states use synthetic proposal snapshots. The expense state was persisted through the normal room API with a deliberately malformed provider fixture. Keyboard focus, editable replies, manual recovery and confirmed-price submission were exercised by the browser suite. The fixtures used zero hosted model calls.

From a local build, run `npm run test:browser`. [Clarification and citation assertions](../../../tests/browser-interpretation.mjs) · [Persisted error recovery](../../../tests/browser-failed-request.mjs) · [Working ticket-price recovery](../../../tests/browser-price-confirmation.mjs)

[Watch the 93-second workshop walkthrough on local revision 23.1](recording/README.md).
