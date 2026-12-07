import cases from "./inputs.json" with { type: "json" };
import { defineProtocol } from "../matched-pricing/protocol.mjs";
export const { room, revisions, freshContext, freshIds, primarySchedule } =
  defineProtocol(cases, "price-grounding-reserve-evaluation", 15, 16);
