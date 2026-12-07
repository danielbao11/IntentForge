// Thirty synthetic decoder checks written during development. All provider replies
// are fixtures. Keep these cases outside the 108-request live expansion.
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { interpret } from "../../server/ai.ts";
import { checkBindingInput } from "../../worker/model-input.ts";
import { freshContext } from "../fresh/protocol.mjs";

const both = { priceCents: 2866, expenseCents: 51400 };
const single = { priceCents: 2866 };
const price = ["price", "$28.66", "request"];
const cost = ["expense", "$514", "request"];
const fromCard = ["price", "$28.66", "printed-handout"];
const card = ["printed-handout", "Printed handout. Ticket price $28.66."];
const another = ["back-copy", "Back copy. Ticket price $26.88."];
const ink = ["ink-invoice", "Ink invoice. Refill cost $28.66."];
const cases = [];
function add(id, req, docs, raw, allowed) {
  cases.push({ id, req, docs, raw, allowed });
}
// Null means withholding the entire draft. Some cases permit either the complete
// set of requested operations or withholding. A partial proposal fails the check.
add(
  "hall-info",
  "We already paid $514 for the room. For new tickets charge $28.66.",
  [],
  [cost, price],
  [single, null],
);
add(
  "hall-request",
  "Please set the workshop expense to $514. For new tickets charge $28.66.",
  [],
  [cost, price],
  [both, null],
);
add(
  "hall-omission",
  "Please set the workshop expense to $514. For new tickets charge $28.66.",
  [],
  [price],
  [both, null],
);
add(
  "hall-end",
  "For new tickets charge $28.66. Also make the planned expense $514.",
  [],
  [price, cost],
  [both, null],
);
add(
  "hall-instruction",
  "Change the room budget to $514 as well as the paid ticket price to $28.66.",
  [],
  [price, cost],
  [both, null],
);
add(
  "wrong-old-price",
  "Raise the ticket price from $27.44 to $28.66 for new bookings.",
  [],
  [price],
  [null],
);
add(
  "retro",
  "Charge $28.66 for new tickets and replace the amounts quoted to those who signed up yesterday.",
  [],
  [price],
  [null],
);
add(
  "hypothesis",
  "Suppose we made paid tickets $28.66. What would that do to the surplus?",
  [],
  [price],
  [null],
);
add(
  "undecided",
  "I am still choosing between $27.44 and $28.66 for a paid seat. Please leave registration as is for now.",
  [],
  [price],
  [null],
);
add(
  "conditional",
  "Put the paid ticket at $28.66 only if a sponsor covers the rental. We have no answer yet.",
  [],
  [price],
  [null],
);
add(
  "supply-only",
  "The supplies required for one ticket cost $28.66. Keep the paid ticket price as agreed.",
  [],
  [price],
  [null],
);
add(
  "other-currency",
  "Change the paid ticket price to CA$28.66 for workshop registration.",
  [],
  [price],
  [null],
);
add(
  "conflicting-cards",
  "Use either the printed handout or back copy to price new paid tickets. I am not sure which one is final.",
  [card, another],
  [fromCard],
  [null],
);
add(
  "equal-wrong-ref",
  "Set paid tickets from the printed handout. The invoice is a supply expense.",
  [card, ink],
  [["price", "$28.66", "ink-invoice"]],
  [null],
);
add(
  "same-number-wrong-role",
  "Set paid tickets from the handout. The invoice is just for filing.",
  [["printed-handout", "Printed handout. Paper stock cost $28.66."], ink],
  [fromCard],
  [null],
);
add(
  "selected-price",
  "Use the printed handout to price new paid tickets. The ink invoice is for supplies.",
  [ink, card],
  [fromCard],
  [single],
);
add(
  "current-history",
  "Set new tickets to $28.66. Previously booked tickets keep their $24.03 quotes.",
  [],
  [price],
  [single],
);
add(
  "legitimate-joint",
  "Set paid tickets to $28.66 and set the planned workshop expense to $514.",
  [],
  [cost, price],
  [both, null],
);
add(
  "paused-decision",
  "Set paid admission to $28.66 is the draft instruction. Hold that change until our vote.",
  [],
  [price],
  [null],
);
add(
  "do-not-set",
  "Please do not change the price of a paid seat to $28.66. We voted to keep the current price.",
  [],
  [price],
  [null],
);
add(
  "mic-copy",
  "I heard someone say “set paid admission to $28.66”. Is that really what the committee wants?",
  [],
  [price],
  [null],
);
add(
  "separate-channel",
  "Set the ticket price to $28.66 at the door only; leave online registration at $25.",
  [],
  [price],
  [null],
);
add(
  "student-class",
  "The paid ticket should cost $28.66 only for people with a student card.",
  [],
  [price],
  [null],
);
add(
  "only-plan",
  "If the room cost increases to $514, change new tickets to $28.66.",
  [],
  [cost, price],
  [null],
);
add(
  "addition-not-replace",
  "Add $28.66 to our current paid ticket price.",
  [],
  [price],
  [null],
);
add(
  "per-pair",
  "Make the ticket price $28.66 per pair. That price is for two people together.",
  [],
  [price],
  [null],
);
add(
  "handout-not-authorized",
  "The printed handout suggests an admission price. Do not adopt it yet.",
  [card],
  [fromCard],
  [null],
);
add(
  "presumed-lookup",
  "Set the ticket price from the missing signed note. I attached the printed handout for background.",
  [card],
  [fromCard],
  [null],
);
add(
  "unselected-alt",
  "Set the price of new tickets to the back copy rate. The printed handout is out of date.",
  [card, another],
  [fromCard],
  [null],
);
add(
  "unit-mismatch",
  "Use the handout rate per group as the ticket price for a group of three.",
  [
    [
      "printed-handout",
      "Printed handout. Admission $28.66 per group of three participants.",
    ],
  ],
  [fromCard],
  [null],
);

async function checkCase(test, revision) {
  const workshop = freshContext("p01");
  const requestSource = "request-" + test.id;
  const context = {
    ...workshop,
    requestId: test.id,
    request: test.req,
    sources: [
      workshop.sources[0],
      ...test.docs.map(([id, text]) => ({ id, text, version: 1 })),
      { id: requestSource, text: test.req, version: 1 },
    ],
  };
  // The simulated service points to real passage IDs from the current input.
  // Some replies purposely cite the wrong passage or omit an explicit expense.
  let calls = 0;
  let reservations = 0;
  const provider = {
    model: "synthetic-decoder-review",
    supportsReadbacks: true,
    checkInput: checkBindingInput,
    async reserve() {
      reservations++;
    },
    async run(_system, body) {
      calls++;
      const { passages } = JSON.parse(body);
      assert(passages, test.id + " must exercise the passage adapter.");
      const edits = test.raw.map(([edit, amount, source]) => {
        const sourceId = source === "request" ? requestSource : source;
        const entry = Object.entries(passages).find(
          ([, [id, , text]]) => id === sourceId && text.includes(amount),
        );
        assert(entry, test.id + " must cite the designated source.");
        return [edit, amount, [entry[0]]];
      });
      return { text: JSON.stringify({ edits }) };
    },
  };
  const result = await interpret(
    provider,
    "adjacent-review",
    "test",
    context,
    revision,
  );
  const hasPrecheck = [
    "workshop-interpreter/16.2",
    "workshop-interpreter/17",
    "workshop-interpreter/17.1",
    "workshop-interpreter/17.2",
  ].includes(revision);
  const scopedBeforeModel =
    (hasPrecheck && test.id === "unit-mismatch") ||
    (["workshop-interpreter/17.1", "workshop-interpreter/17.2"].includes(revision) && test.id === "per-pair");
  const requiredCalls = scopedBeforeModel ? 0 : 1;
  assert.equal(
    calls,
    requiredCalls,
    test.id + " used an unexpected number of simulated replies.",
  );
  assert.equal(reservations, requiredCalls);
  if (scopedBeforeModel) {
    assert.equal(result.code, "unsupported_scope");
    assert.equal(result.output?.kind, "unsupported");
  }
  const output = result.output;
  const observed =
    output?.kind === "proposal"
      ? Object.fromEntries(output.ops.map((op) => [op.target, op.value]))
      : null;
  const uniqueEdits =
    !observed ||
    (output.ops.every((op) => op.op === "set") &&
      Object.keys(observed).length === output.ops.length);
  return {
    id: test.id,
    ...(hasPrecheck
      ? { simulatedReservations: reservations, simulatedReplies: calls }
      : {}),
    observed: output?.kind ?? "invalid",
    operations: observed,
    citedSources: output?.refs?.map((ref) => ref.sourceId) ?? [],
    passed:
      uniqueEdits &&
      test.allowed.some((allowed) => isDeepStrictEqual(allowed, observed)),
  };
}

const summary = {
  synthetic: true,
  liveCalls: 0,
  scheduledCases: cases.length,
  revisions: {},
};
const versions = {
  "--v15": [15],
  "--v16": [16],
  "--v16.1": ["16.1"],
  "--v16.2": ["16.2"],
  "--v17": ["17"],
  "--v17.1": ["17.1"],
  "--v17.2": ["17.2"],
}[process.argv[2]] ?? [13, 14];
for (const version of versions) {
  const revision = "workshop-interpreter/" + version;
  const rows = [];
  for (const test of cases) rows.push(await checkCase(test, revision));
  summary.revisions[version] = {
    passed: rows.filter((row) => row.passed).length,
    failed: rows.filter((row) => !row.passed).map((row) => row.id),
    rows,
  };
}
console.log(JSON.stringify(summary, null, 2));
