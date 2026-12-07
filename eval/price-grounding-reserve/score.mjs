import expected from "./expected.json" with { type: "json" };
import * as protocol from "./protocol.mjs";
import { matchedScorer, reportIfMain } from "../matched-pricing/score.mjs";
export const { grade, decode, analyze } = matchedScorer(protocol, expected);
await reportIfMain(import.meta.url, analyze);
