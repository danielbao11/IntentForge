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
