// One native Free provider stream per case. Replaying another decoder never
// grants that decoder permission to acquire a different model response.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { interpret } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { frozenModel } from "../language-context.mjs";
import { runCollection } from "../fresh/collect.mjs";
import { unitCost } from "../fresh/ledger.mjs";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function pinned(path, digest) {
  const bytes = await readFile(new URL("../../" + path, import.meta.url));
  assert.equal(sha(bytes), digest, path);
  return bytes.toString("utf8");
}
export async function carryArchive(
  check,
  { directory, receiptsHash, runHash, before },
) {
  const receiptsPath = directory + "/results/receipts.ndjson";
  const run = JSON.parse(
    await pinned(directory + "/results/run.json", runHash),
  );
  const last = run.budget.checkpoints.at(-1);
  const day = check.checkedAt.slice(0, 10);
  assert(day >= last.day);
  const sameDay = day === last.day;
  const earlier = await before({
    ...check,
    priorAppAttempts: sameDay ? run.priorAppAttempts : 0,
  });
  let calls = earlier.physicalCalls,
    daily = earlier.dailyEstimatedNeurons,
    tail = 0;
  const ids = [];
  for (const line of (await pinned(receiptsPath, receiptsHash))
    .trim()
    .split("\n")) {
    const r = JSON.parse(line);
    assert.equal(r.physical.length, r.attempts.length);
    for (const [i, a] of r.attempts.entries()) {
      ids.push(r.physical[i].id);
      assert(
        a.time <= Date.parse(check.checkedAt),
        "Account check predates a known call.",
      );
      if (new Date(a.time).toISOString().slice(0, 10) !== day) continue;
      calls++;
      daily += unitCost(a.usage);
      if (r.physical[i].id > last.previousDebits) tail += unitCost(a.usage);
    }
  }
  assert.equal(run.budget.unresolvedSlots, 0);
  assert.deepEqual(
    ids,
    Array.from({ length: run.budget.physicalDebits }, (_, i) => i + 1),
  );
  assert.equal(
    check.priorAppAttempts,
    calls,
    "Include every previous same-day physical call.",
  );
  const anchor = sameDay ? last.meterUpperBound + last.unpostedAllowance : 0;
  return {
    physicalCalls: calls,
    dailyEstimatedNeurons: daily,
    anchorUpper: anchor,
    anchorTime: last.checkedAt,
    tailEstimatedNeurons: tail,
    accountUsageProjection: Math.max(daily, anchor + tail),
    receiptHashes: { ...earlier.receiptHashes, [receiptsPath]: receiptsHash },
  };
}

export async function compareMessages(
  { room, revisions, freshContext, freshIds },
  run = interpret,
) {
  const rows = [];
  for (const id of freshIds) {
    const row = { id, withinByteLimit: true };
    for (const [arm, revision] of Object.entries(revisions)) {
      let digest,
        attempted = false;
      await run(
        {
          model: frozenModel,
          supportsReadbacks: true,
          checkInput(system, body) {
            checkBindingInput(system, body);
            digest = sha(JSON.stringify(bindingInput(system, body)));
          },
          async reserve() {
            throw Error("Offline preflight.");
          },
          async run() {
            attempted = true;
            throw Error("Offline preflight.");
          },
        },
        room,
        "study-operator",
        freshContext(id),
        revision,
      );
      assert(!attempted);
      assert(digest, "No admissible first prompt for " + id + " under " + arm);
      row[arm] = digest;
    }
    assert.equal(
      row.candidate,
      row.previous,
      "Matched design requires identical messages for " + id,
    );
    rows.push(row);
  }
  return rows;
}

export async function collectIfMain(url, study, priorUsage) {
  if (!process.argv[1] || pathToFileURL(resolve(process.argv[1])).href !== url)
    return;
  const { room, revisions, freshContext, primarySchedule } = study.protocol;
  try {
    await runCollection({
      name: "workshop-" + study.name + "/1",
      directory: "eval/" + study.name,
      inputsSha256: study.inputsSha256,
      room,
      revisions,
      context: freshContext,
      primarySchedule,
      historicalSchedule: [],
      comparisonMode: "matched",
      inputAudit: await compareMessages(study.protocol),
      maximumPhysicalCalls: study.maximumPhysicalCalls,
      batchSlots: study.batchSlots,
      allowShortBatch: true,
      budgetMode: "account-high-water/1",
      carryPrior: priorUsage,
      additionalSources: [
        "eval/" + study.name + "/collect.mjs",
        "eval/matched-pricing/collection.mjs",
        "eval/matched-pricing/score.mjs",
        "eval/matched-pricing/protocol.mjs",
        "eval/pricing/score.mjs",
        "eval/transfer/score.mjs",
        "eval/fresh/protocol.mjs",
        "eval/fresh/inputs.json",
        "eval/price-confirmation/collect.mjs",
        "eval/pricing/collect.mjs",
        "eval/price-expansion/collect.mjs",
        ...(study.additionalSources ?? []),
      ],
      checkRevisions(m) {
        assert.equal(m.PROMPT_REVISION, revisions.candidate);
      },
    });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
