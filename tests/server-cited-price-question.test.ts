import assert from "node:assert/strict";
import test from "node:test";
import { citedPriceQuestion } from "../server/cited-price-question.ts";

const source = {
  id: "print",
  text: "The example on the handout shows USD 22.66.",
};
const titles = new Map([["print", "Print handout"]]);
const passages = { P3: { sourceId: source.id, quote: source.text } };
const raw = { edits: [["priceCents", 2266, "P3"]] };

test("a verified price nomination can ask about the unresolved standing rate without suggesting an edit", () => {
  const result = citedPriceQuestion(raw, passages, [source], titles);
  assert.equal(result?.kind, "clarification");
  assert.match(result.question, /Print handout.*USD 22\.66.*standing price/);
  assert.deepEqual(result.choices, []);
  assert.equal("ops" in result, false);
});

test("a price question requires one complete USD literal, its source and the exact cents", () => {
  for (const invalid of [
    { edits: [["priceCents", 2266]] },
    { edits: [["priceCents", 2266, "P4"]] },
    { edits: [["priceCents", 2200, "P3"]] },
    {
      edits: [
        ["priceCents", 2266, "P3"],
        ["capacity", 54, "P3"],
      ],
    },
    { edits: raw.edits, ask: "Which?" },
  ])
    assert.equal(
      citedPriceQuestion(invalid, passages, [source], titles),
      undefined,
    );
  for (const text of [
    "CAD 22.66.",
    "USD 22.66 or USD 26.22.",
    "The ticket is -USD 22.66.",
  ]) {
    assert.equal(
      citedPriceQuestion(
        raw,
        { P3: { sourceId: source.id, quote: text } },
        [{ ...source, text }],
        titles,
      ),
      undefined,
    );
  }
  assert.equal(
    citedPriceQuestion(raw, passages, [{ ...source, truncated: true }], titles),
    undefined,
  );
  assert.equal(
    citedPriceQuestion(
      raw,
      passages,
      [{ ...source, text: "A different note." }],
      titles,
    ),
    undefined,
  );
});
