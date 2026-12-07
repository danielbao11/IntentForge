import assert from "node:assert/strict";
import anchor from "./primary-anchor.json" with { type: "json" };
import { verifyControl } from "../matched-pricing/control.mjs";
import { comparePrompts } from "./collect.mjs";
import { revisions } from "./protocol.mjs";
import { decode } from "./score.mjs";
assert(
  anchor?.candidateRef,
  "The primary candidate must be locked before checking its release.",
);
await verifyControl({
  comparePrompts,
  revisions,
  decode,
  expected: anchor.candidateRef,
});
