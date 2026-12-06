import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  interpret,
  PREVIOUS_PROMPT_REVISION,
  PROMPT_REVISION,
  type Provider,
} from "../server/ai.ts";
import {
  defaultSpec,
  initialRules,
} from "../packages/semantic-engine/index.ts";
import { checkBindingInput } from "../worker/model-input.ts";

type Source = { id: string; version: number; text: string };
function context(request: string, sources: Source[] = []) {
  return {
    requestId: "check",
    request,
    role: "editor" as const,
    head: 1,
    data: {
      dataVersion: 0,
      paidConfirmed: 0,
      freeConfirmed: 0,
      paidQuotedCents: 0,
    },
    spec: defaultSpec(),
    rules: initialRules(),
    sources: [...sources, { id: "request-check", version: 1, text: request }],
    thread: [],
  };
}
async function probe(
  request: string,
  reply: unknown,
  sources: Source[] = [],
  revision:
    | typeof PREVIOUS_PROMPT_REVISION
    | typeof PROMPT_REVISION = PROMPT_REVISION,
) {
  let reserved = 0,
    calls = 0;
  let payload: string[] = [];
  const client: Provider = {
    model: "fixture",
    supportsReadbacks: true,
    checkInput: checkBindingInput,
    reserve: async () => {
      reserved++;
    },
    run: async (system, body) => {
      calls++;
      payload = [system, body];
      return { text: JSON.stringify(reply) };
    },
  };
  const result = await interpret(
    client,
    "r",
    "a",
    context(request, sources),
    revision,
  );
  assert.equal(reserved, 1);
  assert.equal(calls, 1);
  return { result, payload };
}
test("v8 captures retain their original wire messages and validated behavior", async () => {
  const examples = [
    [
      "Reserve 14 free seats.",
      { choice: "R1" },
      "689615e9efc356a2c18ac2df22a968281c2dc8f80903f8bdf08b4d1fb2f5cec5",
    ],
    [
      "Rename the event to River Study.",
      {
        kind: "proposal",
        interpretation: "Rename the event.",
        ops: [{ op: "set", target: "title", value: "River Study" }],
        refs: [{ sourceId: "request-check", quote: "River Study" }],
      },
      "c713d4dbffc4c5bb6071db583d13315ff70d38664f2127e00a777314f1b282d7",
    ],
    [
      "Change the planned workshop expense to $736.",
      { choice: "other" },
      "57728c6e07c8cc3afe2025760182e7ee3371cfc74de29293a244cc2022669c8c",
    ],
  ] as const;
  for (const [request, reply, digest] of examples) {
    const { payload, result } = await probe(
      request,
      reply,
      [],
      PREVIOUS_PROMPT_REVISION,
    );
    assert.equal(
      createHash("sha256")
        .update(JSON.stringify([payload, result.output, result.code ?? null]))
        .digest("hex"),
      digest,
    );
  }
});

test("new requests resolve readbacks to the immutable source text with bounded typed values", async () => {
  const cases = [
    [
      "We need room for thirty-nine people.",
      ["capacity", "thirty-nine", "P1"],
      { op: "set", target: "capacity", value: 39 },
    ],
    [
      "Rename the workshop River Study.",
      ["title", "River Study", "P1"],
      { op: "set", target: "title", value: "River Study" },
    ],
    [
      "Quote $13.48 for future paid registrations.",
      ["price", "$13.48", "P1"],
      { op: "set", target: "priceCents", value: 1348 },
    ],
    [
      "Our supplies cost $84.39. Use that expense.",
      ["expense", "$84.39", "P1"],
      { op: "set", target: "expenseCents", value: 8439 },
    ],
  ] as const;
  for (const [request, edit, op] of cases) {
    const { result, payload } = await probe(request, { edits: [edit] });
    assert.ok(JSON.parse(payload[1]).passages);
    assert.equal(
      result.output?.kind,
      "proposal",
      request + JSON.stringify(result),
    );
    if (result.output?.kind === "proposal") {
      assert.deepEqual(result.output.ops, [op]);
      assert.deepEqual(result.output.refs, [
        { sourceId: "request-check", quote: request.split(/(?<=[.!?])\s/)[0] },
      ]);
    }
  }
});

test("follow a declared outside action or ask a focused question without inventing an edit", async () => {
  for (const [reply, kind] of [
    [{ ask: "Which total capacity should we use?" }, "clarification"],
    [{ outside: "The planner cannot issue refunds." }, "unsupported"],
  ] as const) {
    assert.equal(
      (await probe("Revisit the registration policy.", reply)).result.output
        ?.kind,
      kind,
    );
  }
});

test("multiple edits and a dropdown preserve order, citations and an exact human-facing label", async () => {
  const request =
    "Use the studio memo to rename the event and add its optional dropdown.";
  const memo = {
    id: "studio-memo",
    version: 3,
    text: "New name: Book Arts. The dropdown is Studio track. Select Relief or Etching.",
  };
  const edits = [
    ["title", "Book Arts", "P1"],
    ["dropdown", ["Studio track", "Relief", "Etching"], ["P2", "P3"]],
  ];
  const out = (await probe(request, { edits }, [memo])).result.output;
  assert.equal(out?.kind, "proposal");
  if (out?.kind === "proposal") {
    assert.equal(out.refs.length, 3);
    assert.ok(out.refs.every((ref) => ref.sourceId === "studio-memo"));
    assert.deepEqual(out.ops, [
      { op: "set", target: "title", value: "Book Arts" },
      {
        op: "addField",
        field: {
          id: "studio-track",
          label: "Studio track",
          kind: "select",
          required: false,
          options: ["Relief", "Etching"],
        },
      },
    ]);
  }
});

test("malformed selections cannot invent references, manufacture counts from fragments, or mix passages", async () => {
  const rejected = [
    ["Please plan for 1,007 participants.", ["capacity", "7", "P1"]],
    ["Plan for thirty-seven participants.", ["capacity", "thirty", "P1"]],
    ["Book twenty five places.", ["capacity", "five", "P1"]],
    ["Plan a 3.7 average.", ["capacity", "7", "P1"]],
    ["The venue quotes $914.50.", ["expense", "$914", "P1"]],
    ["Rename this session Ash.", ["title", "Ash", "P9"]],
    ["Title: Ash. Alias: Pine.", ["title", "Ash", ["P2", "P1"]]],
  ] as const;
  for (const [request, edit] of rejected) {
    const { result } = await probe(request, { edits: [edit] });
    assert.notEqual(result.output?.kind, "proposal", request);
  }
  const request = "Use the north note to set our capacity.";
  const sources = [
    { id: "north-note", version: 1, text: "Capacity 64." },
    { id: "south-note", version: 1, text: "Capacity 91." },
  ];
  const wrong = await probe(
    request,
    { edits: [["capacity", "91", "P2"]] },
    sources,
  );
  assert.equal(wrong.result.output?.kind, "clarification");
});

test("a task-irrelevant source cannot turn a vague or single-target request into extra edits", async () => {
  const sources = [{ id: "guide", version: 1, text: "Set 28 free places." }];
  const vague = await probe(
    "Give more people a place in the studio.",
    { edits: [["freePlaces", "28", "P1"]] },
    sources,
  );
  assert.equal(vague.result.output?.kind, "clarification");
  const extra = await probe(
    "Rename the workshop from the guide.",
    {
      edits: [
        ["title", "Book Arts", "P2"],
        ["freePlaces", "28", "P1"],
      ],
    },
    [{ ...sources[0], text: "Set 28 free places. Title: Book Arts." }],
  );
  assert.equal(extra.result.output?.kind, "clarification");
});

test("long source passages keep the full wire protocol without exceeding the provider budget", async () => {
  const request = "Discuss changes to the signup form.";
  const source = {
    id: "long",
    version: 1,
    text: "Long ".repeat(70) + "finish.",
  };
  const { payload, result } = await probe(
    request,
    { kind: "clarification", question: "Which form field?", choices: [] },
    [source],
  );
  assert.ok(
    JSON.parse(payload[1]).sources.some((s: Source) => s.text === source.text),
  );
  assert.equal(result.output?.kind, "clarification");
});

test("word-valued currency and explicit unsupported actions retain their distinct meanings", async () => {
  const zero = await probe("Price the paid admission at zero dollars.", {
    edits: [["price", "zero dollars", "P1"]],
  });
  assert.deepEqual(
    zero.result.output?.kind === "proposal" && zero.result.output.ops,
    [{ op: "set", target: "priceCents", value: 0 }],
  );
  const outside = await probe(
    "Reprice all confirmed registration quotes at zero dollars.",
    { edits: [["price", "zero dollars", "P1"]] },
  );
  assert.equal(outside.result.output?.kind, "unsupported");
  const reverse = await probe(
    "Add the optional Cut dropdown: Plain, Cross, or Grain.",
    { edits: [["dropdown", ["Cut", "Grain", "Plain", "Cross"], "P1"]] },
  );
  assert.equal(reverse.result.output, null);
});

test("normalized counts must refer to a complete, numerically equivalent phrase", async () => {
  for (const requested of ["sixty-three", "Sixty three"]) {
    const request = "Book " + requested + " places for the workshop.";
    const accepted = await probe(request, { edits: [["capacity", 63, "P1"]] });
    assert.deepEqual(
      accepted.result.output?.kind === "proposal" && accepted.result.output.ops,
      [{ op: "set", target: "capacity", value: 63 }],
    );
    const partial = await probe(request, { edits: [["capacity", 60, "P1"]] });
    assert.notEqual(partial.result.output?.kind, "proposal");
  }
});

test("a redundant lookup instruction can be removed only when one named source supports the full value", async () => {
  const request = "Use the maker memo as the source for our workshop expense.";
  const memo = {
    id: "maker-memo",
    version: 2,
    text: "Final studio cost is $207.62.",
  };
  const { result } = await probe(
    request,
    { edits: [["expense", "$207.62", ["P1", "P2"]]] },
    [memo],
  );
  assert.equal(result.output?.kind, "proposal");
  if (result.output?.kind === "proposal") {
    assert.deepEqual(result.output.ops, [
      { op: "set", target: "expenseCents", value: 20762 },
    ]);
    assert.deepEqual(result.output.refs, [
      { sourceId: "maker-memo", quote: memo.text },
    ]);
  }
  for (const ids of [
    ["P1", "P2", "P3"],
    ["P2", "P3"],
    ["P1", "absent", "P3"],
  ]) {
    const other = { id: "tentative", version: 1, text: "Estimate is $207.62." };
    const response = await probe(
      request,
      { edits: [["expense", "$207.62", ids]] },
      [memo, other],
    );
    assert.notEqual(response.result.output?.kind, "proposal");
  }
});

test("future quotes, prospective preservation clauses and retroactive changes stay distinct", async () => {
  for (const [request, kind] of [
    [
      "New paid bookings will cost $42.39 each. Leave existing quotes unchanged.",
      "proposal",
    ],
    [
      "Future tickets should cost $42.39. Leave existing quotes unchanged if capacity increases.",
      "clarification",
    ],
    [
      "Rewrite the quotes on already confirmed bookings to the new price of $42.39.",
      "unsupported",
    ],
  ]) {
    const { result } = await probe(request, {
      edits: [["price", "$42.39", "P1"]],
    });
    assert.equal(result.output?.kind, kind, request);
  }
});

test("well-typed ungrounded quantities ask for the final value; malformed field variants remain errors", async () => {
  const request = "Please open a few more places in this class.";
  const res = await probe(request, { edits: [["capacity", "62", "P1"]] });
  assert.equal(res.result.output?.kind, "clarification");
  assert.match(
    res.result.output?.kind === "clarification"
      ? res.result.output.question
      : "",
    /total capacity/,
  );
  const field = "Add the optional Paper dropdown with Kraft and Vellum.";
  const good = await probe(field, {
    edits: [["fields", ["dropdown", ["Paper", "Kraft", "Vellum"]], "P1"]],
  });
  assert.equal(good.result.output?.kind, "proposal");
  for (const tuple of [
    ["required", ["Paper", "Kraft", "Vellum"]],
    ["dropdown", ["Paper", "Kraft", "Vellum"], true],
  ]) {
    const bad = await probe(field, { edits: [["fields", tuple, "P1"]] });
    assert.equal(bad.result.output, null);
  }
});
