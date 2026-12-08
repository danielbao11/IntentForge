import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function reviewedExport({
  page,
  room,
  joined,
  compare,
  approvePrice,
  command,
  click,
  ok,
}) {
  const owner = await page();
  await room(owner);
  const editor = await joined(owner, "editor", "Fictional registrar");
  await compare(owner);
  await approvePrice(owner);
  await click(owner, "How this was checked");
  let downloaded = false;
  owner.on("download", () => {
    downloaded = true;
  });
  const intercepted = Promise.withResolvers();
  const resume = Promise.withResolvers();
  await owner.route(
    "**/export",
    async (route) => {
      intercepted.resolve();
      await resume.promise;
      await route.continue();
    },
    { times: 1 },
  );
  const reply = owner.waitForResponse((r) => r.url().endsWith("/export"));
  await click(owner, "Download calculation (JSON)");
  await intercepted.promise;
  try {
    for (let i = 0; i < 4; i++) {
      assert.equal(
        (
          await command(editor, "register", {
            name: "Example archive " + i,
            ticketTier: "paid",
            head: 1,
            quotedPriceCents: 2500,
            answers: {},
          })
        ).status,
        200,
      );
    }
  } finally {
    resume.resolve();
  }
  const response = await reply;
  const result = await response.json();
  assert.equal(
    response.status(),
    409,
    "The evidence dialog showed +$6. Its export must reject a newer witness worth " +
      result.expected?.witness.balanceCents / 100 +
      " dollars.",
  );
  assert.equal(result.error.code, "stale_evidence");
  await owner
    .getByRole("dialog")
    .getByText(/evidence changed/i)
    .waitFor();
  assert.equal(downloaded, false);
  await owner
    .getByRole("dialog")
    .getByRole("button", { name: "Check again", exact: true })
    .click();
  await owner.waitForFunction(() =>
    /\$2\s*short/.test(document.querySelector(".proof-total").textContent),
  );
  await click(owner, "How this was checked");
  const nextDownload = owner.waitForEvent("download");
  await click(owner, "Download calculation (JSON)");
  const fixture = JSON.parse(
    await readFile(await (await nextDownload).path(), "utf8"),
  );
  assert.equal(fixture.expected.witness.balanceCents, -200);
  assert.equal(fixture.input.data.paidConfirmed, 4);
  ok(
    "An export crossing four new registrations refuses the changed witness, then exports the -$2 recheck",
  );
  await owner.context().close();
  await editor.context().close();
}

export async function selectionChange({
  page,
  room,
  compare,
  approvePrice,
  click,
  ok,
}) {
  const owner = await page();
  await room(owner);
  await compare(owner);
  await approvePrice(owner);
  await owner
    .locator("article.request")
    .filter({ hasText: "Leo" })
    .getByRole("checkbox")
    .uncheck();
  assert.equal(
    await owner
      .getByRole("button", { name: "Apply these changes", exact: true })
      .count(),
    0,
    "Changing the checked requests must retire the earlier two-request approval from the UI",
  );
  await click(owner, "Preview 1 change");
  const review = owner.getByRole("button", {
    name: "Apply these changes",
    exact: true,
  });
  await review.waitFor();
  await review.click();
  await owner.getByText(/Revision 2 accepted/).waitFor();
  const state = await owner.evaluate(async () => {
    const s = JSON.parse(sessionStorage.getItem("intentforge.active-room.v1"));
    return (
      await fetch("/api/rooms/" + s.roomId + "/state", {
        headers: { Authorization: "Bearer " + s.token },
      })
    ).json();
  });
  assert.deepEqual(
    [state.spec.priceCents, state.spec.expenseCents, state.spec.freePlaces],
    [2500, 65000, 12],
  );
  ok(
    "Changing the selected requests retires an earlier approval and accepts only the newly reviewed selection",
  );
  await owner.context().close();
}

export async function staleFieldDiff({
  page,
  room,
  joined,
  compare,
  command,
  ok,
}) {
  const owner = await page();
  await room(owner);
  const editor = await joined(owner, "editor", "Fictional reviewer");
  await compare(editor);
  const title = await command(owner, "propose", {
    ops: [{ op: "set", target: "title", value: "Revised workshop title" }],
    request: "Use the revised workshop title.",
  });
  assert.equal(title.status, 200);
  const selection = { proposalIds: [title.result.proposalId] };
  const reviewed = await command(owner, "preview", selection);
  assert.equal(reviewed.status, 200);
  const { candidateHash, evidenceHash } = reviewed.result;
  const approved = await command(owner, "approve", {
    ...selection,
    candidateHash,
    evidenceHash,
  });
  assert.equal(approved.status, 200);
  assert.equal(
    (
      await command(owner, "apply", {
        approvalId: approved.result.approvalId,
        candidateHash,
        evidenceHash,
      })
    ).status,
    200,
  );
  await editor.evaluate(() => window.dispatchEvent(new Event("online")));
  await editor.getByText("Review out of date", { exact: true }).waitFor();
  const fields = await editor
    .locator(".changed .ledger-link > span:first-child")
    .allTextContents();
  assert.deepEqual(
    fields.sort(),
    ["Free places", "Planned cost"],
    "A stale review must not attribute someone else's later title to these requests",
  );
  assert.match(
    await editor.locator(".proof-total:visible").innerText(),
    /\$50\s*short/,
  );
  ok(
    "A delayed review retains its frozen field comparison after another organizer changes an unrelated title",
  );
  await owner.context().close();
  await editor.context().close();
}
