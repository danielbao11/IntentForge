import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { frozenModel, settings } from "../language-context.mjs";
import {
  decode as transferDecode,
  labels as transferLabels,
  summarize,
} from "./grading.mjs";
import { digest } from "./protocol.mjs";
import * as transferProtocol from "./protocol.mjs";
const standard = {
  protocol: transferProtocol,
  labels: transferLabels,
  decode: transferDecode,
  localStudy: "workshop-price-transfer-17-local/1",
  hostedStudy: "workshop-price-transfer-17/1",
  limit: 128,
};
export async function scoreNative(receipts, run, config = standard) {
  const { freshIds, freshContext, revisions, plan } = config.protocol;
  const { labels, decode, limit } = config;
  const local = run.study === config.localStudy;
  assert(
    local ||
      (typeof config.hostedStudy === "string" &&
        run.study === config.hostedStudy),
  );
  const model = local ? run.runtime.modelAlias : frozenModel;
  if (local) {
    assert.equal(run.runtime.modelFamily, "Qwen2.5-7B-Instruct");
    assert.equal(run.runtime.quantization, "Q4_K_M");
    assert.equal(run.runtime.seed, 2026120703);
  }
  assert.equal(run.comparisonMode, "conditional-matched");
  const { inputAudit, schedule } = await plan();
  assert.deepEqual(run.schedule, schedule);
  assert.deepEqual(run.inputAudit, inputAudit);
  assert.equal(run.budget.unresolvedSlots, 0);
  assert.equal(receipts.length, run.receiptCount);
  assert(receipts.length <= schedule.length);
  assert.equal(run.allowance.maximumPhysicalCalls, limit);
  if (!local) {
    assert.equal(run.allowance.freeHeadroom, 300);
    assert.equal(run.allowance.perPhysicalCall, 200);
  }
  let debits = 0,
    repairs = 0,
    errors = 0;
  const attempts = [],
    rows = [];
  for (const [j, id] of freshIds.entries()) {
    const r = receipts[j];
    const row = { id, family: labels.get(id).family };
    if (!r) {
      row.previous = row.candidate = { status: "uncollected" };
      rows.push(row);
      continue;
    }
    assert.deepEqual({ id: r.id, arm: r.arm }, schedule[j]);
    assert.equal(r.model, model);
    assert.deepEqual(r.settings, settings);
    assert.equal(r.promptRevision, revisions[r.arm]);
    assert.equal(r.contextSha256, digest(freshContext(id)));
    assert.equal(r.attempts.length, r.physical.length);
    assert(r.physical.length <= 2);
    if (inputAudit[j][r.arm] === null) assert.equal(r.physical.length, 0);
    for (const [i, p] of r.physical.entries()) {
      const a = r.attempts[i];
      assert.equal(p.id, ++debits);
      assert.equal(p.physicalIndex, i + 1);
      assert(
        Number.isSafeInteger(a.time) &&
          Number.isSafeInteger(a.latencyMs) &&
          a.latencyMs >= 0,
      );
      assert(Number.isFinite(Date.parse(p.receivedAt)));
      if (!local)
        assert.equal(new Date(a.time).toISOString().slice(0, 10), run.day);
      if (i === 0) assert.equal(p.inputSha256, inputAudit[j][r.arm]);
      else {
        repairs++;
        assert.equal(r.attempts[i - 1].outcome, "invalid");
      }
      if (p.errorClass) {
        errors++;
        assert.equal(a.outcome, "provider_error");
        assert.equal(p.rawText, undefined);
      } else {
        assert.equal(typeof p.rawText, "string");
        assert.deepEqual(a.usage, p.usage);
      }
      attempts.push(a);
    }
    for (const arm of Object.keys(revisions)) {
      const scored = await decode(r, arm);
      const { provenance, ...value } = scored;
      const deterministic = inputAudit[j].deterministic[arm];
      if (deterministic)
        assert.deepEqual(
          { output: scored.output, code: scored.code ?? null },
          deterministic,
          id,
        );
      row[arm] = {
        ...value,
        origin: deterministic
          ? "pre-model"
          : value.status === "unmatched_initial_input" ||
              value.status === "unobserved_repair"
            ? "unavailable response"
            : r.arm === arm
              ? "native response"
              : "same-response replay",
      };
    }
    rows.push(row);
  }
  assert.equal(debits, run.budget.physicalDebits);
  assert(debits <= limit);
  const lat = attempts.map((a) => a.latencyMs).sort((a, b) => a - b);
  const mid = Math.floor(lat.length / 2);
  const usage = (field) => {
    const v = attempts
      .map((a) => a.usage?.[field])
      .filter((n) => Number.isSafeInteger(n) && n >= 0);
    return { reported: v.length, total: v.reduce((a, b) => a + b, 0) };
  };
  return {
    condition: local
      ? "local Qwen native or pre-model"
      : "Workers AI native or pre-model",
    model,
    settings,
    scheduled: rows.length,
    observedSlots: receipts.length,
    physicalCalls: debits,
    repairs,
    providerErrors: errors,
    medianLatencyMs: lat.length
      ? (lat[mid] + lat[Math.floor((lat.length - 1) / 2)]) / 2
      : null,
    promptTokens: usage("promptTokens"),
    outputTokens: usage("outputTokens"),
    ...summarize(rows),
    rows,
  };
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  assert.equal(process.argv.length, 4);
  const raw = readFileSync(process.argv[2], "utf8").trim();
  console.log(
    JSON.stringify(
      await scoreNative(
        raw ? raw.split("\n").map(JSON.parse) : [],
        JSON.parse(readFileSync(process.argv[3], "utf8")),
      ),
      null,
      2,
    ),
  );
}
