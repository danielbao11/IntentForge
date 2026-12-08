import assert from "node:assert/strict";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi } from "./authority-client.ts";

export async function humanPriceUI(tab, base) {
  const store = createLocalStore();
  let reservations = 0,
    calls = 0,
    owner;
  const app = createApp(store, {
    provider: {
      model: "fixture:denied-reservation",
      supportsReadbacks: true,
      async reserve() {
        reservations++;
        throw Error("Daily allowance exhausted.");
      },
      async run() {
        calls++;
        throw Error("Unexpected provider call");
      },
    },
  });
  const api = createApi(app);
  const quote = "One future paid ticket costs $32.74.";
  const request =
    "The counter slip is for supplies. For paid workshop seats use the amount on the blue sign.";
  const groupQuote = "Household price 3,615 US cents.";
  const responses = [];
  const room = (route, payload) =>
    api("/api/rooms/" + owner.roomId + "/" + route, payload, owner);
  const btn = (name) => tab.getByRole("button", { name, exact: true });
  const dialog = tab.getByRole("dialog");
  try {
    await tab.route("**/api/**", async (route) => {
      const req = route.request(),
        path = new URL(req.url()).pathname,
        headers = await req.allHeaders();
      const response = await app.fetch(
        new Request(req.url(), {
          method: req.method(),
          headers,
          ...(req.postData() ? { body: req.postData() } : {}),
        }),
      );
      const body = await response.text();
      if (path === "/api/rooms" && req.method() === "POST" && response.ok) {
        owner = JSON.parse(body);
        assert.equal(
          (
            await room("source", {
              id: "cents-board",
              title: "Admission unit",
              text: groupQuote,
              version: 0,
            })
          ).status,
          200,
        );

        assert.equal(
          (
            await room("source", {
              id: "blue-sign",
              title: "Blue admission sign",
              text: "One future paid ticket costs $31.45.",
              version: 0,
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await room("source", {
              id: "family-rate",
              title: "Family admission board",
              text: "Household price $80.31.",
              version: 0,
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await room("register", {
              name: "Example Early Attendee",
              ticketTier: "paid",
              head: 1,
              quotedPriceCents: 2500,
              answers: {},
            })
          ).status,
          200,
        );
      }
      if (path.endsWith("/confirmprice")) {
        assert.equal(response.status, 200, body);
        responses.push({
          key: headers["idempotency-key"],
          proposalId: JSON.parse(body).proposalId,
        });
        if (responses.length === 1) {
          await route.fulfill({
            status: 503,
            json: {
              error: {
                code: "reply_interrupted",
                message: "The saved reply was interrupted.",
              },
            },
          });
          return;
        }
      }
      await route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body,
      });
    });
    await tab.goto(base);
    await btn("Propose change").click();
    await btn("Interpret request").click();
    await dialog.getByLabel("Request", { exact: true }).fill(request);
    await dialog
      .getByLabel("Source", { exact: true })
      .selectOption("blue-sign");
    await dialog
      .getByRole("button", { name: "Propose change", exact: true })
      .click();
    await btn("Choose a quoted ticket price").click();
    assert.equal(await dialog.locator("blockquote").innerText(), request);
    const propose = btn("Propose selected price");
    const source = dialog.getByLabel("Price source");
    await source.selectOption("@request");
    await dialog
      .getByRole("status")
      .filter({ hasText: "No complete USD amount found." })
      .waitFor();
    assert.match(
      await dialog.getByRole("status").innerText(),
      /Choose a source with a price such as \$24\.50, or enter the price in a structured edit/,
    );
    assert.ok(await propose.isDisabled());
    await source.selectOption("blue-sign");
    assert.ok(await propose.isDisabled());
    await dialog.getByRole("radio", { name: /\$31\.45/ }).check();
    assert.equal(
      (
        await room("source", {
          id: "blue-sign",
          title: "Blue admission sign",
          text: quote,
          version: 1,
        })
      ).status,
      200,
    );
    await dialog
      .getByRole("heading", { name: "Review changed context" })
      .waitFor();
    assert.ok(await propose.isDisabled());
    await btn("Use current wording").click();
    assert.ok(await propose.isDisabled());
    await tab.setViewportSize({ width: 390, height: 844 });
    const radio = dialog.getByRole("radio", { name: /\$32\.74/ });
    assert.equal(
      await dialog
        .getByRole("checkbox", { name: /as a new price for one paid place/ })
        .count(),
      0,
    );
    await radio.focus();
    await tab.keyboard.press("Space");
    assert.ok(await radio.isChecked());
    assert.match(
      await dialog.locator(".field-sample").innerText(),
      /\$25 → proposed \$32.74/,
    );
    if (process.env.INTENTFORGE_CONFIRMATION_SCREEN)
      await tab.screenshot({
        path: process.env.INTENTFORGE_CONFIRMATION_SCREEN,
        animations: "disabled",
      });
    await propose.click();
    await dialog.getByText("The saved reply was interrupted.").waitFor();
    assert.ok(await radio.isChecked());
    await propose.click();
    await dialog.getByRole("heading", { name: "Cited passages" }).waitFor();
    assert.deepEqual(responses.length, 2);
    assert.deepEqual(responses[1], responses[0]);
    assert.equal(
      await dialog.locator(".citation-list blockquote").innerText(),
      quote,
    );
    const snapshot = (await room("state")).body;
    const child = snapshot.proposals.find(
      (p) => p.id === responses[1].proposalId,
    );
    assert.equal(child.mode, "structured");
    assert.equal(
      snapshot.proposals.find((p) => p.id === child.parentId).status,
      "superseded",
    );
    assert.equal(child.request, request);
    assert.equal(snapshot.spec.priceCents, 2500);
    assert.equal(child.inference, undefined);
    const priceScope = dialog
      .locator(".thread-change")
      .filter({ hasText: "Price for every new paid registration" });
    await priceScope.waitFor();
    assert.match(await priceScope.innerText(), /\$32\.74/);
    await tab.setViewportSize({ width: 1440, height: 900 });
    await btn("Preview this request").click();
    await btn("Review ticket decision replacement").click();
    await tab
      .getByLabel("Reason for the decision")
      .fill("Adopt the future paid ticket quote on the blue admission sign.");
    await btn("Review updated terms").click();
    await btn("Approve these terms").click();
    const accepted = tab.waitForResponse(
      (r) =>
        new URL(r.url()).pathname.endsWith("/apply") &&
        r.request().method() === "POST",
    );
    await btn("Accept revision").click();
    assert.equal((await accepted).status(), 200);
    await tab.reload();
    await tab.getByLabel("Attendee name").fill("Example Later Attendee");
    await btn("Reserve place").click();
    await tab.getByText(/Registered · Example Later Attendee/).waitFor();
    const state = (await room("state")).body;
    assert.equal(state.spec.priceCents, 3274);
    assert.deepEqual(
      state.registrations.map((row) => row.quotedPriceCents),
      [2500, 3274],
    );
    await btn("Propose change").click();
    await btn("Interpret request").click();
    const groupRequest =
      "Let family members share the same ticket at the household price of $80.31.";
    await dialog.getByLabel("Request", { exact: true }).fill(groupRequest);
    assert.equal(
      await btn("Choose a ticket price from this request").count(),
      0,
    );
    await dialog
      .getByLabel("Source", { exact: true })
      .selectOption("family-rate");
    await dialog
      .getByRole("button", { name: "Propose change", exact: true })
      .click();
    await dialog
      .getByText(/This workshop cannot sell a shared admission/)
      .waitFor();
    await btn("Choose a quoted ticket price").click();
    await dialog.getByLabel("Price source").selectOption("family-rate");
    await dialog.getByRole("radio", { name: /\$80.31/ }).check();
    const individual = dialog.getByRole("checkbox", {
      name: "Propose $80.31 as a new price for one paid place",
    });
    assert.ok(await individual.isVisible());
    assert.ok(await propose.isDisabled());
    await individual.check();
    assert.ok(await propose.isEnabled());
    await propose.click();
    await dialog
      .getByText(/proposed \$80.31 as a new individual rate/)
      .waitFor();
    const settled = (await room("state")).body;
    const newRate = settled.proposals.find(
      (p) => p.id === responses.at(-1).proposalId,
    );
    assert.equal(newRate.request, groupRequest);
    assert.equal(newRate.priceConfirmation.assignedIndividualRateFrom, "group");
    assert.equal(newRate.mode, "structured");
    assert.equal(newRate.inference, undefined);
    assert.equal(
      settled.proposals.find((p) => p.id === newRate.parentId).mode,
      "scope check",
    );
    assert.equal(settled.spec.priceCents, 3274);
    // Both quotes are present before dispatch. Only the contributor can choose one.
    await btn("Close dialog").click();
    await btn("Propose change").click();
    await btn("Interpret request").click();
    const note = dialog.getByPlaceholder("Describe the change you want.");
    const direct = btn("Choose a ticket price from this request");
    for (const request of [
      "The gallery has not decided the price yet.",
      "The printed sign quotes CAD 58.17.",
      "The new room rental is $731.48. Please revise the expense.",
      "Use $634.57 as the expense for printing the admission tickets.",
      "Refund the new ticket price of $28.51 to everyone already booked.",
      "Set the new ticket price to $91.67 for a group of four attendees.",
    ]) {
      await note.fill(request);
      assert.equal(await direct.count(), 0, request);
    }
    const initial = "The draft lists $44.18. My new ticket quote is $36.53.";
    await note.fill(initial);
    await tab.setViewportSize({ width: 390, height: 844 });
    await direct.click({ timeout: 2000 });
    assert.equal(
      await dialog.getByLabel("Price source").inputValue(),
      "@request",
    );
    assert.equal(await dialog.getByRole("radio").count(), 2);
    assert.equal(await dialog.getByRole("radio", { checked: true }).count(), 0);
    assert.ok(await propose.isDisabled());
    assert.ok(
      await tab.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const amended = "The draft lists $44.18. My new ticket quote is $37.52.";
    await dialog
      .getByRole("textbox", { name: "Original request", exact: true })
      .fill(amended);
    await btn("Back to request").click();
    assert.equal(await note.inputValue(), amended);
    await direct.click();
    await dialog.getByRole("radio", { name: /\$37\.52/ }).check();
    await propose.click();
    await dialog.getByText(/Ticket price selected by/).waitFor();
    assert.match(
      await dialog
        .locator(".thread-change")
        .filter({ hasText: "Price for every new paid registration" })
        .innerText(),
      /\$37\.52/,
    );
    const final = (await room("state")).body;
    const directProposal = final.proposals.find(
      (p) => p.id === responses.at(-1).proposalId,
    );
    assert.equal(directProposal.request, amended);
    assert.deepEqual(directProposal.ops, [
      { op: "set", target: "priceCents", value: 3752 },
    ]);
    assert.equal(directProposal.anchors.length, 1);
    assert.equal(
      directProposal.anchors[0].quote,
      "My new ticket quote is $37.52.",
    );
    assert.equal(
      final.sources.find((s) => s.id === directProposal.anchors[0].sourceId)
        .text,
      amended,
    );
    assert.equal(directProposal.mode, "structured");
    assert.equal(directProposal.inference, undefined);
    assert.equal(directProposal.status, "pending");
    assert.equal(final.head, settled.head);
    assert.equal(final.spec.priceCents, 3274);
    // The displayed full amount must be the exact one the room persists.
    await tab.setViewportSize({ width: 1440, height: 900 });
    await btn("Close dialog").click();
    await btn("Propose change").click();
    await btn("Interpret request").click();
    const printed = "My new ticket price is 36 dollars and 14 cents.";
    await note.fill(printed);
    await direct.click();
    assert.equal(await dialog.getByRole("radio").count(), 1);
    const originalRequest = dialog.getByRole("textbox", {
      name: "Original request",
      exact: true,
    });
    const malformed = "My new ticket price is 36 dollars and 114 cents.";
    await originalRequest.fill(malformed);
    assert.equal(await originalRequest.inputValue(), malformed);
    assert.equal(await dialog.getByRole("radio").count(), 0);
    assert.ok(await propose.isDisabled());
    assert.match(
      await dialog.getByRole("status").innerText(),
      /Edit the request using a price such as \$24\.50, or choose another source/,
    );
    await originalRequest.fill(printed);
    assert.equal(await originalRequest.inputValue(), printed);
    assert.equal(await dialog.getByRole("radio").count(), 1);
    await dialog
      .getByRole("radio", { name: /36 dollars and 14 cents/ })
      .check();
    await dialog.getByText(/proposed \$36\.14/).waitFor();
    await propose.click();
    await dialog.getByText(/Ticket price selected by/).waitFor();
    const directExact = (await room("state")).body.proposals.find(
      (p) => p.id === responses.at(-1).proposalId,
    );
    assert.equal(directExact.ops[0].value, 3614);
    assert.equal(directExact.anchors[0].quote, printed);
    assert.equal(
      directExact.priceConfirmation.literal,
      "36 dollars and 14 cents",
    );
    await btn("Close dialog").click();
    await btn("Propose change").click();
    await btn("Interpret request").click();
    await note.fill(printed);
    await direct.click();
    await dialog.getByLabel("Price source").selectOption("cents-board");
    await dialog.getByRole("radio", { name: /3,615 US cents/ }).check();
    assert.ok(await propose.isDisabled());
    await dialog
      .getByRole("checkbox", {
        name: "Propose $36.15 as a new price for one paid place",
      })
      .check();
    await propose.click();
    await dialog
      .getByText(/proposed 3,615 US cents as a new individual rate/)
      .waitFor();
    const checked = (await room("state")).body;
    const groupExact = checked.proposals.find(
      (p) => p.id === responses.at(-1).proposalId,
    );
    assert.deepEqual(groupExact.ops, [
      { op: "set", target: "priceCents", value: 3615 },
    ]);
    assert.deepEqual(groupExact.anchors, [
      { sourceId: "cents-board", quote: groupQuote },
    ]);
    assert.equal(
      groupExact.priceConfirmation.assignedIndividualRateFrom,
      "group",
    );
    assert.equal(checked.spec.priceCents, 3274);
    assert.equal(reservations, 1);
    assert.equal(calls, 0);
  } finally {
    await tab.context().close();
    store.close();
  }
}
