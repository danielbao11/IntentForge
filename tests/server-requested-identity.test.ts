import assert from "node:assert/strict";
import test from "node:test";
import {
  approvedFieldIdentity,
  titleBoundary,
} from "../server/requested-identity.ts";
const field = {
  id: "binding-type",
  label: "Binding type",
  kind: "select" as const,
  required: false as const,
  options: ["Wire", "Sewn", "Loose"],
};
const source = (text: string) => ({ id: "request-unique", text });
const ref = (quote: string) => ({ sourceId: "request-unique", quote });
test("stored key, visible label and ordered answers have distinct identities", () => {
  for (const text of [
    "The organizer approved an optional dropdown: field binding, visible label Binding type, ordered answers Wire, Sewn, Loose.",
    "Our form designer authorized a new optional menu, Binding type, saved under binding; choices in order are Wire, Sewn, Loose.",
  ]) {
    assert.deepEqual(
      approvedFieldIdentity(text, field, [ref(text)], [source(text)]),
      { id: "binding" },
    );
    for (const candidate of [
      { ...field, label: "Binding" },
      { ...field, options: [...field.options].reverse() },
    ])
      assert.ok(
        approvedFieldIdentity(text, candidate, [ref(text)], [source(text)])
          ?.question,
      );
    assert.ok(
      approvedFieldIdentity(text, field, [ref("Wire")], [source(text)])
        ?.question,
    );
    const unchanged = text + " Do not add this field.";
    assert.equal(
      approvedFieldIdentity(unchanged, field, [ref(text)], [source(unchanged)]),
      undefined,
    );
  }
});
test("an unmarked venue suffix requires the contributor to settle the title boundary", () => {
  const value = "Cut Paper for Mason Hall";
  const first = "The registrar provided the spelling " + value + ".";
  const request =
    first + " This is the event title. Use it on the registration page.";
  assert.deepEqual(
    titleBoundary(request, value, [ref(first)], [source(request)])?.kind,
    "clarification",
  );
  const answer = titleBoundary(request, value, [ref(first)], [source(request)]);
  assert.ok(
    answer?.kind === "clarification" &&
      answer.choices[0] === "Cut Paper" &&
      answer.choices[1] === value,
  );
  for (const title of [
    "Cut Paper for New Readers",
    "“Cut Paper for Mason Hall”",
  ]) {
    const text = request.replace(value, title);
    assert.equal(
      titleBoundary(text, title, [ref(text)], [source(text)]),
      undefined,
    );
  }
});
