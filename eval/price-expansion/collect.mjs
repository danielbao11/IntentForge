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
import { priorUsage as beforeConfirmation } from "../price-confirmation/collect.mjs";
import {
  room,
  revisions,
  freshContext,
  freshIds,
  primarySchedule,
} from "./protocol.mjs";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const receiptsPath = "eval/price-confirmation/results/receipts.ndjson";
const receiptsHash =
  "e801076f5621abe4d8755338c51fe10aeba57c35e13ba2c34511146c1df1b0cb";
async function pinned(path, digest) {
  const bytes = await readFile(new URL("../../" + path, import.meta.url));
  assert.equal(sha(bytes), digest, path);
  return bytes.toString("utf8");
}
export async function priorUsage(check) {
  const run = JSON.parse(
    await pinned(
      "eval/price-confirmation/results/run.json",
      "2c19ed26eebd8fd39acebdc8a9944d486484a10a06856231cb8ca1c57d88bd35",
    ),
  );
  const last = run.budget.checkpoints.at(-1);
  const day = check.checkedAt.slice(0, 10);
  assert(day >= last.day);
  const sameDay = day === last.day;
  const earlier = await beforeConfirmation({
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

export async function comparePrompts(run = interpret) {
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
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  try {
    await runCollection({
      name: "workshop-price-expansion/1",
      directory: "eval/price-expansion",
      inputsSha256:
        "b7046094a243589ccb1feba89edf3c10817931958d5020d5f127ef46f167405d",
      room,
      revisions,
      context: freshContext,
      primarySchedule,
      historicalSchedule: [],
      comparisonMode: "matched",
      inputAudit: await comparePrompts(),
      maximumPhysicalCalls: 116,
      batchSlots: 9,
      allowShortBatch: true,
      budgetMode: "account-high-water/1",
      carryPrior: priorUsage,
      additionalSources: [
        "eval/price-expansion/collect.mjs",
        "eval/pricing/score.mjs",
        "eval/transfer/score.mjs",
        "eval/fresh/protocol.mjs",
        "eval/fresh/inputs.json",
        "eval/price-confirmation/collect.mjs",
        "eval/pricing/collect.mjs",
      ],
      checkRevisions(m) {
        assert.equal(m.PROMPT_REVISION, revisions.candidate);
      },
    });
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
