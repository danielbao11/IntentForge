import assert from "node:assert/strict";

export async function tourOrientation({ page, base, ok, roomState }) {
  const tab = await page();
  const previews = [];
  const writes = [];
  tab.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !path.startsWith("/api/rooms")) return;
    if (path.endsWith("/preview")) previews.push(request.postDataJSON());
    else writes.push(path.split("/").at(-1));
  });
  try {
    await tab.goto(base + "/tour?view=comparison");
    await tab
      .locator(".tour-combined")
      .getByText("$50 short", { exact: true })
      .waitFor();
    const initial = await roomState(tab);
    assert.deepEqual(writes, ["rooms"]);
    assert.equal(initial.head, 1);
    assert.deepEqual(previews.at(-1).proposalIds, ["maya-access", "leo-cost"]);
    await tab.goto(base + "/tour?view=requests");
    await tab
      .getByRole("heading", { name: "You’re the workshop organizer." })
      .waitFor();
    const app = tab.getByRole("region", {
      name: "Current registration application",
    });
    await app.getByRole("heading", { name: initial.spec.title }).waitFor();
    await app
      .getByRole("button", { name: "Open registration and bookings" })
      .click();
    for (const [name, id] of [
      ["Maya", "maya-access"],
      ["Leo", "leo-cost"],
    ]) {
      await tab
        .getByRole("button", { name: "Check " + name + "’s request alone" })
        .click();
      await tab
        .locator("#alone-" + id)
        .getByText("$50 to spare at full capacity.")
        .waitFor();
      await app
        .getByText("Requested by " + name, { exact: true })
        .first()
        .waitFor();
      assert.deepEqual(previews.at(-1).proposalIds, [id]);
    }
    assert.deepEqual(writes, ["rooms"]);
    await app.getByLabel("Attendee name").fill("Rae Hill");
    await app
      .getByRole("button", { name: "Reserve place", exact: true })
      .click();
    await app.getByText(/Registered · Rae Hill · \$25/).waitFor();
    await tab
      .getByText(
        "The workshop changed. Check this request again for its current result.",
      )
      .waitFor();
    await tab.goto(base + "/tour?view=options");
    const price = tab.getByRole("button", { name: /Raise the ticket to \$27/ });
    await price.waitFor();
    assert.equal(await price.getAttribute("aria-pressed"), "false");
    assert.equal(
      await tab
        .getByRole("button", { name: "Approve and update the app" })
        .count(),
      0,
    );
    await price.click();
    await tab
      .getByRole("region", { name: "Option preview" })
      .getByText(/\$4 to spare/)
      .waitFor();
    assert.deepEqual(writes, ["rooms", "register"]);
    // Hold one request open in another tab for the same organizer.
    const observer = await tab.context().newPage();
    const sessionKey = "intentforge.tour.active-room.v1";
    const session = await tab.evaluate(
      (key) => sessionStorage.getItem(key),
      sessionKey,
    );
    await observer.addInitScript(
      ([key, value]) => sessionStorage.setItem(key, value),
      [sessionKey, session],
    );
    await observer.goto(base + "/tour?view=requests");
    await observer
      .getByRole("button", { name: "Check Maya’s request alone" })
      .click();
    await observer.getByText("$50 to spare at full capacity.").waitFor();
    await tab
      .getByRole("button", { name: "Approve and update the app" })
      .click();
    await tab
      .getByRole("heading", { name: "The registration app is updated." })
      .waitFor();
    const approved = await roomState(tab);
    await observer
      .getByRole("heading", { name: "The registration app is updated." })
      .waitFor();
    assert.equal(
      await observer.locator(".tour-single-result:visible").count(),
      0,
    );
    assert.equal(approved.roomId, initial.roomId);
    assert.equal(approved.head, 2);
    assert.equal(approved.spec.priceCents, 2700);
    assert.equal(
      approved.registrations.find((r) => r.name === "Rae Hill")
        .quotedPriceCents,
      2500,
    );
    await tab.goto(base + "/tour?view=comparison");
    await tab
      .getByRole("heading", { name: "The registration app is updated." })
      .waitFor();
    assert.deepEqual(writes, ["rooms", "register", "approve", "apply"]);
    ok(
      "Direct tour visits preserve the room. Individual previews change no state. A booking in the original app reduces the ticket resolution to $4 and keeps its $25 quote after approval.",
    );
  } finally {
    await tab.context().close();
  }
  const phone = await page();
  try {
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(base + "/tour");
    const jump = phone.getByRole("link", { name: "Review the two requests" });
    await jump.focus();
    await phone.keyboard.press("Enter");
    const requests = phone.getByRole("region", {
      name: "Team agreement and requested changes",
    });
    assert.equal(
      await requests.evaluate((el) => document.activeElement === el),
      true,
    );
    await requests
      .getByRole("button", { name: "Check Leo’s request alone" })
      .click();
    await requests.getByText("$50 to spare at full capacity.").waitFor();
    const status = await phone.evaluate(async () => {
      const { roomId, token } = JSON.parse(
        sessionStorage.getItem("intentforge.tour.active-room.v1"),
      );
      const response = await fetch("/api/rooms/" + roomId + "/source", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          id: "cost-note",
          title: "Expense update",
          version: 1,
          text: "The revised workshop cost is $780.",
        }),
      });
      return response.status;
    });
    assert.equal(status, 200);
    await phone
      .getByRole("heading", { name: "This example has changed." })
      .waitFor();
    assert.equal(await phone.locator(".tour-single-result:visible").count(), 0);
    ok(
      "The phone shortcut focuses the agreement and requests. Updating a cited source retires the earlier individual estimate.",
    );
  } finally {
    await phone.context().close();
  }
}
