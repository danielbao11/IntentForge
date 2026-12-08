# Review of a human-selected ticket price

In two new local rooms, the organizer entered “My new ticket price is 36 dollars and 14 cents.” The picker showed one option with the complete literal. Its preview compared the accepted $25 ticket with the proposed $36.14 ticket. The saved pending request contained one operation for 3,614 cents and referenced the exact original sentence. The room retained an accepted price of 2,500 cents at revision 1 after reloading.

| Actual browser viewport | Exact price selected | Pending after saving | Malformed money recovery |
| --- | --- | --- | --- |
| 1440 × 900 | [Selection](images/desktop-selected.png) | [Pending request](images/desktop-pending.png) | [No selectable quote](images/desktop-recovery.png) |
| 390 × 844 | [Selection](images/phone-selected.png) | [Pending request](images/phone-pending.png) | [No selectable quote](images/phone-recovery.png) |

The desktop and phone layouts both kept the radio label, its source sentence, the current and proposed amounts, and the save control visible within the selection dialog. Tab moved from the source to the price, Space selected the price, and Tab then Enter saved the proposal. The focused radio displayed a 2 px solid outline on its entire label. The focused save button displayed a 3 px solid outline. Both layouts fit their viewport width.

Changing the amount to “36 dollars and 114 cents” removed the shortcut from the request form. Editing the same amount within an open picker removed the price choices and disabled saving. The revised message gives a concrete format example and offers editing the request or choosing another source. In the read-only citation flow it offers switching sources or entering a structured price. Correcting the text to “14 cents” restored the complete choice without discarding the rest of the request. The example $24.50 is solely instructional and never appears as a selectable quote.

Chromium 151.0.7922.34 used the built client, a real local HTTP room authority and file-backed SQLite. The offline provider binding advertised the selection workflow but failed on any attempted reservation or inference. Both counters remained zero. Each capture contains only the application dialog. Browser chrome, room URLs and session credentials are outside its crop.

The [machine-readable observations](images/browser-results.json) identify the checked commit. The automatic interpreter is unchanged from the version 21.2 research implementation. The presentation-only correction changed the price chooser and its browser test. A checkout of that implementation with its dependencies and Chromium installed can reproduce the captures after `npm run build`. Run `node docs/visual-qa/price-confirmation/verify.mjs . /tmp/intentforge-price-ui` from the repository root. This verifies local browser behavior at the two recorded dimensions.
