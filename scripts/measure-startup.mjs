import { chromium } from "playwright";

const args = process.argv.slice(2);
if (args.length !== 1) {
  throw Error("Supply one workshop origin, such as http://127.0.0.1:8787.");
}
const { origin } = new URL(args[0]);
const browser = await chromium.launch();
const profile = {
  latency: 50,
  downloadThroughput: 1250000,
  uploadThroughput: 250000,
};
const results = [];
try {
  for (const pagePath of ["/guided.html", "/workspace"]) {
    for (let run = 1; run <= 3; run++) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      });
      const page = await context.newPage();
      try {
        await page.route("**/interpret", (route) => route.abort());
        const session = await context.newCDPSession(page);
        await session.send("Network.enable");
        await session.send("Network.emulateNetworkConditions", {
          offline: false,
          ...profile,
        });
        const response = await page.goto(origin + pagePath, {
          waitUntil: "commit",
        });
        if (!response?.ok()) throw Error("The workshop did not load.");
        const control =
          pagePath === "/workspace"
            ? page.getByLabel("Attendee name")
            : page.getByLabel(/Requested free places/);
        await control.waitFor({ state: "visible" });
        if (!(await control.isEditable()))
          throw Error("The first control must be editable.");
        const elapsedMs = await page.evaluate(() =>
          Math.round(performance.now()),
        );
        results.push({ pagePath, run, elapsedMs });
      } finally {
        await context.close();
      }
    }
  }
  console.log(
    JSON.stringify(
      {
        origin,
        measuredAt: new Date().toISOString(),
        chromium: browser.version(),
        profile,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
