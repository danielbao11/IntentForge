import cases from "./inputs.json" with { type: "json" };
import { freshContext as workshop } from "../fresh/protocol.mjs";

export const room = "price-expansion-evaluation";
export const revisions = {
  previous: "workshop-interpreter/13",
  candidate: "workshop-interpreter/14",
};
export const freshIds = cases.map((row) => row.id);
export const primarySchedule = freshIds.map((id, i) => ({
  id,
  arm: i % 2 ? "candidate" : "previous",
}));
export function freshContext(id) {
  const row = cases.find((r) => r.id === id);
  if (!row) throw Error("Unknown price expansion case.");
  const state = workshop("p01");
  return {
    ...state,
    requestId: id,
    request: row.request,
    sources: [
      state.sources[0],
      ...structuredClone(row.sources),
      { id: "request-" + id, version: 1, text: row.request },
    ],
  };
}
