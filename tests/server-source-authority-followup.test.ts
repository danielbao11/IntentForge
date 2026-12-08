import assert from "node:assert/strict";
import { test } from "node:test";
import {
  conditionalCapacityQuestion,
  settledSourceEdit,
} from "../server/source-authority-followup.ts";
import type { Spec } from "../packages/semantic-engine/types.ts";
const spec: Spec = {
  schemaVersion: 1,
  title: "Studio workshop",
  capacity: 40,
  freePlaces: 8,
  priceCents: 2500,
  expenseCents: 65000,
  fields: [],
};
interface Document {
  id: string;
  title: string;
  text: string;
  truncated?: boolean;
}
function sources(request: string, docs: Document[] = []) {
  return [
    ...docs,
    { id: "request-local", title: "Original request", text: request },
  ];
}
function read(request: string, docs: Document[] = []) {
  const all = sources(request, docs);
  return settledSourceEdit(
    request,
    all,
    spec,
    new Map(all.map((s) => [s.id, s.title])),
  );
}
const limit = "Set the workshop-wide enrollment limit to 61.";
const budget = "Enter $812.40 as the whole workshop cost.";
const fee =
  "Use 34 dollars and 12 cents as the ticket price for each paying registrant going forward.";
test("a complete assignment after event context preserves its field, amount, units and literal quote", () => {
  for (const [sentence, target, value] of [
    [limit, "capacity", 61],
    [budget, "expenseCents", 81240],
    [fee, "priceCents", 3412],
    [
      "Call the workshop itself “Brass Harmonics” wherever the registration page shows its name.",
      "title",
      "Brass Harmonics",
    ],
  ] as const) {
    const out = read(
      "The museum is preparing a printing workshop in the binding room. " +
        sentence,
    );
    assert.deepEqual(out?.ops, [{ op: "set", target, value }]);
    assert.deepEqual(out?.refs, [
      { sourceId: "request-local", quote: sentence },
    ]);
  }
});
test("a pinned document delegates one field; a comparison, second action or different destination cannot supply authority", () => {
  const docs = [
    {
      id: "minutes",
      title: "Signed minutes",
      text: "Signed minutes. " + limit,
    },
    {
      id: "inventory",
      title: "Travel allowance",
      text: "Travel allowance. Set the workshop-wide enrollment limit to 72.",
    },
  ];
  const request =
    "Use the approved enrollment limit from Signed minutes. Travel allowance covers a different activity.";
  const out = read(request, docs);
  assert.deepEqual(out?.ops, [{ op: "set", target: "capacity", value: 61 }]);
  assert.deepEqual(out?.refs, [{ sourceId: "minutes", quote: limit }]);
  for (const blocked of [
    request + " Use Travel allowance.",
    "Use the approved enrollment limit from Signed minutes for the poster.",
    "Inspect the approved enrollment limit from Signed minutes.",
    "Use the neighboring workshop's capacity from Signed minutes.",
    "Use the grant application enrollment field from Signed minutes.",
    "Set the capacity for another workshop from Signed minutes.",
    "Use the budget in Signed minutes.",
    "Use the capacity in Signed minutes and Travel allowance.",
    "Signed minutes covers a different activity. Use the enrollment limit from Signed minutes.",
  ])
    assert.equal(read(blocked, docs), undefined, blocked);
  assert.equal(
    read(request, [{ ...docs[0], truncated: true }, docs[1]]),
    undefined,
  );
});
test("unhandled conditions, secondary destinations and incomplete or ambiguous money abstain", () => {
  for (const text of [
    budget + " Pay the supplier immediately.",
    "A mock invoice shows our wording. " + budget,
    "We are discussing a hypothetical workshop. " + limit,
    "This applies only to the night shift. " + fee,
    "The team approved a sample ticket for an exhibition. " + fee,
    "Set the workshop-wide enrollment limit to 61 after the inspector approves it.",
    fee.replace("going forward", "on Tuesdays"),
    fee.replace("34 dollars and 12 cents", "34 or 40 dollars"),
    budget.replace("whole workshop cost", "whole workshop cost for one table"),
    budget.replace("$812.40", "EUR 812.40"),
    "The attendance cap might be 61. " + limit,
    limit + " This is unconfirmed.",
    "Call the workshop itself “Brass Harmonics” for the partner website.",
  ])
    assert.equal(read(text), undefined, text);
});
test("applying a cost to an unspecified other workshop or one person's rate does not change this room", () => {
  for (const scope of [
    "another workshop",
    "the neighboring workshop",
    "the partner's seminar",
    "our host institution workshop",
    "the visiting team workshop",
  ]) {
    assert.equal(
      read("Set the total cost for " + scope + " to $980."),
      undefined,
      scope,
    );
  }
  for (const scope of [
    "this workshop",
    "our whole workshop",
    "the current event",
  ]) {
    assert.deepEqual(
      read("Set the total cost for " + scope + " to $980.")?.ops,
      [{ op: "set", target: "expenseCents", value: 98000 }],
      scope,
    );
  }
  assert.equal(
    read("Use $31 as the rate for one registrant going forward."),
    undefined,
  );
  assert.deepEqual(
    read("Use $31 as the rate for every registrant going forward.")?.ops,
    [{ op: "set", target: "priceCents", value: 3100 }],
  );
});

test("an approved numeric citation cannot establish a still-unconfirmed capacity prerequisite", () => {
  function q(
    request: string,
    docs: Document[] = [],
    id = "request-local",
    quote = "With two operators we could admit 52.",
  ) {
    const all = sources(request, docs);
    return conditionalCapacityQuestion(
      request,
      {
        kind: "proposal",
        interpretation: "Set the capacity.",
        ops: [{ op: "set", target: "capacity", value: 52 }],
        refs: [{ sourceId: id, quote }],
      },
      all,
      new Map(all.map((s) => [s.id, s.title])),
    );
  }
  const held =
    "With two operators we could admit 52. The second is unconfirmed and there is no approved one-operator figure.";
  assert.equal(q(held)?.kind, "clarification");
  assert.equal(
    q(
      "Use the capacity from Seat decision.",
      [{ id: "minutes", title: "Seat decision", text: held }],
      "minutes",
    )?.kind,
    "clarification",
  );
  assert.equal(
    q(
      "Unless the rig arrives, we might seat 52 people. Its shipment is not yet confirmed.",
    )?.kind,
    "clarification",
  );
  assert.equal(
    q(
      held +
        " The second operator has now signed. The final attendance capacity is 52.",
    ),
    undefined,
  );
  assert.equal(q("Set the workshop-wide enrollment limit to 52."), undefined);
  assert.equal(
    q(
      "The rig could require an extra operator. The final attendance capacity is 52.",
    ),
    undefined,
  );
  assert.equal(
    q(
      "Use the capacity from Signed limit.",
      [
        { id: "old", title: "Old estimate", text: held },
        {
          id: "actual",
          title: "Signed limit",
          text: "The final attendance capacity is 52.",
        },
      ],
      "actual",
      "The final attendance capacity is 52.",
    ),
    undefined,
  );
});
test("the optional form control needs the requested field destination and a complete menu in a single source", () => {
  const declaration =
    "Put an optional dropdown Thread color on registration under thread-color. The choices are Red, Blue, Green, from first to last.";
  assert.equal(read(declaration)?.ops[0].op, "addField");
  const docs = [{ id: "field", title: "Form sheet", text: declaration }];
  assert.equal(
    read("Follow the registration field instructions in Form sheet.", docs)
      ?.ops[0].op,
    "addField",
  );
  assert.equal(
    read("Follow the staff survey field instructions in Form sheet.", docs),
    undefined,
  );
  assert.equal(
    read(
      "Follow the neighboring workshop field instructions in Form sheet.",
      docs,
    ),
    undefined,
  );
  assert.equal(
    read("Check the field instructions in Form sheet.", docs),
    undefined,
  );
  assert.equal(
    read(
      "Follow the registration field instructions in Form sheet. Send answers to a mailing list.",
      docs,
    ),
    undefined,
  );
});
