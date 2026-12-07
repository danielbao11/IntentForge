import assert from "node:assert/strict";
import anchor from "./primary-anchor.json" with { type: "json" };
import * as protocol from "./protocol.mjs";
import { priorUsage as before } from "../price-grounding/collect.mjs";
import {
  compareMessages,
  carryArchive,
  collectIfMain,
} from "../matched-pricing/collection.mjs";
export const comparePrompts = (run) => compareMessages(protocol, run);
export const priorUsage = (check) => {
  assert(
    anchor?.receiptsHash && anchor?.runHash,
    "The primary collection must close and publish its evidence before this follow-up.",
  );
  return carryArchive(check, {
    directory: "eval/price-grounding",
    runHash: anchor.runHash,
    receiptsHash: anchor.receiptsHash,
    before,
  });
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
      "eval/price-grounding-reserve/primary-anchor.json",
    ],
  },
  priorUsage,
);
