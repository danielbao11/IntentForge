import cases from "./inputs.json" with { type: "json" };
import { freshContext as workshopState } from "../fresh/protocol.mjs";

export const revisions = {
  previous: "workshop-interpreter/11",
  candidate: "workshop-interpreter/13",
};
export const freshIds = cases.map((row) => row.id);
export const primarySchedule = freshIds.map((id, i) => ({
  id,
  arm: i % 2 ? "candidate" : "previous",
}));
export const independentSchedule = primarySchedule.flatMap(({ id, arm }) => [
  { id, arm },
  { id, arm: arm === "previous" ? "candidate" : "previous" },
]);
export function freshContext(id) {
  const row = cases.find((r) => r.id === id);
  if (!row) throw Error("Unknown pricing confirmation case.");
  const state = workshopState("p01");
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
