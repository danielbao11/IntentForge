import assert from "node:assert/strict";
import test from "node:test";
import { defaultSpec } from "../packages/semantic-engine/index.ts";
import { explicitDropdownProof } from "../server/explicit-dropdown-proof.ts";

const spec = defaultSpec();
const field = {
  id: "glaze_finish",
  label: "Glaze finish",
  kind: "select",
  required: false,
  options: ["Matte", "Satin", "Gloss"],
};
const statement =
  "Add an optional dropdown called Glaze finish (key: glaze_finish) with choices: Matte, Satin, Gloss.";
const direct = (text: string) =>
  explicitDropdownProof(text, { id: "request-this", text }, undefined, spec);

test("an original field declaration preserves the ordered, exact options and a verbatim citation", () => {
  for (const text of [
    statement,
    "Add one optional dropdown with label Glaze finish and ID glaze_finish. List Matte, Satin, Gloss in exactly that sequence.",
    "Give applicants an optional select field with ID glaze_finish, label Glaze finish, and these ordered options: Matte, Satin, Gloss.",
    "Add an optional dropdown Glaze finish with key glaze_finish. Use the ordered options Matte, Satin, Gloss.",

    "Add one optional single-select field Glaze finish, key glaze_finish, with these choices in order: Matte, Satin, Gloss.",
    "Add optional Glaze finish, key glaze_finish, as a single-choice menu ordered Matte, Satin, Gloss.",
    "Ask Glaze finish in an optional dropdown keyed glaze_finish, with one choice from Matte, Satin, Gloss in the stated order.",
    "Add the optional one-choice dropdown Glaze finish under key glaze_finish and list Matte, Satin, and Gloss in this order.",
    "Add an optional single-choice Glaze finish field with key glaze_finish and choices Matte, Satin, Gloss exactly in that sequence.",
    "Make Glaze finish, key glaze_finish, an optional single-select dropdown; its ordered choices are Matte, Satin, Gloss.",
    "Please add an optional dropdown called “Glaze finish” (key: glaze_finish), offering “Matte”, “Satin”, “Gloss”.",
    "On our workshop form add an optional dropdown named Glaze finish, ID glaze_finish, listing Matte, Satin, Gloss.",
  ]) {
    const result = direct(text);
    assert.deepEqual(result?.ops, [{ op: "addField", field }], text);
    assert.deepEqual(
      result?.refs,
      [{ sourceId: "request-this", quote: text }],
      text,
    );
  }
  const preface = "Our workshop team needs a preference for room setup. ";
  assert.equal(direct(preface + statement)?.refs[0].quote, statement);
  assert.deepEqual(
    direct(statement.replace("Matte, Satin, Gloss", "Gloss, Matte, Satin"))
      ?.ops,
    [
      {
        op: "addField",
        field: { ...field, options: ["Gloss", "Matte", "Satin"] },
      },
    ],
  );
});

test("a contributor can delegate a form definition to the selected active record", () => {
  const doc = { id: "doc-1", text: "Registration card. " + statement };
  for (const q of [
    "Please apply Registration card to the registration form.",
    "Draft the field definition from Registration card.",
  ]) {
    const proposal = explicitDropdownProof(q, doc, "Registration card", spec);
    assert.deepEqual(proposal?.ops, [{ op: "addField", field }]);
    assert.deepEqual(proposal?.refs, [{ sourceId: doc.id, quote: statement }]);
  }
  for (const q of [
    "Summarize Registration card for the registration form.",
    "Apply Registration card to the budget.",
    "Use Registration card for the form if the supervisor agrees.",
    "Read Registration card.",
    "Use Registration card for the form, except use different options.",
    "Use Registration card for the form with choices Red, Black.",
    "Apply Registration card to the registration form and email the attendees.",
    "Use Registration card for the form button.",
    "Apply Registration cardstock to the registration form.",
    "Use Other card for the form.",
  ])
    assert.equal(
      explicitDropdownProof(q, doc, "Registration card", spec),
      undefined,
      q,
    );
  const q = "Apply Registration card to the registration form.";
  assert.equal(
    explicitDropdownProof(
      q,
      { ...doc, truncated: true },
      "Registration card",
      spec,
    ),
    undefined,
  );
  assert.equal(
    explicitDropdownProof(
      q,
      { ...doc, id: "brief" },
      "Registration card",
      spec,
    ),
    undefined,
  );
  assert.equal(
    explicitDropdownProof(
      statement,
      { id: "request-other", text: statement + " Extra." },
      undefined,
      spec,
    ),
    undefined,
  );
  assert.equal(
    explicitDropdownProof(
      "Apply Archived card to the registration form.",
      doc,
      "Archived card",
      spec,
    ),
    undefined,
  );
});

test("a conditional, contested, multi-operation, incomplete or non-form instruction remains unresolved", () => {
  for (const text of [
    "Do not " + statement,
    "If space permits, " + statement,
    statement + " Make it required.",
    statement.replace("optional", "required"),
    statement.replace("optional", ""),
    statement.replace("dropdown", "text input"),
    statement.replace("glaze_finish", "answers"),
    statement.replace("(key: glaze_finish)", ""),
    statement.replace("Matte, Satin, Gloss", "Matte, matte"),
    statement.replace("Matte, Satin, Gloss", "Matte"),
    statement.replace("Matte, Satin, Gloss", "Matte, Satin or Gloss"),
    statement.replace("Matte, Satin, Gloss", "Matte, Satin and Gloss"),
    statement.replace("Matte, Satin, Gloss", "Matte, Satin, Gloss if needed"),
    statement.replace("Glaze finish", "Glaze finish or ask Texture"),
    statement.replace("glaze_finish", "glaze.finish"),
    statement.replace("key: glaze_finish", 'key: "glaze_finish'),
    statement.replace("(key: glaze_finish)", "key: glaze_finish)"),
    statement +
      " " +
      statement
        .replaceAll("Glaze finish", "Brush")
        .replaceAll("glaze_finish", "brush"),
    statement.replace(
      "(key: glaze_finish)",
      "(key: glaze_finish, key: texture)",
    ),
    statement.replace(
      "Matte, Satin, Gloss",
      "1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13",
    ),
    statement.replace(
      "Matte, Satin, Gloss",
      "Matte, Satin, Gloss and then change the price",
    ),
    statement.replace("Matte, Satin, Gloss", "Matte, Satin, <button>"),
    statement.replace("Matte, Satin, Gloss", 'Matte, Satin, "Gloss'),
    "The proposed change is pending. " + statement,
    "Somebody wrote the following example. " + statement,
    "Quote this line: " + statement,
    "Our team needs a conditional field. " + statement,
    "Tell me whether we should " + statement,
    statement.replace("optional", "optional required"),
    statement + " The registration also grants staff permissions.",
    statement.replace("Gloss", "Gloss in the following order"),
    statement.replace("Gloss", "Gloss next season"),
  ])
    assert.equal(direct(text), undefined, text);
});

test("the working schema rejects duplicate field identities and a full form", () => {
  const source = { id: "request-this", text: statement };
  const old = { ...field, kind: "select" as const, required: false as const };
  for (const existing of [
    [{ ...old, id: "other", label: "GLAZE FINISH" }],
    [{ ...old, label: "Different" }],
    Array.from({ length: 12 }, (_, n) => ({
      ...old,
      id: "f" + n,
      label: "Field " + n,
    })),
  ]) {
    assert.equal(
      explicitDropdownProof(statement, source, undefined, {
        ...spec,
        fields: existing,
      }),
      undefined,
    );
  }
});
