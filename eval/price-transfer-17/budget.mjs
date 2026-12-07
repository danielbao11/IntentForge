import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { allowance } from "../fresh/ledger.mjs";
import { priorUsage as before } from "../price-grounding-reserve/collect.mjs";
import { carryArchive } from "../matched-pricing/collection.mjs";
import anchor from "./prior-anchor.json" with { type: "json" };
const dated = (checkedAt, n) => ({ checkedAt, n });
export async function priorUsage(check) {
  const ref = Date.parse(check.checkedAt),
    day = check.checkedAt.slice(0, 10),
    funded = [];
  const hashes = {};
  for (const [path, hash] of Object.entries(anchor.hosted)) {
    const bytes = await readFile(new URL("../../" + path, import.meta.url));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), hash, path);
    hashes[path] = hash;
    const r = JSON.parse(bytes);
    if (r.liveSharedAdmissionCheck)
      funded.push(
        dated(
          r.liveSharedAdmissionCheck.checkedAt,
          r.liveSharedAdmissionCheck.attempts.length,
        ),
        dated(
          r.livePriceReview.checkedAt,
          r.livePriceReview.physicalModelAttempts,
        ),
      );
    else
      funded.push(
        dated(r.groupRefusal.checkedAt, r.groupRefusal.attempts.length),
        dated(
          r.liveIndividualPriceAttempt.checkedAt,
          r.liveIndividualPriceAttempt.attempts.length,
        ),
      );
  }
  assert(
    funded.every(
      (x) =>
        Date.parse(x.checkedAt) <= ref && Number.isSafeInteger(x.n) && x.n >= 0,
    ),
  );
  const known = funded
    .filter((e) => e.checkedAt.startsWith(day))
    .reduce((n, e) => n + e.n, 0);
  const additional = check.additionalKnownAttempts ?? 0;
  assert(Number.isSafeInteger(additional) && additional >= 0);
  const extra = known + additional;
  const earlier = await carryArchive(
    { ...check, priorAppAttempts: check.priorAppAttempts - extra },
    {
      directory: "eval/price-grounding-reserve",
      receiptsHash: anchor.receipts,
      runHash: anchor.run,
      before,
    },
  );
  const reserve = extra * allowance.perPhysicalCall;
  return {
    ...earlier,
    physicalCalls: earlier.physicalCalls + extra,
    dailyEstimatedNeurons: earlier.dailyEstimatedNeurons + reserve,
    accountUsageProjection: earlier.accountUsageProjection + reserve,
    hostedAttempts: known,
    additionalKnownAttempts: additional,
    additionalAllowance: reserve,
    receiptHashes: { ...earlier.receiptHashes, ...hashes },
  };
}
export function requireClearProvider(check) {
  assert.equal(check.plan, "Workers Free");
  assert(
    ["provider-confirmed-recovery", "published-retry-window-elapsed"].includes(
      check.recovery?.basis,
    ),
    "Native provider rate limit needs a verified recovery or elapsed provider retry window.",
  );
  const cleared = Date.parse(check.recovery.at),
    verified = Date.parse(check.checkedAt);
  assert(
    cleared > Date.parse(anchor.lastRateLimitAt) && cleared <= verified,
    "Recovery must follow last known rate-limit observation.",
  );
  assert(
    check.recovery.evidence?.trim().length >= 10,
    "Record the recovery evidence in the private operator check.",
  );
}
