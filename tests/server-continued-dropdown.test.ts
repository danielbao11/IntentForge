import { test } from "node:test";
import assert from "node:assert/strict";
import type { Spec } from "../packages/semantic-engine/types.ts";
import { continuedDropdown } from "../server/continued-dropdown.ts";
const spec: Spec = {
  schemaVersion: 1,
  title: "Drawing",
  capacity: 40,
  freePlaces: 8,
  priceCents: 2500,
  expenseCents: 65000,
  fields: [],
};
const first = "Each student receives a drawing kit.";
const head =
  "Create one optional dropdown labeled Pencil finish, key pencil-finish.";
const options = "Its menu should read Hard, Soft, Mixed, in that sequence.";
function read(parts: string[], text = parts.join(" ")) {
  return continuedDropdown({ id: "drawing-decision", text }, parts, spec);
}
test("a separately stated menu preserves the actual key, option order, and contiguous quote", () => {
  const result = read(
    [first, head, options],
    [first, head, options].join("\n"),
  );
  assert.deepEqual(result?.ops, [
    {
      op: "addField",
      field: {
        id: "pencil-finish",
        label: "Pencil finish",
        kind: "select",
        required: false,
        options: ["Hard", "Soft", "Mixed"],
      },
    },
  ]);
  assert.deepEqual(result?.refs, [
    { sourceId: "drawing-decision", quote: head + "\n" + options },
  ]);
  assert.ok(
    read([
      "Put an optional dropdown Pencil finish on registration under pencil-finish.",
      "The choices are Hard, Soft, Mixed, from first to last.",
    ]),
  );
  assert.ok(
    read([
      "Introduce Pencil finish on the booking form, keyed pencil-finish.",
      "Let attendees leave it blank or choose one of Hard, Soft, Mixed in this order.",
    ]),
  );
});
test("separate text cannot smuggle a condition, a second task or an invented optional setting", () => {
  for (const parts of [
    ["The staff proposed an example.", head, options],
    [head, "Its menu should read Hard, Soft, Mixed, unless full."],
    [head, options, "Delete old answers."],
    [head, "The choices are Hard, Soft, Mixed, or ask later."],
    [head.replace("optional ", ""), options],
    [head, options.replace("Soft", "Hard")],
    [head, options.replace(", in that sequence", "")],
    [head.replace("pencil-finish", "pencil-finish for the survey"), options],
    ["The staff need to change the price.", head, options],
  ])
    assert.equal(read(parts), undefined, parts.join(" "));
  assert.equal(
    read([head, options], head + " Only if a visitor needs this. " + options),
    undefined,
  );
});
