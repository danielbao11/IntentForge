import assert from "node:assert/strict";
import { test } from "node:test";
import type { freezeContext } from "../server/ai.ts";
import { workshopAssignment } from "../server/workshop-assignment.ts";
const spec = {
  schemaVersion: 1,
  title: "Craft workshop",
  capacity: 40,
  freePlaces: 8,
  priceCents: 2500,
  expenseCents: 65000,
  fields: [],
};
function read(
  request: string,
  docs: { id: string; title: string; text: string; truncated?: boolean }[] = [],
) {
  const own = {
    id: "request-abc",
    version: 1,
    title: "Original request",
    text: request,
  };
  const sources = [...docs.map((d) => ({ ...d, version: 3 })), own];
  return workshopAssignment(
    { request, thread: [], sources, spec } as unknown as ReturnType<
      typeof freezeContext
    >,
    new Map(sources.map((s) => [s.id, s.title])),
  );
}
test("supported assignments bind a well-typed literal to a whole room or future public admission", () => {
  for (const [sentence, target, value] of [
    [
      "Please make every new paid stool-weaving registration $48 even.",
      "priceCents",
      4800,
    ],
    ["Use $37.92 per future paid workshop ticket.", "priceCents", 3792],
    [
      "Set the posted workshop registration fee at 66 dollars.",
      "priceCents",
      6600,
    ],
    [
      "The approved total workshop cost now stands at $822.76.",
      "expenseCents",
      82276,
    ],
    [
      "The combined headcount limit for our workshop is now 51 participants.",
      "capacity",
      51,
    ],
    [
      "Our standing workshop registration fee is now $43.71 per paying attendee.",
      "priceCents",
      4371,
    ],
    [
      "Set the total planned expenses for this workshop to USD 881.45.",
      "expenseCents",
      88145,
    ],
    ["Enter $220 as our workshop's complete cost.", "expenseCents", 22000],
    ["Cap the whole workshop at 51 participants.", "capacity", 51],
    ["Set the workshop enrollment limit to 37 total people.", "capacity", 37],
    ["Reserve 11 workshop seats for free attendance.", "freePlaces", 11],
    ["Hold 14 complimentary places for this workshop.", "freePlaces", 14],
  ] as const) {
    const y = read(sentence);
    assert.deepEqual(y?.ops, [{ op: "set", target, value }], sentence);
    assert.deepEqual(y?.refs, [{ sourceId: "request-abc", quote: sentence }]);
  }
});
test("neither the correct $48 nor the word class grants authority for partial, additive, comparative or external edits", () => {
  for (const s of [
    "Charge $48 on Jae's paid wheel-throwing booking only, and keep the posted class price as is.",
    "Charge $48 per future paid workshop ticket for the first four people.",
    "Make every new paid staff-training registration $48 even.",
    "Use $48 per future paid workshop ticket for the choir.",
    "Set the standard ticket at $48 for the regular class.",
    "The total workshop cost now stands at $822.76 for the kitchen alone.",
    "The combined headcount limit for the auditorium is now 51 participants.",
    "Our standing workshop registration fee is now $43.71 per team.",
    "The workshop fee is mentioned as $48 in a draft.",
    "Please make every new paid workshop registration $48 even. Once the owner signs, we'll do this.",
    "Please make every new paid workshop registration $48 even. Leave all fees unchanged.",
    "Set the total expense for another workshop to $881.45.",
    "Set the total expense for our sister workshop to $881.45.",
    "Set aside 12 free seats in our supplier workshop.",
    "Set the workshop enrollment limit to 37 people per day.",
    "Raise the workshop enrollment limit to 35 people.",
    "Set aside 12 extra free seats in addition to our current free allocation.",
    "Cap the whole workshop at 51 people and give 8 free places to the staff.",
    "Make every new paid workshop registration £48.",
    "Make every new paid workshop registration $48.508.",
    "Set the workshop's complete cost to $440, or $415 if the supplier refunds us.",
  ])
    assert.equal(read(s), undefined, s);
});
test("declarations preserve the supplied field key and show the two adjacent source sentences", () => {
  const assigned =
    "Add the optional dropdown “Press type” (press-type) to registrations. Offer Table press before Floor press.";
  const notes = [
    {
      id: "room-doc",
      title: "Equipment policy",
      text: "Equipment policy. " + assigned,
    },
    {
      id: "store",
      title: "Stock slips",
      text: "Stock slips. The press in the back has been borrowed.",
    },
  ];
  const actual = read(
    "Update the booking question in Equipment policy. Stock slips is an inventory of what we can lend.",
    notes,
  );
  assert.deepEqual(actual?.ops, [
    {
      op: "addField",
      field: {
        id: "press-type",
        label: "Press type",
        kind: "select",
        required: false,
        options: ["Table press", "Floor press"],
      },
    },
  ]);
  assert.deepEqual(actual?.refs, [{ sourceId: "room-doc", quote: assigned }]);
  for (const request of [
    "Update the booking question in Equipment policy for the manufacturer's survey.",
    "Tell me which booking question is in Equipment policy.",
    "Use the workshop budget from Equipment policy.",
    "Update the booking question in Equipment policy. Also use Stock slips.",
  ])
    assert.equal(read(request, notes), undefined, request);
  assert.equal(
    read("Update the booking question in Equipment policy.", [
      { ...notes[0], truncated: true },
    ]),
    undefined,
  );
  assert.equal(
    read(assigned + " Require the field for late bookings."),
    undefined,
  );
  assert.equal(read(assigned.replace("(press-type)", "")), undefined);
  assert.equal(read(assigned.replace("optional", "required")), undefined);
  assert.equal(
    read(
      assigned.replace("Floor press.", "Floor press for the volunteer cohort."),
    ),
    undefined,
  );
  assert.equal(
    read(
      assigned.replace("Floor press.", "Floor press and delete the old field."),
    ),
    undefined,
  );
});
test("named sources cannot promote a condition, subordinate price or later withdrawal", () => {
  const r = "Use Fee motion to price all future bookings.";
  const positive = "Charge USD 39.71 per new paid workshop ticket.";
  function src(line: string) {
    return [{ id: "motion", title: "Fee motion", text: "Fee motion. " + line }];
  }
  assert.deepEqual(read(r, src(positive))?.ops, [
    { op: "set", target: "priceCents", value: 3971 },
  ]);
  for (const constraint of [
    "The budget has not been approved. ",
    "The workshop has a trial fee for members only. ",
    "For the evening session. ",
  ])
    assert.equal(read(r, src(constraint + positive)), undefined, constraint);
  assert.equal(
    read(r, src(positive + " Wait for the organizer before drafting.")),
    undefined,
  );
  assert.equal(
    read(
      r,
      src(positive.replace("new paid workshop ticket", "family booking")),
    ),
    undefined,
  );
});
