import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { allowance } from "../fresh/ledger.mjs";
import anchor from "./primary-anchor.json" with { type: "json" };
import * as protocol from "./protocol.mjs";
import { priorUsage as before } from "../price-grounding/collect.mjs";
import {
  compareMessages,
  carryArchive,
  collectIfMain,
} from "../matched-pricing/collection.mjs";
export const comparePrompts = (run) => compareMessages(protocol, run);
export const priorUsage = async (check) => {
  assert(
    anchor?.receiptsHash && anchor?.runHash,
    "The primary collection must close and publish its evidence before this follow-up.",
  );
  const path = "docs/evidence/v15-hosted.json";
  const receipt = await readFile(new URL("../../" + path, import.meta.url));
  assert.equal(
    createHash("sha256").update(receipt).digest("hex"),
    anchor.publicSmokeHash,
    path,
  );
  const smoke = JSON.parse(receipt).livePriceReview;
  assert(
    Date.parse(check.checkedAt) >= Date.parse(smoke.checkedAt),
    "Account check predates public smoke.",
  );
  assert(
    Number.isSafeInteger(smoke.physicalModelAttempts) &&
      smoke.physicalModelAttempts > 0,
  );
  const sameDay = check.checkedAt.slice(0, 10) === smoke.checkedAt.slice(0, 10);
  const publicCalls = sameDay ? smoke.physicalModelAttempts : 0;
  const earlier = await carryArchive(
    { ...check, priorAppAttempts: check.priorAppAttempts - publicCalls },
    {
      directory: "eval/price-grounding",
      runHash: anchor.runHash,
      receiptsHash: anchor.receiptsHash,
      before,
    },
  );
  // This production smoke has no published token usage. Reserve its full
  // worst-case footprint even when account-wide telemetry has not updated.
  const publicAllowance = publicCalls * allowance.perPhysicalCall;
  return {
    ...earlier,
    physicalCalls: earlier.physicalCalls + publicCalls,
    dailyEstimatedNeurons: earlier.dailyEstimatedNeurons + publicAllowance,
    accountUsageProjection: earlier.accountUsageProjection + publicAllowance,
    publicSmokeAttempts: publicCalls,
    publicSmokeAllowance: publicAllowance,
    receiptHashes: { ...earlier.receiptHashes, [path]: anchor.publicSmokeHash },
  };
};
await collectIfMain(
  import.meta.url,
  {
    name: "price-grounding-reserve",
    inputsSha256:
      "eba2b20d2f92241ad59bf14de923929e536f055dfc7e19ee8fcda6bb50093d7e",
    maximumPhysicalCalls: 52,
    batchSlots: 12,
    protocol,
    additionalSources: [
      "eval/price-grounding/collect.mjs",
      "docs/evidence/v15-hosted.json",
      "eval/price-grounding-reserve/primary-anchor.json",
    ],
  },
  priorUsage,
);
