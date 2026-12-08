import assert from "node:assert/strict";

export async function eraseExpiredRegistration(tab, base, ok, cause) {
  await tab.clock.install();
  let terminal = false;
  const firstName = "Fictional pending expiry";
  const stored = () =>
    tab.evaluate(() => Object.values(sessionStorage).join(" "));
  const problem = (route, status, code) =>
    route.fulfill({
      status,
      json: { error: { code, message: "Room access ended." } },
    });
  await tab.route("**/api/rooms/*/state", async (route) => {
    if (terminal && cause === "initial state")
      return problem(route, 410, "room_expired");
    const response = await route.fetch();
    const state = await response.json();
    state.expiresAt = Date.now() + 60_000;
    return route.fulfill({ response, json: state });
  });
  await tab.route("**/api/rooms/*/events?*", (route) => {
    if (terminal && cause === "events")
      return problem(route, 401, "unauthorized");
    return route.continue();
  });
  await tab.route("**/register", (route) => route.abort("connectionreset"));
  await tab.goto(base + "/workspace");
  await tab.getByLabel("Attendee name").fill(firstName);
  await tab.getByRole("button", { name: "Reserve place", exact: true }).click();
  await tab
    .getByRole("button", { name: "Retry original registration" })
    .waitFor();
  assert.ok(
    (await stored()).includes(firstName),
    "An unresolved registration is recoverable while the room is active",
  );
  terminal = true;
  if (cause === "initial state") await tab.reload();
  else if (cause === "events")
    await tab.evaluate(() => window.dispatchEvent(new Event("online")));
  else {
    if (cause === "interrupted join") {
      await tab.route("**/api/join", (route) => route.abort("connectionreset"));
      await tab.evaluate(() => {
        location.hash = "join=unavailable-example";
      });
      await tab
        .getByRole("heading", { name: "Workshop unavailable" })
        .waitFor();
      assert.ok(
        (await stored()).includes(firstName),
        "The original workshop remains recoverable until expiry",
      );
    }
    await tab.context().setOffline(true);
    await tab.clock.fastForward(61_000);
  }
  await tab.waitForFunction(
    () =>
      !Object.keys(sessionStorage).some((k) =>
        k.startsWith("intentforge.pending."),
      ),
    null,
    { timeout: 3000 },
  );
  assert.ok(!(await stored()).includes(firstName));
  await tab.getByRole("heading", { name: "Workshop unavailable" }).waitFor();
  ok(
    "An unresolved registration is erased at " +
      cause +
      " (" +
      (cause === "deadline" || cause === "interrupted join"
        ? "offline timer"
        : cause === "events"
          ? "401"
          : "410") +
      ")",
  );
  await tab.context().close();
}

export async function acknowledgedRegistration(tab, base, ok) {
  await tab.goto(base + "/workspace");
  const field = tab.getByLabel("Attendee name");
  await field.waitFor();
  let acknowledgements = 0;
  let failNextSnapshot = false;
  await tab.route("**/register", async (route) => {
    const response = await route.fetch();
    assert.equal(response.status(), 200);
    acknowledgements++;
    failNextSnapshot = true;
    return route.fulfill({ response });
  });
  await tab.route("**/state", (route) => {
    if (!failNextSnapshot) return route.continue();
    failNextSnapshot = false;
    return route.fulfill({
      status: 503,
      json: {
        error: {
          code: "disconnected",
          message: "The snapshot was interrupted after acknowledgement.",
        },
      },
    });
  });
  await field.fill("Fictional acknowledged attendee");
  await tab.getByRole("button", { name: "Reserve place", exact: true }).click();
  await tab
    .getByText(/Registered · Fictional acknowledged attendee · \$25/)
    .waitFor({ timeout: 4000 });
  await tab.getByRole("button", { name: "Records 1", exact: true }).waitFor();
  assert.equal(acknowledgements, 1);
  assert.equal(await field.inputValue(), "");
  ok(
    "An acknowledged registration stays successful when its following snapshot read fails",
  );
  await tab.context().close();
}

export async function recoveryAcrossRevision({
  page,
  room,
  joined,
  compare,
  click,
  ok,
}) {
  for (const outcome of [
    "legacy-committed",
    "legacy-uncommitted",
    "committed",
    "uncommitted",
  ]) {
    const legacy = outcome.startsWith("legacy-");
    const didCommit = outcome === "committed" || outcome === "legacy-committed";
    const owner = await page();
    await room(owner);
    const editor = await joined(owner, "editor", "Quote reviewer");
    const attempts = [];
    await editor.route("**/register", async (route) => {
      const req = route.request();
      attempts.push({
        key: req.headers()["idempotency-key"],
        payload: req.postDataJSON(),
      });
      if (attempts.length === 1) {
        if (didCommit) assert.equal((await route.fetch()).status(), 200);
        return route.abort("connectionreset");
      }
      return route.continue();
    });
    await editor.getByLabel("Attendee name").fill("Fictional retry");
    await click(editor, "Reserve place");
    await editor.getByText(/connection was interrupted/i).waitFor();
    await owner
      .getByRole("button", { name: "Records " + Number(didCommit) })
      .waitFor();
    await compare(owner);
    await owner.getByRole("button", { name: /Set ticket to \$27/ }).click();
    await owner
      .getByLabel("Reason for the decision")
      .fill("Preserve the original quotes and cover the revised cost.");
    await click(owner, "Review updated terms");
    await click(owner, "Approve these terms");
    await click(owner, "Apply these changes");
    await owner.getByText(/Revision 2 accepted/).waitFor();
    if (legacy) {
      // Replace the new envelope with the exact v1.0.2 persisted shape:
      // one opaque key under the digest of the room, bearer, route and payload.
      const attempt = await editor.evaluate(() => {
        const envelope = Object.keys(sessionStorage).find((key) =>
          key.startsWith("intentforge.pending.v1.registration."),
        );
        const { key, slot } = JSON.parse(sessionStorage.getItem(envelope));
        sessionStorage.removeItem(envelope);
        return { key, slot };
      });
      assert.equal(attempt.key, attempts[0].key);
      if (didCommit) {
        // A matching opaque value under the wrong operation digest is insufficient.
        await editor.evaluate(
          ({ key }) =>
            sessionStorage.setItem(
              "intentforge.pending.v1." + "0".repeat(64),
              key,
            ),
          attempt,
        );
        await editor.reload();
        await editor.getByLabel("Attendee name").waitFor();
        assert.equal(
          await editor
            .getByRole("button", { name: "Retry original registration" })
            .count(),
          0,
        );
      }
      await editor.evaluate(
        ({ key, slot }) => sessionStorage.setItem(slot, key),
        attempt,
      );
    }
    await editor.reload();
    const retry = editor.getByRole("button", {
      name: "Retry original registration",
    });
    if (legacy && !didCommit) {
      await editor.getByLabel("Attendee name").waitFor();
      assert.equal(await retry.count(), 0);
      assert.equal(await editor.getByLabel("Attendee name").inputValue(), "");
      await editor.getByLabel("Attendee name").fill("Fictional retry");
      await click(editor, "Reserve place");
      await editor.getByText(/Registered · Fictional retry · \$27/).waitFor();
      await editor
        .getByRole("button", { name: "Records 1", exact: true })
        .waitFor();
      assert.equal(attempts.length, 2);
      assert.notEqual(attempts[1].key, attempts[0].key);
      assert.equal(attempts[1].payload.head, 2);
      ok(
        "An uncommitted v1.0.2 key has no receipt; the attendee re-enters the form under the current $27 quote",
      );
      await owner.context().close();
      await editor.context().close();
      continue;
    }
    await retry.waitFor({ timeout: 4000 });
    assert.equal(
      await editor.getByLabel("Attendee name").inputValue(),
      "Fictional retry",
    );
    await retry.click();
    if (didCommit) {
      await editor.getByText(/Registered · Fictional retry · \$25/).waitFor();
    } else {
      await editor.getByText(/The form or quote has changed/).waitFor();
      await click(editor, "Review updated terms");
      await click(editor, "Reserve place");
      await editor.getByText(/Registered · Fictional retry · \$27/).waitFor();
    }
    await editor.getByRole("button", { name: /^Records / }).click();
    const rows = editor.locator(".record-list li");
    assert.equal(
      await rows.count(),
      1,
      "Retry across a price revision must not add a second registration",
    );
    assert.match(await rows.innerText(), didCommit ? /\$25/ : /\$27/);
    assert.deepEqual(
      attempts[1],
      attempts[0],
      "Retry preserves original payload and key",
    );
    assert.equal(attempts[1].payload.head, 1);
    assert.equal(attempts[1].payload.quotedPriceCents, 2500);
    assert.equal(attempts.length, didCommit ? 2 : 3);
    if (!didCommit) {
      assert.notEqual(attempts[2].key, attempts[0].key);
      assert.equal(attempts[2].payload.head, 2);
      assert.equal(attempts[2].payload.quotedPriceCents, 2700);
    }
    ok(
      legacy
        ? "A committed v1.0.2 key-only attempt recovers its original $25 receipt across a $27 revision"
        : didCommit
          ? "Post-commit response loss and reload after a price revision recover one original $25 registration"
          : "Pre-commit request loss and reload after a price revision require the attendee to review $27 before booking",
    );
    await owner.context().close();
    await editor.context().close();
  }
}

// The provider is never contacted. This simulated hosted transport stays silent
// after the initial socket connection while the authority records a timeout.
export async function idleHostedRecovery(tab, base, ok) {
  await tab.clock.install();
  let completed = false;
  let eventReads = 0;
  await tab.routeWebSocket("**/socket", () => {});
  await tab.route("**/api/rooms/*/state", async (route) => {
    const response = await route.fetch();
    const snapshot = await response.json();
    snapshot.mode = "hosted";
    snapshot.proposals[0].status = completed ? "error" : "interpreting";
    if (completed) snapshot.seq++;
    return route.fulfill({ response, json: snapshot });
  });
  await tab.route("**/api/rooms/*/events?*", async (route) => {
    eventReads++;
    const after = Number(
      new URL(route.request().url()).searchParams.get("after"),
    );
    return route.fulfill({
      json: {
        seq: after + Number(completed),
        events: completed ? [{ seq: after + 1 }] : [],
        more: false,
      },
    });
  });
  const initial = tab.waitForResponse((r) => r.url().includes("/events?"));
  await tab.goto(base + "/workspace");
  await initial;
  const maya = tab.locator("article.request").filter({ hasText: "Maya" });
  await maya.getByText("interpreting", { exact: true }).waitFor();
  completed = true;
  await tab.clock.fastForward(30_001);
  await maya.getByText("error", { exact: true }).waitFor({ timeout: 4000 });
  const afterCompletion = eventReads;
  await tab.clock.fastForward(120_000);
  assert.equal(
    eventReads,
    afterCompletion,
    "A quiet, settled hosted room should not poll the API",
  );
  ok(
    "A silent hosted socket still reconciles a pending interpretation and stops polling once it settles",
  );
  await tab.context().close();
}

export async function revokedSocket({ page, base, room, command, ok }) {
  const owner = await page();
  await room(owner);
  const invite = await command(owner, "invite", {
    role: "viewer",
    name: "Fictional observer",
  });
  assert.equal(invite.status, 200);
  assert.equal(
    (
      await command(owner, "register", {
        name: "Example prior booking",
        ticketTier: "paid",
        quotedPriceCents: 2500,
        head: 1,
        answers: {},
      })
    ).status,
    200,
  );
  const observer = await page();
  let socket;
  await observer.routeWebSocket("**/socket", (route) => {
    socket = route;
  });
  await observer.route("**/api/rooms/*/state", async (route) => {
    const response = await route.fetch();
    const snapshot = await response.json();
    return route.fulfill({ response, json: { ...snapshot, mode: "hosted" } });
  });
  const synced = observer.waitForResponse((r) => r.url().includes("/events?"));
  const roomState = observer.waitForResponse((r) => r.url().endsWith("/state"));
  await observer.goto(
    base + "/#join=" + encodeURIComponent(invite.result.code),
  );
  const id = (await (await roomState).json()).actor.id;
  await synced;
  await observer
    .getByRole("button", { name: "Records 1", exact: true })
    .click();
  const record = observer.getByText("Example prior booking", { exact: true });
  await record.waitFor();
  assert.equal((await command(owner, "revoke", { id })).status, 200);
  assert.ok(socket);
  // Deliver the authority's final frame and withhold the physical close.
  socket.send(JSON.stringify({ type: "session.ended" }));
  await observer
    .getByRole("heading", { name: "Workshop unavailable" })
    .waitFor({ timeout: 2000 });
  assert.equal(await record.count(), 0);
  assert.equal(
    await observer.evaluate(() =>
      sessionStorage.getItem("intentforge.active-room.v1"),
    ),
    null,
  );
  ok(
    "A revoked viewer drops the historical records and token before the physical WebSocket closes",
  );
  await observer.context().close();
  await owner.context().close();
}
