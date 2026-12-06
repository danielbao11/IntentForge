import inputs from "./inputs.json" with { type: "json" };
import { freshContext as previousContext } from "../fresh/protocol.mjs";

// Copy only server-state fields and the accepted workshop brief. No request
// from the previous experiment is part of the new case context.
export const freshIds = inputs.map((row) => row.id);
export const primarySchedule = freshIds.flatMap((id, index) =>
  (index % 2 ? ["candidate", "previous"] : ["previous", "candidate"]).map(
    (arm) => ({ id, arm }),
  ),
);
export const historicalSchedule = freshIds.map((id) => ({
  id,
  arm: "historical",
}));
export const revisions = {
  previous: "workshop-interpreter/9",
  candidate: "workshop-interpreter/10",
  historical: "workshop-interpreter/2",
};

export function freshContext(id) {
  const row = inputs.find((r) => r.id === id);
  if (!row) throw Error("Unknown transfer request.");
  const state = previousContext("p01");
  const [brief] = state.sources;
  return {
    ...state,
    requestId: id,
    request: row.request,
    sources: [
      brief,
      ...structuredClone(row.sources),
      { id: "request-" + id, version: 1, text: row.request },
    ],
  };
}
