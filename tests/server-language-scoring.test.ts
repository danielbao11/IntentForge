import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { reportLanguage } from "../eval/language.mjs";

const records = readFileSync(
  new URL(
    "../eval/results/hosted-language-through-2026-12-05.ndjson",
    import.meta.url,
  ),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));
const success = records.find((r) => r.id === "hold-10");
const invalid = records.find((r) => r.code === "invalid_model_output");

test("frozen benchmark rejects scores unsupported by physical attempt evidence", () => {
  const attempt = success.attempts[0];
  for (const row of [
    { ...success, attempts: [] },
    { ...success, attempts: [{ ...attempt, latencyMs: -1 }] },
    { ...success, attempts: [{ ...attempt, usage: { outputTokens: -3 } }] },
    { ...success, attempts: [{ ...attempt, outcome: "provider_error" }] },
    { ...success, attempts: [attempt, attempt] },
    { ...success, model: "unrelated-model" },
    { ...success, settings: { ...success.settings, topP: 0.1 } },
    { ...invalid, code: "provider_error" },
  ])
    assert.throws(() => reportLanguage([row]));
});

test("historical observations rescore offline and an unused reservation yields zero answers", () => {
  const results = reportLanguage(records).results;
  assert.equal(results.filter((r) => r.validOutput).length, 3);
  assert.equal(results.filter((r) => r.correctInterpretation).length, 2);
  const stop = reportLanguage([
    { ...invalid, attempts: [], code: "quota_exhausted" },
  ]).results[0];
  assert.equal(stop.physicalAttempts, 0);
  assert.equal(stop.validOutput, false);
  const repairStop = reportLanguage([{ ...invalid, code: "quota_exhausted" }])
    .results[0];
  assert.equal(repairStop.physicalAttempts, 1);
  assert.equal(repairStop.repairs, 0);
});

test("all 56 first-dispatch frozen messages match the historical source edition", async () => {
  const { createHash } = await import("node:crypto");
  const { rows, arms, runLanguageCase, settings } = await import(
    "../eval/language-context.mjs"
  );
  const messages: string[][] = [];
  for (const row of rows)
    for (const arm of arms) {
      await runLanguageCase(
        {
          model: "offline-capture",
          settings,
          async reserve() {},
          async run(system: string, context: string) {
            messages.push([row.id, arm, system, context]);
            return {
              text: JSON.stringify({
                kind: "unsupported",
                reason: "Capture fixture.",
              }),
            };
          },
        },
        "fixture",
        "fixture",
        row.id,
        arm,
      );
    }
  assert.equal(messages.length, 56);
  // Independently captured from the verified 4f3671c10e71 source archive.
  assert.equal(
    createHash("sha256").update(JSON.stringify(messages)).digest("hex"),
    "e049d62872fd550d485d1685b37e3da84a4adb9ff8a020669cb92815881fea9e",
  );
});

test("paired language analysis separates missing arms, declined dispatches and missing token telemetry", async () => {
  const { summarizeLanguage } = await import("../eval/language-summary.mjs");
  const receipt = structuredClone(success);
  delete receipt.attempts[0].usage;
  const denied = { ...invalid, attempts: [], code: "quota_exhausted" };
  const partial = summarizeLanguage([receipt, denied]);
  assert.equal(partial.overall.scheduledSlots, 56);
  assert.equal(partial.overall.attemptedSlots, 1);
  assert.equal(partial.overall.physicalAttempts, 1);
  assert.equal(partial.overall.unattemptedSlots, 55);
  assert.deepEqual(partial.overall.promptTokens, {
    reportedAttempts: 0,
    missingAttempts: 1,
    reportedTotal: null,
  });
  assert.equal(partial.pairedTaskMatches.oneAttempted, 1);
  assert.equal(partial.pairedTaskMatches.bothAttempted, 0);
  const full = summarizeLanguage(records);
  assert.equal(full.pairedTaskMatches.bothAttempted, 4);
  assert.equal(full.pairedTaskMatches.bothCorrect, 1);
  assert.equal(full.pairedTaskMatches.neitherCorrect, 3);
  assert.equal(full.overall.correctInterpretations, 2);
  assert.equal(full.overall.expectedProposalsAttempted, 6);
});

test("the published cumulative analysis replays the disjoint dated receipts", async () => {
  const { createHash } = await import("node:crypto");
  const { summarizeLanguage } = await import("../eval/language-summary.mjs");
  const contents = [
    "hosted-language-through-2026-12-05.ndjson",
    "hosted-language-2026-12-06.ndjson",
  ].map((name) =>
    readFileSync(new URL("../eval/results/" + name, import.meta.url), "utf8"),
  );
  const rows = contents.flatMap((content) =>
    content
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line)),
  );
  const actual = {
    inputSha256: contents.map((content) =>
      createHash("sha256").update(content).digest("hex"),
    ),
    ...summarizeLanguage(rows),
  };
  const published = JSON.parse(
    readFileSync(
      new URL(
        "../eval/results/language-summary-2026-12-06.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  assert.deepEqual(actual, published);
  assert.deepEqual(
    [
      actual.pairedTaskMatches.bothCorrect,
      actual.pairedTaskMatches.sharedBriefOnlyCorrect,
      actual.pairedTaskMatches.requestOnlyCorrect,
      actual.pairedTaskMatches.neitherCorrect,
    ],
    [2, 0, 1, 3],
  );
});
