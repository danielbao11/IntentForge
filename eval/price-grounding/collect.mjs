import * as protocol from "./protocol.mjs";
import { priorUsage as before } from "../price-expansion/collect.mjs";
import {
  compareMessages,
  carryArchive,
  collectIfMain,
} from "../matched-pricing/collection.mjs";
export const comparePrompts = (run) => compareMessages(protocol, run);
export const priorUsage = (check) =>
  carryArchive(check, {
    directory: "eval/price-expansion",
    runHash: "d77a08855a46b7c30b13f7ed5dd3e3035a712d88d340f442ab983bbe01b08c76",
    receiptsHash:
      "d6f9f7529647a1b78cebb9884affc2e2dc86949db6c9ae6da1da3caa45685bdf",
    before,
  });
await collectIfMain(
  import.meta.url,
  {
    name: "price-grounding",
    inputsSha256:
      "28c6390459e8974367a0bfd540d6f22088b0ec3480a4f7fb2ffa7f34a94e4f58",
    maximumPhysicalCalls: 128,
    batchSlots: 20,
    protocol,
    additionalSources: [],
  },
  priorUsage,
);
