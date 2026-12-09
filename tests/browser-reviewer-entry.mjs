import assert from "node:assert/strict";

export async function reviewerEntry({ page, base, joined, ok }) {
  const tab = await page();
  const viewerTabs = [];
  try {
    const api = [];
    tab.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/api/"))
        api.push({ path, method: request.method() });
    });
    await tab.goto(base + "/under-the-hood");
    const result = tab.locator(".engineering-calculation output");
    const before = await result.innerText();
    assert.match(before, /\$6 to spare/);
    for (const [count, expected] of [
      [2, "2 to spare"],
      [3, "Break even"],
      [4, "2 short"],
    ]) {
      await tab
        .getByRole("radio", { name: String(count), exact: true })
        .check();
      await tab.waitForFunction(
        (expected) =>
          document
            .querySelector(".engineering-calculation output")
            .textContent.includes(expected),
        expected,
      );
    }
    assert.match(await result.innerText(), /4 × \$25 \+ 24 × \$27/);
    assert.equal(
      api.length,
      0,
      "An engineering read and calculation require no room or inference.",
    );
    await tab.getByRole("link", { name: "Open sharing controls" }).click();
    await tab.getByRole("dialog", { name: "Share room" }).waitFor();
    assert.equal(api.filter(({ path }) => path.endsWith("/invite")).length, 0);
    const viewer = await joined(tab, "viewer", "Example observer");
    viewerTabs.push(viewer);
    await viewer.goto(base + "/workspace?inspect=field");
    await viewer.getByText(/You have viewing access/).waitFor();
    assert.equal(await viewer.getByRole("dialog").count(), 0);
    const entry = async (inspect) => {
      await tab.goto(base + "/workspace?inspect=" + inspect);
      return tab.getByRole("dialog");
    };
    await (await entry("history"))
      .getByRole("heading", { name: "Decision history" })
      .waitFor();
    const form = await entry("field");
    assert.equal(
      await form.getByLabel("What should change?").inputValue(),
      "experience",
    );
    assert.equal(api.filter(({ path }) => path.endsWith("/propose")).length, 0);
    await form
      .getByRole("button", { name: "Propose change", exact: true })
      .click();
    await tab.getByRole("dialog", { name: "Request detail" }).waitFor();
    await (await entry("field"))
      .getByRole("heading", { name: "Request detail" })
      .waitFor();
    assert.equal(api.filter(({ path }) => path.endsWith("/propose")).length, 1);
    await viewer.goto(base + "/workspace?inspect=share");
    await viewer.getByRole("dialog", { name: "Share room" }).waitFor();
    assert.equal(
      await viewer.getByRole("button", { name: "Create invite" }).count(),
      0,
    );
    await viewer.goto(base + "/workspace?inspect=field");
    await viewer.getByRole("dialog", { name: "Request detail" }).waitFor();
    assert.equal(
      await viewer.getByRole("dialog", { name: "Propose change" }).count(),
      0,
    );
    await tab.getByRole("button", { name: "Preview this request" }).click();
    await tab.getByRole("button", { name: "Apply these changes" }).click();
    await tab.getByText(/Revision 2 accepted/).waitFor();
    await entry("field");
    await tab
      .getByText("Experience level is already on the registration form.")
      .waitFor();
    await tab.getByLabel(/Experience level/).waitFor();
    assert.equal(await tab.getByRole("dialog").count(), 0);
    await tab.goto(base + "/under-the-hood?from=tour");
    assert.equal(
      await tab
        .getByRole("link", { name: "Open sharing controls" })
        .getAttribute("href"),
      "/workspace?from=tour&inspect=share",
    );
    ok(
      "The engineering calculation recomputes from zero to four bookings without allocating a room. Workspace shortcuts open real controls, preserve permissions and do not submit a proposal or invitation.",
    );
  } finally {
    for (const current of [...viewerTabs, tab]) await current.context().close();
  }
}
