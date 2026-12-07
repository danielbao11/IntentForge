import { verifyControl } from "../matched-pricing/control.mjs";
import { comparePrompts } from "./collect.mjs";
import { revisions } from "./protocol.mjs";
import { decode } from "./score.mjs";
await verifyControl({
  comparePrompts,
  revisions,
  decode,
  expected: "545fc5d00589b2274df43fc611458ff472d80e8d",
});
