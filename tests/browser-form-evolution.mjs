import assert from "node:assert/strict";

export async function formEvolution({ page, base, ok }) {
  const tab = await page();
  const writes = [];
  tab.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (r.method() === "POST" && path.startsWith("/api/"))
      writes.push(path.split("/").at(-1));
  });
  const state = () =>
    tab.evaluate(async () => {
      const { roomId, token } = JSON.parse(
        sessionStorage.getItem("intentforge.form-evolution.active-room.v1"),
      );
      const response = await fetch("/api/rooms/" + roomId + "/state", {
        headers: { Authorization: "Bearer " + token },
      });
      if (!response.ok) throw Error("Cannot read the isolated form room.");
      return response.json();
    });
  const button = (label) =>
    tab.getByRole("button", { name: label, exact: true });
  try {
    await tab.setViewportSize({ width: 390, height: 844 });
    await tab.goto(base + "/workspace");
    await tab.getByLabel("Attendee name").waitFor();
    const normalId = await tab.evaluate(
      () =>
        JSON.parse(sessionStorage.getItem("intentforge.active-room.v1")).roomId,
    );
    writes.length = 0;
    await tab.goto(base + "/form-evolution");
    await button("Submit and preview question").waitFor();
    const before = await state();
    assert.notEqual(before.roomId, normalId);
    assert.deepEqual(writes, ["rooms"]);
    assert.equal(before.registrations[0].name, "Jo Park");
    assert.equal(await tab.getByLabel(/Experience level/).count(), 0);
    await button("Submit and preview question").click();
    await button("Approve and add question").waitFor();
    const proposed = await state();
    const proposal = proposed.proposals.find((p) =>
      p.ops.some((op) => op.op === "addField"),
    );
    assert.equal(proposal.author.id, before.actor.id);
    assert.equal(proposal.mode, "curated");
    assert.equal(proposal.sourceVersions.brief, 1);
    assert.equal(proposed.head, before.head);
    assert.equal(proposed.spec.fields.length, 0);
    assert.deepEqual(
      await tab
        .getByLabel(/Experience level/)
        .locator("option")
        .allTextContents(),
      ["Choose an option", "Beginner", "Some experience", "Advanced"],
    );
    await button("Back to current app").click();
    await tab.getByLabel("Attendee name").fill("Remy Before");
    await button("Reserve place").click();
    await tab.getByText(/Registered · Remy Before/).waitFor();
    await button("Refresh preview").click();
    await button("Approve and add question").waitFor();
    await tab.reload();
    await button("Review submitted question").click();
    await button("Approve and add question").click();
    await tab
      .getByRole("heading", { name: "The question is on the form" })
      .waitFor();
    const applied = await state();
    assert.deepEqual(applied.spec.fields[0], proposal.ops[0].field);
    assert.deepEqual(applied.registrations[0], before.registrations[0]);
    await button("Try the updated form").click();
    await tab.getByLabel("Attendee name").fill("Casey Vale");
    await tab.getByLabel(/Experience level/).selectOption("Some experience");
    await button("Reserve place").click();
    const ledger = tab.getByRole("region", {
      name: "What each attendee submitted",
    });
    await ledger
      .getByRole("row", { name: /Casey Vale.*\$25.*Some experience/ })
      .waitFor();
    await tab
      .getByText(/Casey Vale saved “Some experience” with a \$25 booking/)
      .waitFor();
    await tab.getByRole("link", { name: "Compare saved answers" }).click();
    assert.equal(new URL(tab.url()).hash, "#answer-ledger-title");
    await tab.reload();
    await ledger
      .getByRole("row", { name: /Casey Vale.*\$25.*Some experience/ })
      .waitFor();
    const booked = await state();
    await button("Preview restoring the original form").click();
    await button("Approve restoration").waitFor();
    assert.equal(await tab.getByLabel(/Experience level/).count(), 0);
    assert.equal((await state()).head, applied.head);
    await tab.route(
      "**/apply",
      async (route) => {
        assert.equal((await route.fetch()).ok(), true);
        await route.abort("connectionreset");
      },
      { times: 1 },
    );
    await button("Approve restoration").click();
    await tab
      .getByRole("heading", { name: "Original form restored" })
      .waitFor();
    await tab.reload();
    await tab
      .getByRole("heading", { name: "Original form restored" })
      .waitFor();
    const restored = await state();
    assert.deepEqual(restored.spec.fields, before.spec.fields);
    assert.deepEqual(restored.registrations, booked.registrations);
    assert.ok(
      restored.registrations.some(
        (r) =>
          r.answers.experience === "Some experience" &&
          r.quotedPriceCents === 2500,
      ),
    );
    await ledger
      .getByRole("row", { name: /Jo Park.*\$0.*Question wasn’t on the form/ })
      .waitFor();
    await button("Records 3").click();
    await tab
      .locator(".record-list li")
      .filter({ hasText: "Casey Vale" })
      .getByText("Some experience")
      .waitFor();
    const menu = () => tab.getByRole("button", { name: /Menu/ }).click();
    await menu();
    await tab.getByRole("link", { name: "Full workspace" }).click();
    await tab.getByRole("heading", { name: "Workshop planning" }).waitFor();
    assert.equal(new URL(tab.url()).search, "?from=form-evolution");
    await button("Records 3").click();
    await tab
      .locator(".record-list li")
      .filter({ hasText: "Casey Vale" })
      .getByText("Some experience")
      .waitFor();
    await menu();
    await tab.getByRole("link", { name: "Return to form example" }).click();
    await tab
      .getByRole("heading", { name: "Original form restored" })
      .waitFor();
    assert.equal((await state()).roomId, before.roomId);
    await tab
      .getByRole("link", { name: /See how an approved change is saved/ })
      .click();
    await tab
      .locator("#trace-detail")
      .getByRole("link", {
        name: /Room transaction and retry handling/,
      })
      .waitFor();
    assert.equal(
      await tab
        .getByRole("button", { name: /Application update/ })
        .getAttribute("aria-pressed"),
      "true",
    );
    await tab.waitForFunction(() => {
      const detail = document.getElementById("trace-detail");
      if (!detail || document.activeElement !== detail) return false;
      const top = detail.getBoundingClientRect().top;
      return top >= -1 && top < innerHeight / 2;
    });
    // A direct link from the capability index must seed the appropriate
    // guided workshop even when its walkthrough has never been opened.
    const guidedCreation = tab.waitForRequest(
      (r) =>
        r.method() === "POST" && new URL(r.url()).pathname === "/api/rooms",
    );
    await tab.goto(base + "/workspace?from=tour&inspect=price");
    assert.equal((await guidedCreation).postDataJSON().template, "guided");
    await tab.getByRole("dialog").waitFor();
    await tab.goto(base + "/tour");
    await tab.getByRole("button", { name: "Compare their requests" }).waitFor();
    await tab.goto(base + "/workspace");
    await button("Records 0").waitFor();
    assert.equal(
      await tab.evaluate(
        () =>
          JSON.parse(sessionStorage.getItem("intentforge.active-room.v1"))
            .roomId,
      ),
      normalId,
    );
    assert.equal(writes.filter((x) => x === "propose").length, 1);
    assert.equal(writes.filter((x) => x === "restore").length, 1);
    assert.equal(writes.filter((x) => x === "interpret").length, 0);
    const phone = await tab
      .context()
      .browser()
      .newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      });
    const interrupted = await phone.newPage();
    try {
      let originalId;
      await interrupted.route(
        "**/api/rooms",
        async (route) => {
          const accepted = await route.fetch();
          assert.equal(accepted.ok(), true);
          originalId = (await accepted.json()).roomId;
          await route.abort("connectionreset");
        },
        { times: 1 },
      );
      await interrupted.goto(base + "/form-evolution");
      await interrupted
        .getByRole("heading", { name: "Workshop unavailable" })
        .waitFor();
      const toggle = interrupted.getByRole("button", { name: /Menu/ });
      await toggle.tap();
      await interrupted.getByRole("link", { name: "Full workspace" }).tap();
      await interrupted
        .getByRole("heading", { name: "Workshop planning" })
        .waitFor();
      await toggle.tap();
      const nav = interrupted.getByRole("navigation", { name: "Project" });
      assert.equal(
        await nav.getByRole("link").evaluateAll((links) =>
          links.every((link) => {
            const r = link.getBoundingClientRect();
            return r.left >= 0 && r.right <= window.visualViewport.width;
          }),
        ),
        true,
        "Every menu link must fit the visual viewport on a touch phone.",
      );
      await nav.getByRole("link", { name: "Under the hood" }).tap();
      assert.equal(new URL(interrupted.url()).search, "?from=form-evolution");
      await toggle.tap();
      await nav.getByRole("link", { name: "Full workspace" }).tap();
      await interrupted.getByRole("button", { name: "Records 1" }).waitFor();
      await toggle.tap();
      await nav.getByRole("link", { name: "Return to form example" }).tap();
      await interrupted
        .getByRole("button", { name: "Submit and preview question" })
        .waitFor();
      assert.equal(
        await interrupted.evaluate(
          () =>
            JSON.parse(
              sessionStorage.getItem(
                "intentforge.form-evolution.active-room.v1",
              ),
            ).roomId,
        ),
        originalId,
      );
      assert.equal(
        await interrupted.evaluate(() =>
          sessionStorage.getItem("intentforge.active-room.v1"),
        ),
        null,
      );
    } finally {
      await interrupted.context().close();
    }
    assert.equal(
      await tab.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    ok(
      "An isolated form room saves an attributed optional dropdown. A booking retires the first preview. Approval, answer persistence and restoring the original form survive reloads and a lost apply response with all three original quotes intact.",
    );
  } finally {
    await tab.context().close();
  }
}
