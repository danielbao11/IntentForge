# From two requests to one decision

At the time of this review, the overview introduced the problem of combining AI-assisted edits and linked to the earlier 63-second film. The proof sheet shows the agreement at risk, each contributor’s edit and the combined result. Reading the overview and interacting with the engineering calculation allocate no room and use no model quota. [Overview](https://intentforge.danielb292749.workers.dev/) · [Desktop screenshot](overview.jpg)

The guided room opens with the visitor as organizer of a community learning workshop. Its original registration app accepts bookings at $25. Each individual check sends just that contributor’s proposal to the authority. The visitor can compare both, review a tradeoff and approve it. Between steps, a new booking or a revised source can invalidate the figures. [Organizer view](organizer.jpg) · [Compare the edits](https://intentforge.danielb292749.workers.dev/tour?view=comparison)

The engineering view asks how a price decision changes if people book while it is being reviewed. Select four earlier bookings to see four tickets at $25 and 24 at $27 yield $748 against $750 in costs. It links directly to the transactional approval and the experiment. [Try the calculation](https://intentforge.danielb292749.workers.dev/under-the-hood) · [Phone screenshot](bookings.jpg)

## Three paths a reviewer can enter directly

- [Maya’s clarification](https://intentforge.danielb292749.workers.dev/tour?view=requests#clarification) opens the original discussion. After approving a tradeoff, the ticket-price history links back to the same contributors and agreement.
- [The booking desk](https://intentforge.danielb292749.workers.dev/collaboration) uses a second authorized session. A visitor approves future $27 tickets and the desk saves four $25 bookings. The server rejects the old approval and rechecking shows a $2 shortfall. [Two-session result](booking-desk.jpg)
- [The form change](https://intentforge.danielb292749.workers.dev/form-evolution) adds an optional question through a structured proposal. Restore the earlier form and the attendee’s answer and ticket price remain readable beside the earlier booking. [Restored form and saved answer](restored-form.jpg)

First-visit inspection uncovered a broken link into the clarification thread. Only invitation fragments are now cleared when the room opens. The booking-desk view moves keyboard focus to the next action when control passes between roles. On the phone, the form example shows the saved answer next to the restoration decision. A signed-out touch check then caught a workspace menu extending beyond the phone viewport. Its mobile positioning now anchors the menu to the right edge of the trigger. The regression follows the return link back to the same example room.

## Checks

- Ran the original-to-updated workflow at 1440 × 900, 1280 × 800, 768 × 1024 and 390 × 844. At each size an organizer approved the $27 option, booked a new attendee at $27 and reopened the existing booking. The workspace and engineering navigation preserved the guided room.
- An earlier phone layout put the registration control ahead of the request comparison. A keyboard-accessible shortcut now moves straight to the agreement and requests. A separate tablet pass corrected wrapping in the workspace navigation.
- The exported calculator initially opened from disk in Chrome but gave a blank page in a file preview with an opaque origin. Navigation now uses the export's declared base URL. Both offline opening modes recalculate the four-booking shortfall and retain the correct link to the live workspace.
- Browser regressions cover all three resolutions, an original $25 booking surviving approval, changed sources and revisions, direct entry without applying a change, and the viewer’s restricted workspace controls. Run `npm run build && npm run test:browser` with the local prerequisites in the [engineering notes](../../../ENGINEERING_NOTES.md). [Overview checks](../../../../tests/browser-overview.mjs) · [Tour checks](../../../../tests/browser-tour-orientation.mjs) · [Engineering and workspace entry checks](../../../../tests/browser-reviewer-entry.mjs)

These are scripted and heuristic observations. Time to understanding and completion by unfamiliar people has not been measured.
