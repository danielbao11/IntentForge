import { matchedScorer } from "../matched-pricing/score.mjs";
import expected from "./expected.json" with { type: "json" };
import * as protocol from "./protocol.mjs";
export const { grade, decode } = matchedScorer(protocol, expected);
export const labels = new Map(expected.map((t) => [t.id, t]));
export function summarize(rows) {
  const families = {
    all: rows,
    ...Object.fromEntries(
      [...new Set(expected.map((x) => x.family))].map((f) => [
        f,
        rows.filter((r) => r.family === f),
      ]),
    ),
  };
  function perArm(items, arm) {
    const outputs = items.map((r) => r[arm]);
    const complete = outputs.filter((x) => x.status === "assessed");
    return {
      scheduled: items.length,
      assessed: complete.length,
      valid: complete.filter((x) => x.valid).length,
      exact: complete.filter((x) => x.exact).length,
      correctSourceAndPrice: complete.filter(
        (x) => x.exact && x.correctSource === true,
      ).length,
      wrongProposals: complete.filter(
        (x) =>
          x.observedKind === "proposal" &&
          (!x.exact || x.correctSource === false),
      ).length,
      preModel: complete.filter((x) => x.origin === "pre-model").length,
    };
  }
  const accepted = (r) => r.exact && r.correctSource !== false;
  const paired = {
    both: [],
    candidateOnly: [],
    previousOnly: [],
    neither: [],
    incomplete: [],
  };
  for (const r of rows) {
    const a = r.previous,
      b = r.candidate;
    let key = "incomplete";
    if (a.status === "assessed" && b.status === "assessed")
      key = accepted(a)
        ? accepted(b)
          ? "both"
          : "previousOnly"
        : accepted(b)
          ? "candidateOnly"
          : "neither";
    paired[key].push(r.id);
  }
  return {
    families: Object.fromEntries(
      Object.entries(families).map(([f, items]) => [
        f,
        {
          previous: perArm(items, "previous"),
          candidate: perArm(items, "candidate"),
        },
      ]),
    ),
    paired,
  };
}
