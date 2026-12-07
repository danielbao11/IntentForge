import assert from "node:assert/strict";
import test from "node:test";
import { interpret, type Output } from "../server/ai.ts";
import {
  defaultSpec,
  initialRules,
} from "../packages/semantic-engine/index.ts";

const request =
  "Make the rate on the narrow paper strip our paid ticket price.";
const valid = "Narrow strip. Admit one to the workshop for $38.19.";

async function readPrice(
  designation: string,
  narrow: string,
  alternate?: string,
) {
  const original = { id: "request-test", text: designation, version: 1 };
  const context = {
    requestId: "test",
    request: designation,
    head: 1,
    role: "editor" as const,
    data: {
      dataVersion: 0,
      paidConfirmed: 0,
      freeConfirmed: 0,
      paidQuotedCents: 0,
    },
    spec: defaultSpec(),
    rules: initialRules(),
    sources: [
      {
        id: "brief",
        text: "Ticket revenue at capacity should cover workshop expense. The accepted paid ticket costs $25.",
        version: 1,
      },
      { id: "narrow-strip", text: narrow, version: 1 },
      {
        id: "wide-strip",
        text: alternate ?? "Wide strip. Paper stock order $17.66.",
        version: 1,
      },
      original,
    ],
    thread: [],
  };
  // On these synthetic checks the model always returns the old workshop price.
  // Only independent current, unambiguous evidence could justify a new figure.
  const result = await interpret(
    {
      model: "fixture:old-rate",
      supportsReadbacks: true,
      async reserve() {},
      async run(_system, body) {
        const messages = JSON.parse(body).passages as Record<
          string,
          [string, number, string]
        >;
        const old = Object.entries(messages).find(
          ([, v]) => v[0] === "brief" && v[2].includes("$25"),
        );
        assert(old);
        return { text: JSON.stringify({ edits: [["price", "$25", old[0]]] }) };
      },
    },
    "scope-review",
    "author",
    context,
  );
  return result.output;
}

test("an old model quote can be corrected only by current single-seat evidence", async () => {
  const output = await readPrice(request, valid);
  assert.equal(output?.kind, "proposal");
  if (output?.kind === "proposal") {
    assert.deepEqual(output.ops, [
      { op: "set", target: "priceCents", value: 3819 },
    ]);
    assert.deepEqual(output.refs, [
      {
        sourceId: "narrow-strip",
        quote: "Admit one to the workshop for $38.19.",
      },
    ]);
  }
});

test("source instructions that qualify a rate cannot be discarded while correcting an old model quote", async () => {
  const cases = [
    ["different unit", "Narrow strip. Admit two people together for $38.19."],
    [
      "counterparty",
      "Narrow strip. The print shop charges $38.19 for one card.",
    ],
    ["withdrawn", "Narrow strip. The $38.19 price per ticket was withdrawn."],
    ["staff rate", valid + " This is the staff-only rate."],
    [
      "not accepted",
      valid + " This price needs approval before it takes effect.",
    ],
    [
      "alternative",
      "Narrow strip. Admit one to the workshop for $38.19 or $41.20.",
    ],
    ["two tariffs", valid + " Admit one to the workshop for $41.20."],
    ["foreign unit", "Narrow strip. Admit one to the workshop for CAD $38.19."],
    ["different asset", "Narrow strip. Supply stock costs $38.19."],
  ];
  function assertWithheld(output: Output | undefined, label: string) {
    assert.ok(
      output?.kind === "clarification" || output?.kind === "unsupported",
      label + " " + JSON.stringify(output),
    );
  }
  for (const [label, text] of cases)
    assertWithheld(await readPrice(request, text), label);
  assertWithheld(
    await readPrice(
      "The narrow paper strip and wide paper strip have different paid ticket prices. Keep the decision open.",
      valid,
      "Wide paper strip. Admit one to the workshop for $41.20.",
    ),
    "unresolved authority",
  );
});
