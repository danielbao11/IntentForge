import assert from "node:assert/strict";
import test from "node:test";
import {
  passageOutput,
  sourcePassages,
} from "../server/passage-interpretation.ts";
import { confirmedExpense } from "../server/workshop-fields.ts";

test("a provider's field envelope must preserve the complete ordered optional dropdown", () => {
  const request =
    "Registration needs an optional selector called Glaze. List Ash, Salt, and Tin, in that order.";
  const src = [{ id: "request-1", version: 1, text: request }];
  const passages = sourcePassages(src)!;
  const read = (value: unknown) =>
    passageOutput(
      { edits: [["fields", value, ["P1", "P2"]]] },
      passages,
      request,
      src,
      15,
    );
  const shape = {
    type: "dropdown",
    label: "Glaze",
    options: ["Ash", "Salt", "Tin"],
  };
  for (const value of [
    JSON.stringify(shape),
    JSON.stringify([shape]),
    ["Glaze", ...shape.options],
  ]) {
    const out = read(value);
    assert.equal(out.kind, "proposal");
    if (out.kind === "proposal")
      assert.deepEqual(out.ops, [
        {
          op: "addField",
          field: {
            id: "glaze",
            label: "Glaze",
            kind: "select",
            required: false,
            options: shape.options,
          },
        },
      ]);
  }
  for (const invalid of [
    { ...shape, required: true },
    { ...shape, options: ["Ash", "Tin"] },
    { ...shape, options: ["Tin", "Salt", "Ash"] },
    { ...shape, permissions: "admin" },
  ])
    assert.throws(() => read(JSON.stringify(invalid)));
});

test("a receipt binds an approved final expense to one current source and one complete USD amount", () => {
  const request =
    "Update the workshop expense using the approved final figure on the receipt.";
  const receipt = {
    id: "doc-19",
    text: "The original forecast was $112. The approved final expense is $127.09.",
  };
  const src = [receipt, { id: "request-1", text: request }];
  const proposal = {
    kind: "proposal" as const,
    interpretation: "Update the expense.",
    ops: [
      { op: "set" as const, target: "expenseCents" as const, value: 12709 },
    ],
    refs: [
      { sourceId: receipt.id, quote: "The approved final expense is $127.09." },
    ],
  };
  const titles = new Map([[receipt.id, "Receipt"]]);
  assert.ok(confirmedExpense(request, proposal, src, titles));
  for (const text of [
    receipt.text + " Unless sales decline.",
    receipt.text + " The total cost is $133.",
    receipt.text.replace("approved final", "unapproved final"),
  ])
    assert.equal(
      confirmedExpense(
        request,
        proposal,
        [{ ...receipt, text }, src[1]],
        titles,
      ),
      false,
    );
  assert.equal(
    confirmedExpense(
      request,
      {
        ...proposal,
        ops: [{ op: "set", target: "expenseCents", value: 12700 }],
      },
      src,
      titles,
    ),
    false,
  );
  assert.equal(
    confirmedExpense(
      request,
      proposal,
      src,
      new Map([[receipt.id, "Handout"]]),
    ),
    false,
  );
});

test("a document lookup for a title follows the named source and its public title", () => {
  const request =
    "Use the public title printed in the program as the workshop name.";
  const src = [
    {
      id: "doc-2",
      version: 2,
      text: "Public title: Clay Works. Draft title: Test Piece.",
    },
    { id: "request-1", version: 1, text: request },
  ];
  const read = (v: string, id: string) =>
    passageOutput(
      { edits: [["title", v, [id, "P3"]]] },
      sourcePassages(src)!,
      request,
      src,
      15,
      undefined,
      new Map([["doc-2", "Program"]]),
    );
  const result = read("Clay Works", "P1");
  assert.equal(result.kind, "proposal");
  if (result.kind === "proposal")
    assert.deepEqual(result.refs, [
      { sourceId: "doc-2", quote: "Public title: Clay Works." },
    ]);
  assert.equal(read("Test Piece", "P2").kind, "clarification");
});
