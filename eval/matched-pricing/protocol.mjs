import { freshContext as workshop } from "../fresh/protocol.mjs";
export function defineProtocol(cases, room, previous, candidate) {
  const revisions = {
    previous: "workshop-interpreter/" + previous,
    candidate: "workshop-interpreter/" + candidate,
  };
  const freshIds = cases.map((row) => row.id);
  const primarySchedule = freshIds.map((id, i) => ({
    id,
    arm: i % 2 ? "candidate" : "previous",
  }));
  function freshContext(id) {
    const row = cases.find((r) => r.id === id);
    if (!row) throw Error("Unknown case in this pricing study.");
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

  return { room, revisions, freshIds, primarySchedule, freshContext };
}
