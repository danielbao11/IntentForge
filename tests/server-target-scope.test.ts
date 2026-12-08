import assert from "node:assert/strict";
import test from "node:test";
import {
  nominatedFieldKey,
  scopeOfProposal,
  targetScope,
} from "../server/target-scope.ts";
import type { Field } from "../packages/semantic-engine/types.ts";

test("a proposed scalar is constrained by the authorized destination of the requested action", () => {
  const pairs = [
    [
      "capacity",
      "The seating plan shows 58 places. We cannot authorize a headcount change until the doors reopen.",
      "The doors have reopened. Set the final capacity at 58.",
    ],
    [
      "title",
      "The chosen heading is Stoneware. Only edit the outside city calendar. Leave the workshop name untouched.",
      "The chosen heading is Stoneware. Rename the workshop in the registration app. I'll edit the city calendar later.",
    ],
    [
      "title",
      "The editor approved the title River Maps. Send this wording to the printer and order new copies.",
      "The editor approved the title River Maps. Please update the workshop name. No print order is needed.",
    ],
    [
      "field",
      "This change is about past submissions only. Replace their old answers. Do not change the current form.",
      "Add the field for future registrations. Keep existing answers unchanged.",
    ],
  ] as const;
  for (const [target, blocked, allowed] of pairs) {
    assert.equal(
      targetScope(blocked, target)?.kind,
      target === "capacity" ? "clarification" : "unsupported",
    );
    assert.equal(targetScope(allowed, target), undefined);
  }
  assert.equal(
    targetScope(
      "The example said “Send the title to the printer.” Rename our workshop to River Maps.",
      "title",
    ),
    undefined,
  );
});

test("a withdrawal in a named decision is bound by exact citation to the selected source", () => {
  const request = "Follow the Room memo for the new maximum.";
  const memo =
    "The first diagram showed 58. We cannot authorize a seating change until the inspection is complete.";
  const sources = [
    { id: "old", text: memo },
    { id: "final", text: "The permitted capacity is 58." },
    { id: "request-1", text: request },
  ];
  const titles = new Map([
    ["old", "Room memo"],
    ["final", "Final memo"],
  ]);
  const op = { op: "set" as const, target: "capacity" as const, value: 58 };
  assert.equal(
    scopeOfProposal(request, [op], [{ sourceId: "old" }], sources, titles)
      ?.kind,
    "clarification",
  );
  assert.equal(
    scopeOfProposal(
      "Follow the Final memo.",
      [op],
      [{ sourceId: "final" }],
      sources,
      titles,
    ),
    undefined,
  );
  assert.equal(
    scopeOfProposal(
      request,
      [{ op: "set", target: "expenseCents", value: 5800 }],
      [{ sourceId: "old" }],
      sources,
      titles,
    ),
    undefined,
  );
});

test("the compact menu can recover its literal storage key only from a witnessed matching field and unqualified prospective instruction", () => {
  const declaration =
    "Use the registration field Glaze color, stored under glaze_id, with choices Blue, Green, Clear in that order.";
  const request =
    declaration +
    " Add the dropdown for future registrants and make it optional.";
  const field: Field = {
    id: "glaze-color",
    label: "Glaze color",
    options: ["Blue", "Green", "Clear"],
    kind: "select",
    required: false,
  };
  const read = (text: string, f: Field = field, quote = declaration) =>
    nominatedFieldKey(
      text,
      f,
      [{ sourceId: "request-original", quote }],
      [{ id: "request-original", text }],
    );
  assert.equal(read(request), "glaze_id");
  assert.equal(read(request, field, "Glaze color"), undefined);
  assert.equal(
    read(request, { ...field, options: ["Green", "Blue", "Clear"] }),
    undefined,
  );
  assert.equal(
    read(request.replace("make it optional", "make it mandatory")),
    undefined,
  );
  assert.equal(
    read(request + " Only apply that change on weekends."),
    undefined,
  );
  assert.equal(
    read(request.replace("future registrants", "future staff registrants")),
    undefined,
  );
  assert.equal(read(request + " Store a second field as place_id."), undefined);
  assert.equal(read(request + " If the director approves later."), undefined);
  assert.equal(
    nominatedFieldKey(
      request,
      field,
      [{ sourceId: "request-original", quote: declaration }],
      [
        { id: "notes", text: "A different key was proposed." },
        { id: "request-original", text: request },
      ],
    ),
    undefined,
  );
});
