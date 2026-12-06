// This module can run on the Worker. Gold labels and the scorer stay offline.
import inputs from "./inputs.json" with { type: "json" };
import {
  defaultSpec,
  initialRules,
} from "../../packages/semantic-engine/index.ts";

export const freshIds = Object.freeze(inputs.map(({ id }) => id));
export const primarySchedule = Object.freeze(
  freshIds.flatMap((id, index) =>
    (index % 2 ? ["candidate", "previous"] : ["previous", "candidate"]).map(
      (arm) => ({ id, arm }),
    ),
  ),
);
export const historicalSchedule = Object.freeze(
  freshIds.map((id) => ({ id, arm: "historical" })),
);

export function freshContext(id) {
  const item = inputs.find((row) => row.id === id);
  if (!item) throw Error("Unknown fresh case.");
  return {
    requestId: id,
    request: item.request,
    role: "editor",
    head: 1,
    data: {
      dataVersion: 0,
      paidConfirmed: 0,
      freeConfirmed: 0,
      paidQuotedCents: 0,
    },
    spec: defaultSpec(),
    rules: initialRules(),
    sources: [
      {
        id: "brief",
        version: 1,
        text: "Ticket revenue at capacity should cover workshop expense. The accepted paid ticket costs $25.",
      },
      ...structuredClone(item.sources),
      { id: "request-" + id, version: 1, text: item.request },
    ],
    thread: [],
  };
}
