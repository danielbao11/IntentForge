import assert from "node:assert/strict";
import { tourOrientation } from "./browser-tour-orientation.mjs";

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
  await tourOrientation({ page, base, ok, roomState });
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
      const initial = await roomState(tab);
      assert.equal(initial.head, 1);
      assert.equal(initial.registrations[0].name, "Jo Park");
      assert.match(
        await tab.locator(".tour-start-plan").innerText(),
        /\$150 to spare/,
      );
      await tab.getByText(/Jo Park already has a free place/).waitFor();
      await compare.click();
      await tab.locator(".tour-combined").waitFor();
      assert.match(
        await tab.locator(".tour-combined").innerText(),
        /\$50 short/,
      );
      assert.match(
        await tab.locator(".tour-original").innerText(),
        /\$150 to spare/,
      );
      const singles = await tab.locator(".tour-individual").allInnerTexts();
      assert.equal(singles.length, 2);
      for (const label of ["Maya", "Leo"])
        assert.ok(
          singles.some(
            (text) => text.includes(label) && text.includes("$50 to spare"),
          ),
        );
      if (index <= 1) {
        const combined = tab.locator(".tour-combined");
        const scales = await tab
          .locator(".tour-balance-scale")
          .evaluateAll((tracks) =>
            tracks.map((track) => {
              const { left, width } = track.getBoundingClientRect();
              const bar = track.firstElementChild.getBoundingClientRect();
              return {
                zero: left + width / 2,
                start: bar.left,
                end: bar.right,
                length: bar.width,
              };
            }),
          );
        const [original, maya, leo, both] = scales;
        assert.equal(scales.length, 4);
        for (const value of scales)
          assert.ok(Math.abs(value.zero - original.zero) < 1);
        for (const value of [original, maya, leo])
          assert.ok(Math.abs(value.start - value.zero) < 1);
        assert.ok(Math.abs(both.end - both.zero) < 1);
        for (const value of [maya, leo, both])
          assert.ok(Math.abs(value.length * 3 - original.length) < 1);
        assert.equal(await tab.locator(".tour-source-row:visible").count(), 0);
        assert.match(
          await combined.innerText(),
          /reduce the original balance by \$200/,
        );
        for (const [name, requestId, edit, amount] of [
          ["Maya", "maya-access", "8 → 12", "$700"],
          ["Leo", "leo-cost", "$650 → $750", "$750"],
        ]) {
          const author = tab.getByRole("button", {
            name: name + "’s request alone",
          });
          await author.focus();
          await tab.keyboard.press("Enter");
          assert.equal(await author.getAttribute("aria-expanded"), "true");
          const source = tab.locator(".tour-source-row:visible");
          assert.equal(await source.count(), 1);
          const request = initial.proposals.find((p) => p.id === requestId);
          assert.equal(
            await source.locator("blockquote").innerText(),
            "“" + request.request + "”",
          );
          assert.ok((await source.innerText()).includes(edit));
          const sourceDoc = initial.sourceHistory.find(
            (doc) =>
              doc.id === request.sourceIds[0] &&
              doc.version === request.sourceVersions[doc.id],
          );
          await source
            .getByText(sourceDoc.title + " · cited source", { exact: true })
            .click();
          assert.ok((await source.innerText()).includes(sourceDoc.text));
          await author.focus();
          const matched = combined.locator("[data-highlighted]");
          assert.equal(await matched.count(), 1);
          assert.ok((await matched.innerText()).includes(amount));
        }
        await tab.keyboard.press("Enter");
        assert.equal(await tab.locator(".tour-source-row:visible").count(), 0);
        assert.equal(await combined.locator("[data-highlighted]").count(), 0);
        const equation = tab.getByText("Check the calculation", {
          exact: true,
        });
        await equation.click();
        assert.match(
          await combined.innerText(),
          /28 paid places × \$25 = \$700/,
        );
      }
      const before = await roomState(tab);
      assert.deepEqual(before.registrations, initial.registrations);
      assert.equal(before.dataVersion, initial.dataVersion);
      assert.equal(before.head, initial.head);
      assert.equal(before.registrations.length, 1);
      assert.equal(before.registrations[0].creationRevision, 1);
      assert.equal(before.registrations[0].quotedPriceCents, 0);
      if (index === 0) {
        await tab.reload();
        await tab.locator(".tour-combined").waitFor();
        assert.equal((await roomState(tab)).roomId, before.roomId);
      }
      await tab
        .getByRole("button", { name: "See ways to cover the shortfall" })
        .click();
      const approve = tab.getByRole("button", {
        name: "Approve and update the app",
      });
      assert.equal(
        await approve.count(),
        0,
        "Approval is only offered after the visitor chooses an option.",
      );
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
        const panel = tab.getByRole("region", { name: "Option preview" });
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
      if (index === 1) {
        const approvalLink = tab.getByRole("link", {
          name: "How the server checks an approval",
        });
        await approvalLink.click();
        const selected = tab.getByRole("button", {
          name: /Exact approval/,
          pressed: true,
        });
        await selected.waitFor();
        await tab
          .getByText(/This worked example follows Maya’s prepared request/)
          .waitFor();
        await tab
          .getByRole("link", { name: "Approval and stale-evidence checks" })
          .waitFor();
        assert.equal((await roomState(tab)).spec.priceCents, scenario.price);
      }
      if (index === 0) {
        const openForm = tab.getByRole("button", {
          name: "Try the updated form",
        });
        const openBooking = tab.getByRole("button", {
          name: "View Jo Park’s booking",
        });
        const receipt = tab.locator(".tour-receipt");
        assert.match(
          await receipt.innerText(),
          /\$6 to spare if all places fill/,
        );
        await openForm.click();
        await tab.getByLabel("Attendee name").fill("Fictional reviewer");
        await openBooking.click();
        const saved = tab
          .locator(".record-list li")
          .filter({ hasText: "Jo Park" });
        await saved.waitFor();
        assert.ok(await saved.evaluate((el) => el === document.activeElement));
        await tab.getByLabel("Filter records").selectOption("waitlisted");
        await tab.getByText("No matching records").waitFor();
        await openBooking.click();
        await saved.waitFor();
        assert.ok(await saved.evaluate((el) => el === document.activeElement));
        await openForm.click();
        assert.equal(
          await tab.getByLabel("Attendee name").inputValue(),
          "Fictional reviewer",
        );
        await tab.getByRole("button", { name: "Reserve place" }).click();
        await tab.getByText(/Registered · Fictional reviewer/).waitFor();
        await tab.reload();
        await receipt.waitFor();
        assert.match(
          await receipt.innerText(),
          /\$6 to spare if all places fill/,
        );
        await tab
          .getByRole("link", { name: "Open the full workspace" })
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
    await tab
      .getByRole("button", { name: "See ways to cover the shortfall" })
      .click();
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
    await tab
      .getByRole("button", { name: "See ways to cover the shortfall" })
      .click();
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
