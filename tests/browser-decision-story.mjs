import assert from "node:assert/strict";

export async function decisionStory({ page, base, ok }) {
  const tab = await page();
  const interpretations = [];
  tab.on("request", (r) => {
    if (r.url().endsWith("/interpret")) interpretations.push(r.url());
  });
  try {
    await tab.goto(base + "/tour?view=requests#clarification");
    const trail = tab.locator("#clarification");
    await trail.getByText(/How many free places should we reserve/).waitFor();
    assert.ok(
      (await trail.innerText()).includes(
        "Twelve free places. Keep the total workshop capacity at 40.",
      ),
    );
    assert.equal(new URL(tab.url()).hash, "#clarification");
    await trail.getByText("Read the cited access request").click();
    await trail.getByText(/more accessible.*Reserve 12 free places/i).waitFor();
    await trail
      .getByRole("link", { name: "Open the request and discussion" })
      .click();
    const dialog = tab.getByRole("dialog");
    await dialog
      .getByLabel("Message")
      .fill("Please keep a record of why we chose twelve.");
    await dialog.getByRole("button", { name: "Add to discussion" }).click();
    await dialog
      .locator(".comment")
      .getByText("Please keep a record of why we chose twelve.")
      .waitFor();
    await tab.goto(base + "/tour?view=options");
    await tab.getByRole("button", { name: /Raise the ticket to \$27/ }).click();
    const preview = tab.getByRole("region", { name: "Option preview" });
    await preview.getByText("$27", { exact: true }).waitFor();
    assert.ok((await preview.locator("s").allInnerTexts()).includes("$25"));
    await tab
      .getByRole("button", { name: "Approve and update the app" })
      .click();
    await tab.getByRole("link", { name: "Why the paid ticket is $27" }).click();
    await dialog
      .getByRole("heading", { name: "Paid ticket changed from $25 to $27" })
      .waitFor();
    const revision = dialog
      .locator(".revision")
      .filter({ hasText: "Paid ticket changed from $25 to $27" });
    await revision.getByText("Approved by Organizer").waitFor();
    await revision.getByText(/Funding agreement in the workshop brief/).click();
    await revision
      .locator("blockquote")
      .getByText(/must cover planned costs/)
      .waitFor();
    await revision
      .getByRole("button", { name: /Leo.*planned workshop expense/ })
      .waitFor();
    await revision.getByRole("button", { name: /Maya.*Reserve 12/ }).click();
    await dialog
      .getByText("Please keep a record of why we chose twelve.")
      .waitFor();
    assert.deepEqual(interpretations, []);
    ok(
      "The prepared clarification links to the real discussion. An applied price links to the approver, earlier price, cited agreement and both contributing requests.",
    );
  } finally {
    await tab.context().close();
  }
}
