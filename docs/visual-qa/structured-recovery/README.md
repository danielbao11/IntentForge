# Recover a request with its evidence

The request referred to an approved workshop total in the production sheet. In the earlier interface, a saved interpretation error offered a price shortcut even on this cost request. Opening a revision took the contributor back to interpretation. The updated request leads directly to a structured edit with the source still in view.

![A failed cost request, its linked production sheet and the action to choose a field and value](failed-request.png)

The contributor entered $683.42 and selected the sentence giving the total. The earlier $650 estimate was visible alongside it. The browser left the amount and supporting passage unselected until the contributor chose them. The independent SQLite authority stored the operation, exact quote, document version and author on a pending revision. The accepted expense stayed at $650. The preview calculated a $116.58 surplus.

![Desktop structured expense draft showing the chosen quote and the older estimate](edit-desktop.png)

At phone width the dialog scrolls to the submission button. The revised layout shows the editable request once and keeps the named source expanded during recovery. A contributor can reopen the original request from its revision history. The same workflow completed at 1440 × 900, 1280 × 800, 768 × 1024 and 390 × 844. The browser reported no horizontal page overflow or uncaught errors. [Phone screenshot](edit-phone.png) · [Viewport observations](viewports.json)

This capture used a real local room, a fictional estimate and a deliberately incomplete model-output fixture. The source selection and saved draft used the ordinary HTTP/SQLite implementation. The browser test also covers keyboard focus, preservation of the earlier version and the absence of additional model requests during recovery. [Browser regression](../../../tests/browser-failed-request.mjs) · [314-case known-answer recovery](../../../eval/structured-recovery-314)
