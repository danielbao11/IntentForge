import test from "node:test";
import assert from "node:assert/strict";
import { buildGroundedChoices } from "../server/grounded-choices.ts";

const memo = (text: string, id = "organizer-note") => ({ id, text });

test("single-setting readbacks copy the exact supporting sentence and normalized value for each workshop target", () => {
  for (const [request, text, target, value] of [
    [
      "Set the workshop to 17 free places.",
      "Why improve access? Reserve 17 free places for this workshop.",
      "freePlaces",
      17,
    ],
    [
      "Set the total capacity to 83 seats.",
      "The total capacity is 83 seats.",
      "capacity",
      83,
    ],
    [
      "Please charge $43.07 per paid ticket.",
      "The paid ticket quote is $43.07 each.",
      "priceCents",
      4307,
    ],
    [
      "Update the planned expense to $1,283.49.",
      "The updated workshop expense is $1,283.49. Please revise the plan.",
      "expenseCents",
      128349,
    ],
  ] as const) {
    const options = buildGroundedChoices(request, [memo(text)]);
    assert.equal(options.length, 1);
    const [option] = options;
    assert.deepEqual(option.op, { op: "set", target, value });
    assert.ok(option.text.trim().length);
    assert.equal(option.ref.sourceId, "organizer-note");
    assert.ok(text.includes(option.ref.quote));
    assert.ok(!option.ref.quote.includes("Why improve"));
    assert.ok(!option.ref.quote.includes("Please revise"));
  }
});

test("named citation sources constrain selection and generated request copies never establish support", () => {
  const request =
    "Set the workshop to 19 free places. Cite the supporting sentence from the ballot-2 source.";
  const sourceText = "Reserve 19 free places.";
  const absent = [memo(request, "request-e893"), memo(sourceText, "other")];
  assert.deepEqual(buildGroundedChoices(request, absent), []);
  assert.equal(
    buildGroundedChoices(request, [...absent, memo(sourceText, "ballot-2")])[0]
      .ref.sourceId,
    "ballot-2",
  );
  assert.deepEqual(
    buildGroundedChoices("Reserve 19 free places.", [
      memo("Reserve 19 free places.", "request-233"),
    ]),
    [],
  );
});

test("several explicit values stay in requested order and unsupported alternatives cannot silently disappear", () => {
  const req = "Set the planned cost to $245.04 or $263.";
  const facts = [
    memo(
      "The estimated attendance is 245. The planned cost is $263. The planned cost is $245.04.",
    ),
  ];
  assert.deepEqual(
    buildGroundedChoices(req, facts).map((c) => c.op.value),
    [24504, 26300],
  );
  assert.deepEqual(
    buildGroundedChoices(req, [memo("The planned cost is $263.")]),
    [],
  );
  assert.deepEqual(
    buildGroundedChoices("Reserve 4 or 7 free seats.", [
      memo("Reserve 7 or 4 free seats."),
    ]).map((c) => c.op.value),
    [4, 7],
  );
});

test("unclear scope, negation, conditional, relative, composite and unsupported requests use ordinary interpretation", () => {
  for (const request of [
    "Do not reserve 17 free seats.",
    "Reserve 17 more free seats.",
    "Increase free places by 17.",
    "Reserve 17 free seats if the sponsor pays.",
    "Can we make access better?",
    "Reserve 17 free seats and lower the price.",
    "Reserve 17 free seats. Also change the expense.",
    "Reserve around 17 free seats.",
    "Set total capacity to 17%.",
    "Set the expense to -$17.",
    "Set the planned expense to $17.000.",
    "Set the planned expense to $17k.",
    "The free allocation is 17.",
    "Reserve 17 free seats. Cite the supporting sentence and approve the revision.",
  ])
    assert.deepEqual(
      buildGroundedChoices(request, [
        memo(
          "Reserve 17 free seats. The planned expense is $17. The total capacity is 17.",
        ),
      ]),
      [],
      request,
    );
});

test("numbers from unrelated, qualified, mismatched or oversized evidence never become an offered choice", () => {
  const req = "Set the planned expense to $48.30.";
  for (const text of [
    "The paid ticket price is $48.30. The expense is $83.",
    "The old numbers are obsolete. The expense is $48.30.",
    "The expense is not $48.30.",
    "The expense might be $48.30.",
    "The expense is $48.30 per attendee.",
    "The expense is $48.301.",
    "The expense is $48.3 million.",
    "Book 48 seats; 30 people joined.",
    "x".repeat(1700) + " The expense is $48.30.",
  ])
    assert.deepEqual(
      buildGroundedChoices(req, [memo(text)]),
      [],
      text.slice(0, 50),
    );
  assert.deepEqual(
    buildGroundedChoices(req, [
      memo("The cost is $48.30."),
      memo("The expense is $48.30."),
    ]),
    [],
  );
  assert.deepEqual(
    buildGroundedChoices("Set the capacity to 0.", [
      memo("The capacity is 0."),
    ]),
    [],
  );
  assert.deepEqual(
    buildGroundedChoices("Set the capacity to 10001.", [
      memo("The capacity is 10001."),
    ]),
    [],
  );
  const choice = buildGroundedChoices(req, [
    memo("The paid ticket price is $48.30. The planned cost is $48.30."),
  ])[0];
  assert.equal(choice.ref.quote, "The planned cost is $48.30.");
  assert.deepEqual(Object.keys(choice).sort(), ["op", "ref", "text"]);
});
