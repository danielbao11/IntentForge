import assert from "node:assert/strict";

const tourSession = "intentforge.tour.active-room.v1";

async function roomState(tab) {
  return tab.evaluate(async (key) => {
    const { roomId, token } = JSON.parse(sessionStorage.getItem(key));
    const response = await fetch("/api/rooms/" + roomId + "/state", {
      headers: { Authorization: "Bearer " + token },
    });
    if (!response.ok) throw new Error("Could not inspect the current room.");
    return response.json();
  }, tourSession);
}

export async function firstUse({ page, base, ok }) {
  const cases = [
    { select: "Raise the ticket to $27", price: 2700, free: 12, cost: 75000 },
    { select: "Offer 10 free places", price: 2500, free: 10, cost: 75000 },
    { select: "Limit costs to $700", price: 2500, free: 12, cost: 70000 },
  ];
  for (const [index, scenario] of cases.entries()) {
    const tab = await page();
    try {
      if (index === 1) await tab.setViewportSize({ width: 390, height: 844 });
      const paths = [];
      tab.on("request", (r) => {
        const path = new URL(r.url()).pathname;
        if (path.startsWith("/api/")) paths.push(path);
      });
      await tab.goto(base);
      const start = tab.getByRole("link", { name: "Try the interactive demo" });
      await start.waitFor();
      assert.equal(await start.getAttribute("href"), "/tour");
      assert.deepEqual(
        paths,
        [],
        "Opening the introduction must not allocate a room.",
      );
      assert.equal(await tab.getByLabel("Attendee name").count(), 0);
      await start.click();
      const compare = tab.getByRole("button", {
        name: "Compare their requests",
      });
      await compare.waitFor();
      assert.equal((await roomState(tab)).head, 1);
      await compare.click();
      await tab.locator(".tour-combined").waitFor();
      assert.match(
        await tab.locator(".tour-combined").innerText(),
        /\$50 short/,
      );
      const singles = await tab.locator(".tour-alone").allInnerTexts();
      assert.equal(singles.length, 2);
      for (const label of ["Maya", "Leo"])
        assert.ok(
          singles.some(
            (text) => text.includes(label) && text.includes("$50 to spare"),
          ),
        );
      const before = await roomState(tab);
      assert.equal(before.registrations.length, 1);
      assert.equal(before.registrations[0].creationRevision, 1);
      assert.equal(before.registrations[0].quotedPriceCents, 0);
      if (index === 0) {
        await tab.reload();
        await tab.locator(".tour-combined").waitFor();
        assert.equal((await roomState(tab)).roomId, before.roomId);
      }
      await tab.getByRole("button", { name: "Explore the tradeoffs" }).click();
      const approve = tab.getByRole("button", {
        name: "Approve and update the app",
      });
      assert.ok(await approve.isDisabled());
      await tab
        .getByRole("button", {
          name: new RegExp(scenario.select.replace("$", "\\$")),
        })
        .click();
      await tab.waitForFunction(() =>
        document
          .querySelector(".tour-resolution")
          ?.textContent?.includes("These terms cover"),
      );
      if (index === 1) {
        const panel = tab.getByRole("region", { name: "Reviewed terms" });
        assert.ok(await panel.evaluate((el) => el === document.activeElement));
        const bounds = await panel.boundingBox();
        assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height <= 844);
      }
      assert.equal(
        (await roomState(tab)).head,
        1,
        "Reviewing an option must not apply it.",
      );
      await approve.click();
      await tab
        .getByRole("heading", { name: "The registration app is updated." })
        .waitFor();
      const after = await roomState(tab);
      assert.equal(after.head, 2);
      assert.equal(after.spec.freePlaces, scenario.free);
      assert.equal(after.spec.priceCents, scenario.price);
      assert.equal(after.spec.expenseCents, scenario.cost);
      assert.deepEqual(after.registrations, before.registrations);
      assert.ok(after.revisions.at(-1).proposalIds.includes("maya-access"));
      assert.ok(after.revisions.at(-1).proposalIds.includes("leo-cost"));
      if (index === 0) {
        await tab.getByLabel("Attendee name").fill("Fictional reviewer");
        await tab.getByRole("button", { name: "Reserve place" }).click();
        await tab.getByText(/Registered · Fictional reviewer/).waitFor();
        await tab.reload();
        await tab
          .getByRole("link", { name: "Continue in this workspace" })
          .click();
        await tab.getByRole("button", { name: /Records 2/ }).click();
        await tab.getByText("Fictional reviewer", { exact: true }).waitFor();
        const continued = await roomState(tab);
        assert.equal(continued.roomId, before.roomId);
        assert.equal(
          continued.registrations.find((r) => r.name === "Fictional reviewer")
            .quotedPriceCents,
          2700,
        );
      }
      assert.ok(
        !paths.some((path) => path.endsWith("/interpret")),
        "The prepared example must never call the interpreter.",
      );
      ok(
        "First-time visitor reviews and applies " +
          scenario.select +
          " with original records intact",
      );
    } finally {
      await tab.context().close();
    }
  }
  const tab = await page();
  try {
    await tab.goto(base + "/tour");
    await tab.getByRole("button", { name: "Compare their requests" }).click();
    await tab.getByRole("button", { name: "Explore the tradeoffs" }).click();
    await tab.getByRole("button", { name: /Raise the ticket to \$27/ }).click();
    // Four bookings arrive after preview but before approval reaches the server.
    await tab.route(
      "**/approve",
      async (route) => {
        const headers = {
          "Content-Type": "application/json",
          Authorization: route.request().headers().authorization,
        };
        const endpoint = route
          .request()
          .url()
          .replace(/approve$/, "register");
        for (let i = 0; i < 4; i++) {
          const response = await tab.request.post(endpoint, {
            headers: { ...headers, "Idempotency-Key": crypto.randomUUID() },
            data: {
              name: "Fictional prior booking " + i,
              ticketTier: "paid",
              head: 1,
              quotedPriceCents: 2500,
              answers: {},
            },
          });
          assert.equal(response.status(), 200);
        }
        await route.continue();
      },
      { times: 1 },
    );
    const receipt = tab.waitForResponse((r) => r.url().endsWith("/approve"));
    await tab
      .getByRole("button", { name: "Approve and update the app" })
      .click();
    assert.equal((await receipt).status(), 409);
    await tab.getByRole("button", { name: "Recheck the requests" }).click();
    const recheck = await tab.locator(".tour-recheck").innerText();
    assert.match(recheck, /\$6 to spare/);
    assert.match(recheck, /\$748/);
    assert.match(recheck, /\$2 short/);
    await tab.getByRole("button", { name: "Explore the tradeoffs" }).click();
    const next = tab.getByRole("button", { name: /Raise the ticket to \$28/ });
    await next.waitFor();
    const unchanged = await roomState(tab);
    assert.equal(unchanged.head, 1);
    assert.equal(
      unchanged.registrations.filter((r) => r.quotedPriceCents === 2500).length,
      4,
    );
    ok(
      "Changed booking evidence blocks the old guided approval and recalculates the ticket alternative",
    );
  } finally {
    await tab.context().close();
  }
}
