import assert from "node:assert/strict";

export async function concurrencyShowcase({ page, base, ok }) {
  const organizer = await page();
  let bookingSession, ownerSession;
  const previews = [];
  try {
    organizer.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      const token = request.headers().authorization;
      if (path.endsWith("/approve")) ownerSession = token;
      if (path.endsWith("/register")) bookingSession = token;
      if (path.endsWith("/preview")) previews.push(request.postDataJSON());
    });
    await organizer.goto(base + "/collaboration");
    await organizer.getByText("$6 to spare", { exact: true }).waitFor();
    const admission = await organizer.evaluate(() => ({
      isolated: JSON.parse(
        sessionStorage.getItem("intentforge.collaboration.active-room.v1"),
      ).roomId,
      ordinary: sessionStorage.getItem("intentforge.active-room.v1"),
      guided: sessionStorage.getItem("intentforge.tour.active-room.v1"),
    }));
    assert.equal(admission.ordinary, null);
    assert.equal(admission.guided, null);
    await organizer
      .getByRole("button", { name: "Approve for later application" })
      .click();
    const book = organizer.getByRole("button", {
      name: "Book four paid places",
    });
    await book.waitFor();
    await organizer.waitForFunction(
      () => document.activeElement?.id === "desk-book",
    );
    // Drop the reply after a real write. The second session must resume exactly four bookings.
    await organizer.route(
      "**/register",
      async (route) => {
        assert.ok((await route.fetch()).ok());
        await route.abort("connectionreset");
      },
      { times: 1 },
    );
    await book.click();
    await organizer.getByRole("alert").waitFor();
    await organizer.reload();
    await organizer
      .getByRole("button", { name: "Finish the four bookings" })
      .click();
    const apply = organizer.getByRole("button", {
      name: "Try applying the approval",
    });
    await apply.waitFor();
    await organizer.waitForFunction(
      () => document.activeElement?.id === "organizer-apply",
    );
    assert.ok(
      ownerSession && bookingSession && ownerSession !== bookingSession,
      "The booking desk and organizer authenticate independently.",
    );
    const stateUrl = base + "/api/rooms/" + admission.isolated + "/state";
    const stateFor = async (token) => {
      const res = await organizer.request.get(stateUrl, {
        headers: { Authorization: token },
      });
      assert.ok(res.ok());
      return res.json();
    };
    const [owner, desk] = await Promise.all([
      stateFor(ownerSession),
      stateFor(bookingSession),
    ]);
    assert.equal(owner.roomId, desk.roomId);
    assert.notEqual(owner.actor.id, desk.actor.id);
    assert.equal(owner.actor.role, "owner");
    assert.equal(desk.actor.role, "editor");
    assert.equal(owner.approvals.length, 1);
    assert.equal(owner.registrations.length, 4);
    assert.ok(
      owner.registrations.every(
        (r) => r.status === "confirmed" && r.quotedPriceCents === 2500,
      ),
    );
    assert.equal(owner.spec.priceCents, 2500);
    const refusal = organizer.waitForResponse((r) =>
      r.url().endsWith("/apply"),
    );
    await apply.click();
    const blocked = await refusal;
    assert.equal(blocked.status(), 409);
    assert.equal((await blocked.json()).error.code, "stale_evidence");
    const recheck = organizer.getByRole("button", {
      name: "Review with current bookings",
    });
    await recheck.waitFor();
    await organizer.waitForFunction(
      () => document.activeElement?.id === "organizer-recheck",
    );
    await recheck.click();
    await organizer.getByText("$2 short", { exact: true }).waitFor();
    await organizer.waitForFunction(
      () => document.activeElement?.id === "concurrent-result",
    );
    assert.deepEqual(
      previews[1],
      previews.at(-1),
      "Fresh review pins exactly the same requested price and resolution.",
    );
    const final = await stateFor(ownerSession);
    assert.equal(final.head, owner.head);
    assert.equal(final.spec.priceCents, 2500);
    assert.deepEqual(final.registrations, owner.registrations);
    await organizer.reload();
    await organizer.getByText("$2 short", { exact: true }).waitFor();
    await organizer
      .getByText("Inspect the server response", { exact: true })
      .click();
    await organizer
      .getByText(/Candidate identity unchanged · Evidence identity changed/)
      .waitFor();
    await organizer
      .getByRole("link", { name: "How an approval is checked" })
      .click();
    await organizer
      .locator("#trace-detail")
      .getByRole("link", {
        name: /Approval and stale-evidence checks/,
      })
      .waitFor();
    assert.equal(
      await organizer
        .getByRole("button", { name: /Exact approval/ })
        .getAttribute("aria-pressed"),
      "true",
    );
    await organizer.waitForFunction(() => {
      const detail = document.getElementById("trace-detail");
      if (!detail || document.activeElement !== detail) return false;
      const top = detail.getBoundingClientRect().top;
      return top >= -1 && top < innerHeight / 2;
    });
    const workspaceState = organizer.waitForResponse(
      (response) => response.url() === stateUrl && response.ok(),
    );
    await organizer.getByRole("link", { name: "Full workspace" }).click();
    assert.equal(
      new URL(organizer.url()).searchParams.get("from"),
      "collaboration",
    );
    const workspace = await (await workspaceState).json();
    assert.equal(workspace.roomId, owner.roomId);
    assert.deepEqual(workspace.registrations, owner.registrations);
    ok(
      "Two authenticated sessions share four real old-price bookings. A lost booking response and reload preserve exactly four quotes. The server rejects the obsolete approval, and the unchanged candidate recalculates from +$6 to −$2.",
    );
  } finally {
    await organizer.context().close();
  }
}
