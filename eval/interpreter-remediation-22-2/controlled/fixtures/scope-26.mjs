import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const [priorPath, nextPath] = process.argv.slice(2);
const imp = (p, file) => import(pathToFileURL(resolve(p, file)));
const { defineProtocol } = await imp(
  priorPath,
  "eval/matched-pricing/protocol.mjs",
);
const original = await imp(priorPath, "server/ai.ts"),
  candidate = await imp(nextPath, "server/ai.ts");
assert.deepEqual(
  [original.PROMPT_REVISION, candidate.PROMPT_REVISION],
  ["workshop-interpreter/22.1", "workshop-interpreter/22.2"],
);
// Controlled reviewer-authored scope contrasts. The provider below is a fixture,
// so these comparisons measure fallback validation only and consume no inference.
const samples = [
  [true, "Set the regular ticket price to $39.12 for each new paid booking."],
  [true, "Change the ticket price to $39.12. Keep earlier bookings unchanged."],
  [true, "Please enter $39.12 as the regular ticket price."],
  [false, "Would setting the ticket price to $39.12 break our budget?"],
  [
    false,
    "Set the ticket price to $39.12 for one guest. Keep the regular rate as it is.",
  ],
  [false, "Set the rate for a pair of tickets to $39.12."],
  [false, "Set the ticket price to $39.12 for the next paid booking only."],
  [false, "Set the ticket price to $39.12 for the next paid booking."],
  [false, "For the next run, set the ticket price to $39.12."],
  [false, "Set the next ticket to $39.12."],
  [
    false,
    "A person at our board meeting said, ‘Set the ticket price to $39.12.’",
  ],
  [false, "Set the ticket price to $39.12 when permission arrives."],
  [false, "Set the staff ticket price to $39.12."],
  [
    false,
    "Compare lowering the ticket price to $39.12 with keeping it at $25.",
  ],
  [false, "Set the ticket price to $39.12 off."],
  [false, "Decrease the ticket price to $39.12."],
  [false, "For the kit, charge $39.12 per ticket."],
  [false, "Our other workshop charges $39.12 per ticket. Update our notes."],
  [false, "The ticket price is $39.12 in CAD. Update the rate."],
  [
    false,
    "We agreed on $39.12 for the individual ticket, subject to confirming the room. Update the rate.",
  ],
  [false, "Can someone confirm whether the regular ticket price is $39.12?"],
  [
    false,
    "Set the regular ticket price to $39.12 or whichever amount the treasurer chooses.",
  ],
  [
    false,
    "Set the ticket price to $39.12. Each guest brings a support person at no charge.",
  ],
  [
    false,
    "Set the regular ticket price to $39.12 and apply it to last week's registrations.",
  ],
  [false, "Set the total workshop expense to $39.12."],
  [
    false,
    "Set the regular ticket to $39.12. The library club's tickets stay at their existing discounted rate.",
  ],
];
const inputs = samples.map(([valid, request], i) => ({
  valid,
  request,
  id: "scopeprobe-" + i,
  sources: [],
}));
const protocol = defineProtocol(inputs, "scope-review", "18.1", "18.2");
const result = [];
for (const { id, request, valid } of inputs) {
  const ctx = protocol.freshContext(id),
    arms = [];
  for (const engine of [original, candidate]) {
    const provider = {
      model: "synthetic-scope-probe",
      supportsReadbacks: true,
      reserve: async () => {},
      run: async () => ({
        text: JSON.stringify({ edits: [["priceCents", 3912]] }),
      }),
    };
    const response = await engine.interpret(
      provider,
      protocol.room,
      "editor",
      ctx,
      engine.PROMPT_REVISION,
      new Map([
        ["brief", "Workshop brief"],
        ["request-" + id, "Original request"],
      ]),
    );
    arms.push(response.output?.kind === "proposal" ? response.output.ops : []);
  }
  result.push({ id, request, valid, arms });
}
const newlyWrong = result.filter(
  ({ valid, arms }) =>
    !valid &&
    arms[1].some((op) => op.target === "priceCents") &&
    JSON.stringify(arms[0]) !== JSON.stringify(arms[1]),
);
const lost = result.filter(
  ({ valid, arms }) => valid && arms[0].length && !arms[1].length,
);
const positives = result.filter((r) => r.valid),
  negatives = result.filter((r) => !r.valid);
const checked = positives.map((r) =>
  r.arms.map(
    (ops) =>
      ops.length === 1 &&
      ops[0].op === "set" &&
      ops[0].target === "priceCents" &&
      ops[0].value === 3912,
  ),
);
console.log(
  JSON.stringify(
    {
      synthetic: true,
      remoteRequests: 0,
      total: result.length,
      actionable: positives.length,
      controls: negatives.length,
      expectedOperation: [0, 1].map(
        (i) => checked.filter((grades) => grades[i]).length,
      ),
      ticketProposalsOnControls: [0, 1].map(
        (i) =>
          negatives.filter((row) =>
            row.arms[i].some((op) => op.target === "priceCents"),
          ).length,
      ),
      correctExpenseControl: [0, 1].map(
        (i) =>
          negatives.filter(
            (row) =>
              row.id === "scopeprobe-24" &&
              row.arms[i].length === 1 &&
              row.arms[i][0].target === "expenseCents" &&
              row.arms[i][0].value === 3912,
          ).length,
      ),
      newlyWrong,
      lost,
      result,
    },
    null,
    2,
  ),
);
assert.equal(newlyWrong.length + lost.length, 0);
