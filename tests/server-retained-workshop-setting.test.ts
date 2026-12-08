import assert from "node:assert/strict";
import test from "node:test";
import type { Output } from "../server/ai.ts";
import { retainedWorkshopSetting } from "../server/retained-workshop-setting.ts";

type Draft = Extract<Output, { kind: "proposal" }>;
interface Example {
  op: Draft["ops"][number];
  anchor: string;
  outside: string;
  inside: string;
  expected: "clarification" | "unsupported";
}
const examples: Example[] = [
  {
    op: { op: "set", target: "title", value: "Beneath the Quarry" },
    anchor: "The proof reads “Beneath the Quarry”.",
    outside:
      "That wording is for a museum map. Our workshop already has its own registration title.",
    inside:
      "Adopt that wording as the public title of the workshop. The map has its own name.",
    expected: "unsupported",
  },
  {
    op: { op: "set", target: "title", value: "Across the Water" },
    anchor: "The proposed name is “Across the Water”.",
    outside:
      "She wants to use that name for her private collection only. The workshop hasn't been renamed.",
    inside:
      "She wants to use that name for her collection too. We approved the same title for our workshop.",
    expected: "unsupported",
  },
  {
    op: { op: "set", target: "title", value: "Across the Water" },
    anchor: "The proposal says “Across the Water”.",
    outside:
      "The coordinator rejected that proof. Please check before changing the class name.",
    inside:
      "The coordinator rejected the original proof. Adopt Across the Water as the new public workshop title.",
    expected: "clarification",
  },
  {
    op: { op: "set", target: "capacity", value: 62 },
    anchor: "The count is 62.",
    outside:
      "That counts racks on the shelves. We don't have a new attendance limit for the workshop.",
    inside:
      "That counts people. Use it as the workshop attendance limit effective immediately.",
    expected: "clarification",
  },
  {
    op: { op: "set", target: "capacity", value: 62 },
    anchor: "The count is 62.",
    outside:
      "The manager struck out that count. Can we get a replacement before changing the class limit?",
    inside:
      "We struck out the first count. The class limit is now confirmed as 62.",
    expected: "clarification",
  },
  {
    op: { op: "set", target: "expenseCents", value: 72816 },
    anchor: "The complete amount is $728.16.",
    outside:
      "Can we reimburse the supplier? Our workshop budget remains unchanged.",
    inside:
      "We'll repay the supplier. Adopt that amount as the complete workshop budget.",
    expected: "unsupported",
  },
  {
    op: {
      op: "addField",
      field: {
        id: "needle",
        label: "Needle type",
        required: false,
        kind: "select",
        options: ["Fine", "Bold"],
      },
    },
    anchor: "Question: Needle type, options Fine or Bold.",
    outside:
      "Would you put that question onto the shop's order form? Our workshop form is fine.",
    inside:
      "The shop has a different order form. Add this question to our workshop registration form.",
    expected: "unsupported",
  },
];

test("the same nomination follows the local decision and the receiving object", () => {
  for (const { op, anchor, inside, outside, expected } of examples) {
    const proposal: Draft = {
      kind: "proposal",
      interpretation: "Change the nominated setting",
      ops: [op],
      refs: [{ sourceId: "request-unit", quote: anchor }],
    };
    assert.equal(
      retainedWorkshopSetting(anchor + " " + outside, proposal)?.kind,
      expected,
      outside,
    );
    assert.equal(
      retainedWorkshopSetting(anchor + " " + inside, proposal),
      undefined,
      inside,
    );
  }
});

test("a cited record can support an amount without authorizing a local expense edit", () => {
  const op = { op: "set", target: "expenseCents", value: 52000 } as const;
  const draft: Draft = {
    kind: "proposal",
    interpretation: "Update planned expense",
    ops: [op],
    refs: [{ sourceId: "bill", quote: "Total $520." }],
  };
  const records = [
    { id: "bill", text: "Invoice\nTotal $520." },
    {
      id: "background",
      text: "Our workshop budget is unchanged. Pay the supplier.",
    },
  ];
  assert.equal(
    retainedWorkshopSetting(
      "Pay for the repair. The workshop budget is unchanged.",
      draft,
      records,
    )?.kind,
    "unsupported",
  );
  assert.equal(
    retainedWorkshopSetting(
      "Use the invoice total as our workshop budget.",
      draft,
      records,
    ),
    undefined,
  );
  assert.equal(
    retainedWorkshopSetting(
      "Pay the vendor; the other workshop budget is unchanged. Set our workshop budget from the invoice.",
      draft,
      records,
    ),
    undefined,
  );
});

test("quoted and superseded scope restrictions are not new edit instructions", () => {
  const old = "Rejected Before Changing the Workshop Name";
  const p: Draft = {
    kind: "proposal",
    interpretation: "Rename the workshop",
    ops: [{ op: "set", target: "title", value: old }],
    refs: [{ sourceId: "request", quote: old }],
  };
  assert.equal(
    retainedWorkshopSetting("Call our workshop “" + old + "”.", p),
    undefined,
  );
  const anchor = "We counted 32.";
  const c: Draft = {
    kind: "proposal",
    interpretation: "Change class size",
    ops: [{ op: "set", target: "capacity", value: 32 }],
    refs: [{ sourceId: "request", quote: anchor }],
  };
  assert.equal(
    retainedWorkshopSetting(
      anchor +
        " Last month we didn't have a new participant limit for the workshop. Today the class limit is confirmed at 32.",
      c,
    ),
    undefined,
  );
});
