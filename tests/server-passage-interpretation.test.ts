import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  GROUNDED_PROMPT_REVISION,
  DECISION_APPLICABILITY_REVISION,
  PROMPT_REVISION,
  interpret,
  PREVIOUS_PROMPT_REVISION,
  SCOPE_PATCH_REVISION,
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
    | typeof GROUNDED_PROMPT_REVISION
    | typeof SCOPE_PATCH_REVISION = SCOPE_PATCH_REVISION,
  expectedCalls = 1,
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
  assert.equal(reserved, expectedCalls);
  assert.equal(calls, expectedCalls);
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

test("a complete optional dropdown can be unwrapped without changing a reference, value or option order", async () => {
  const request =
    "Add an optional Print run dropdown with Proof, Edition, and Archive.";
  const values = ["Print run", "Proof", "Edition", "Archive"];
  for (const form of [
    ["fields", ["dropdown", values, ["P1"]]],
    ["field", ["dropdown", ["Print run", values.slice(1)], "P1"]],
  ]) {
    const { result, payload } = await probe(request, { edits: [form] });
    const old = await probe(
      request,
      { edits: [form] },
      [],
      GROUNDED_PROMPT_REVISION,
    );
    assert.deepEqual(payload, old.payload);
    assert.equal(old.result.output, null);
    assert.equal(result.output?.kind, "proposal");
    if (result.output?.kind === "proposal") {
      assert.deepEqual(result.output.ops, [
        {
          op: "addField",
          field: {
            id: "print-run",
            label: values[0],
            kind: "select",
            required: false,
            options: values.slice(1),
          },
        },
      ]);
      assert.deepEqual(result.output.refs, [
        { sourceId: "request-check", quote: request },
      ]);
    }
  }
  for (const form of [
    ["fields", ["dropdown", values, "P9"]],
    ["fields", ["dropdown", ["Print run", "Metal", "Archive"], "P1"]],
    [
      "fields",
      ["dropdown", ["Print run", "Archive", "Edition", "Proof"], "P1"],
    ],
    ["fields", ["dropdown", values, "P1", true]],
    ["fields", ["rename", values, "P1"]],
  ])
    assert.notEqual(
      (await probe(request, { edits: [form] })).result.output?.kind,
      "proposal",
    );
});

test("future ticket assignments bind one absolute dollar amount and the immutable contributor source", async () => {
  for (const request of [
    "Online bookings are open. Set the ticket rate for new signups to $28.71.",
    "For future paid bookings, please set the admission fee at $28.71.",
    "Quote $28.71 for subsequent registrations.",
    "All upcoming sign-ups will pay $28.71 each.",
    "Set the ticket price to $28.71 for future attendees. Keep existing quotes intact.",
  ]) {
    const p = request.startsWith("Online") ? "P2" : "P1";
    const response = await probe(request, { edits: [["price", "$28.71", p]] });
    assert.deepEqual(
      response.result.output?.kind === "proposal" && response.result.output.ops,
      [{ op: "set", target: "priceCents", value: 2871 }],
      request,
    );
  }
  const request = "Set the admission fee for new sign-ups to $28.71.";
  for (const change of [
    "Do not set the admission fee for new sign-ups to $28.71.",
    "Set the admission fee for new sign-ups to $28.71 if the grant clears.",
    "Increase the ticket rate for new bookings by $28.71.",
    "For new bookings, raise the ticket price $28.71.",
    "For future attendees, choose $28.71 or $31.",
    "Set the admission fee for new sign-ups to $28.71 but also reprice existing registrations.",
    "For future attendees only if demand doubles, quote $28.71.",
    "For new attendees, set the ticket price to $28.71. Cancel that instruction.",
  ])
    assert.notEqual(
      (await probe(change, { edits: [["price", "$28.71", "P1"]] })).result
        .output?.kind,
      "proposal",
      change,
    );
  const other = {
    id: "other",
    version: 1,
    text: "A different event costs $28.71.",
  };
  assert.notEqual(
    (await probe(request, { edits: [["price", "$28.71", "P1"]] }, [other]))
      .result.output?.kind,
    "proposal",
  );
});

test("existing-control instructions get a bounded supported-scope explanation, with no partial edit", async () => {
  const bad = { edits: [["unknown-field-operation"]] };
  for (const request of [
    "Rename the attendee name field to Signatory.",
    "Update the label of the existing Room menu to Location.",
    "Hide the ticket type selector.",
    "Add an optional Ink dropdown and remove the old Name input.",
  ])
    assert.equal(
      (await probe(request, bad)).result.output?.kind,
      "unsupported",
      request,
    );
  for (const request of [
    "Do not rename the current Ink field.",
    "Rename the workshop to “Hide the ticket selector”.",
    "Add an optional replacement dropdown.",
    "Set the options for a new optional dropdown to Kite and Tern.",
  ])
    assert.equal((await probe(request, bad)).result.output, null, request);
});

test("the five archived pricing failures produce exactly the requested amount with the operative citation", async () => {
  // These cases were published before revision 12 and are development regressions.
  const { freshContext } = await import("../eval/generalization/protocol.mjs");
  const { readFileSync } = await import("node:fs");
  const receipts = readFileSync(
    new URL("../eval/generalization/results/receipts.ndjson", import.meta.url),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  for (const [id, cents, source] of [
    ["g14", 2425, "rates"],
    ["g21", 3208, "request-g21"],
    ["g28", 750, "request-g28"],
    ["g30", 3675, "request-g30"],
    ["g34", 1920, "request-g34"],
  ] as const) {
    const row = receipts.find((r) => r.id === id);
    let calls = 0;
    const provider: Provider = {
      model: "archived",
      supportsReadbacks: true,
      checkInput: checkBindingInput,
      async reserve() {},
      async run() {
        calls++;
        return { text: row.physical[0].rawText };
      },
    };
    for (const revision of [DECISION_APPLICABILITY_REVISION, PROMPT_REVISION]) {
      const result = await interpret(
        provider,
        "generalization-evaluation",
        "study-operator",
        freshContext(id),
        revision,
      );
      if (revision === DECISION_APPLICABILITY_REVISION) assert.equal(calls, 1);
      assert.deepEqual(
        result.output?.kind === "proposal" && result.output.ops,
        [{ op: "set", target: "priceCents", value: cents }],
        id,
      );
      assert.equal(
        result.output?.kind === "proposal" && result.output.refs[0].sourceId,
        source,
      );
      assert.equal(
        result.output?.kind === "proposal" && result.output.refs.length,
        1,
      );
    }
  }
});

test("absolute price evidence survives historical context, currency formatting and matching start prices", async () => {
  for (const [request, value, cents, id] of [
    [
      "We formerly charged $30. Going forward, use USD 29.40 as the ticket price.",
      "USD 29.40",
      2940,
      "P2",
    ],
    [
      "The budget is $682. Charge 16.25 dollars per paid seat on future registrations.",
      "16.25 dollars",
      1625,
      "P2",
    ],
    [
      "Set the ticket rate from $25 to $26.33 on new bookings.",
      "$26.33",
      2633,
      "P1",
    ],
  ] as const) {
    const r = await probe(request, { edits: [["price", value, id]] });
    assert.deepEqual(
      r.result.output?.kind === "proposal" && r.result.output.ops,
      [{ op: "set", target: "priceCents", value: cents }],
      request,
    );
  }
});

test("a request that names a price source needs a single affirmative supported rate from that document", async () => {
  const request =
    "Set the ticket price for new registrations to the amount on the rate card.";
  const answer = { edits: [["price", "$32.14", ["P1", "P2"]]] };
  for (const content of [
    "The approved room rental is $32.14.",
    "The paid ticket price is not $32.14.",
    "The ticket price is $32.14 if funding fails.",
    "Set the ticket price to $32.14.",
    "The ticket price was $32.14.",
    "The ticket rate is $32.14. Subject to board approval.",
    "Example rate: $32.14.",
  ]) {
    const r = await probe(request, answer, [
      { id: "opaque", version: 1, text: content },
    ]);
    assert.equal(r.result.output?.kind, "clarification", content);
  }
  const a = { id: "blue", version: 1, text: "The ticket rate is $32.14." };
  const conditional = await probe(
    "If the hall agrees, use the paid ticket price from the attached document.",
    { edits: [["price", "$32.14", "P1"]] },
    [a],
  );
  assert.equal(conditional.result.output?.kind, "clarification");
  const b = { id: "red", version: 1, text: "The ticket rate is $31.14." };
  const conflict = await probe(
    request,
    { edits: [["price", "$32.14", "P1"]] },
    [a, b],
  );
  assert.equal(conflict.result.output?.kind, "clarification");
  const unlisted = await probe(
    request.replace("rate card", "silver notice"),
    answer,
    [a],
  );
  assert.equal(unlisted.result.output?.kind, "clarification");
  const contradictory = await probe(
    request,
    { edits: [["price", "$32.14", "P1"]] },
    [{ ...a, text: a.text + " The rate is $36." }],
  );
  assert.equal(contradictory.result.output?.kind, "clarification");
  const wrong = await probe(request, { edits: [["price", "$32.14", "P2"]] }, [
    a,
  ]);
  assert.equal(wrong.result.output?.kind, "clarification");
});

test("uncertain pricing retains the read amount in the clarification and never applies a partial setting", async () => {
  for (const request of [
    "Set the ticket rate for new bookings to $38.02 if the hall approves.",
    "For new attendees, raise the ticket rate by $38.02.",
    "For new bookings, set the ticket rate from $16 to $38.02.",
    "For new bookings, set the ticket rate to $38.02. Cancel that instruction.",
  ]) {
    const reply = await probe(request, { edits: [["price", "$38.02", "P1"]] });
    assert.equal(reply.result.output?.kind, "clarification", request);
    if (request.includes("hall"))
      assert.match(
        reply.result.output?.kind === "clarification"
          ? reply.result.output.question
          : "",
        /\$38\.02/,
      );
  }
  for (const edits of [
    [["expense", "$38.02", "P1"]],
    [
      ["price", "$38.02", "P1"],
      ["capacity", "40", "P1"],
    ],
  ]) {
    const r = await probe("Going forward, use $38.02 as the ticket price.", {
      edits,
    });
    assert.equal(r.result.output?.kind, "clarification");
  }
});

test("an amount in a question, observation, quotation or conditional is insufficient to propose a price", async () => {
  for (const request of [
    "Do tickets cost $28?",
    "I saw a ticket advertised at $28.",
    "The poster says a ticket is $28. Is that still accurate?",
    "We have not approved making new paid tickets $28.",
    "The agenda quotes the sentence “new registrations should cost $28”.",
    "Set the new paid seat price to $28, and also update the workshop capacity.",
    "The new rate will be $28 unless the city grants a waiver.",
    "Make paid admission CAD $28.",
    "Set the future paid price to $28. Existing quotes stay unchanged if suppliers agree.",
    "Make paid admission $28 for student members only.",
    "Materials for future tickets cost $28.",
  ]) {
    const { result } = await probe(request, {
      edits: [["price", "$28", "P1"]],
    });
    assert.notEqual(result.output?.kind, "proposal", request);
  }
  const { result } = await probe(
    "Can you set paid admission at $28 per person?",
    { edits: [["price", "$28", "P1"]] },
  );
  assert.deepEqual(result.output?.kind === "proposal" && result.output.ops, [
    { op: "set", target: "priceCents", value: 2800 },
  ]);
});

test("only an independently cited past expense may be omitted alongside a future price", async () => {
  const original =
    "We already spent $97 on ink. A new ticket will cost $31.81.";
  const valid = await probe(original, {
    edits: [
      ["expense", "$97", "P1"],
      ["price", "$31.81", "P2"],
    ],
  });
  assert.deepEqual(
    valid.result.output?.kind === "proposal" && valid.result.output.ops,
    [{ op: "set", target: "priceCents", value: 3181 }],
  );
  for (const [request, other] of [
    [original, ["expense", "$97", "P2"]],
    [original, ["expense", "$91", "P1"]],
    [original, ["capacity", "97", "P1"]],
    [
      "Set the workshop expense to $97. A new ticket will cost $31.81.",
      ["expense", "$97", "P1"],
    ],
  ] as const) {
    const reply = await probe(request, {
      edits: [other, ["price", "$31.81", "P2"]],
    });
    if (request === original)
      assert.notEqual(reply.result.output?.kind, "proposal");
    else if (reply.result.output?.kind === "proposal")
      assert.equal(
        reply.result.output.ops.length,
        2,
        "A requested expense must survive if a combined draft passes.",
      );
  }
});

test("document role distinguishes current per-ticket value from a prior price or unrelated purchase", async () => {
  const source = {
    id: "leaflet",
    version: 4,
    text: "Workshop leaflet: admission costs $32.18. The old ticket fee was $19. Optional notebooks cost $4.",
  };
  const request =
    "Match paid admission for the next reservation to the workshop leaflet.";
  const correct = await probe(
    request,
    { edits: [["price", "$32.18", ["P1", "P4"]]] },
    [source],
  );
  assert.deepEqual(
    correct.result.output?.kind === "proposal" && correct.result.output.refs,
    [
      {
        sourceId: "leaflet",
        quote: "Workshop leaflet: admission costs $32.18.",
      },
    ],
  );
  for (const [value, passage] of [
    ["$19", "P2"],
    ["$4", "P3"],
    ["$32.18", "P4"],
  ]) {
    const wrong = await probe(request, { edits: [["price", value, passage]] }, [
      source,
    ]);
    assert.notEqual(wrong.result.output?.kind, "proposal");
  }
});

test("full-envelope fallback cannot bypass an unresolved or mismatched ticket-price proof", async () => {
  const request = "Would next week's tickets cost $28?";
  const c = context(request);
  const provider: Provider = {
    model: "fixture",
    async reserve() {},
    async run() {
      return {
        text: JSON.stringify({
          kind: "proposal",
          interpretation: request,
          ops: [{ op: "set", target: "priceCents", value: 2800 }],
          refs: [{ sourceId: "request-check", quote: request }],
        }),
      };
    },
  };
  const result = await interpret(provider, "r", "a", c);
  assert.equal(result.output?.kind, "clarification");
});

test("published price clarifications recover their exact source on replay; release 13 still asks", async () => {
  const { freshContext } = await import(
    "../eval/price-confirmation/protocol.mjs"
  );
  const { readFileSync } = await import("node:fs");
  const rows = readFileSync(
    new URL(
      "../eval/price-confirmation/results/receipts.ndjson",
      import.meta.url,
    ),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
  for (const [id, cents, source] of [
    ["pc01", 1190, "request-pc01"],
    ["pc05", 2108, "current-flyer"],
    ["pc07", 3850, "circular"],
    ["pc19", 3370, "request-pc19"],
    ["pc30", 4002, "request-pc30"],
    ["pc34", 2739, "decision"],
    ["pc38", 2501, "request-pc38"],
    ["pc40", 2266, "handout"],
    ["pc47", 710, "request-pc47"],
    ["pc57", 2604, "timetable"],
    ["pc60", 3129, "request-pc60"],
    ["pc71", 3695, "operations"],
  ] as const) {
    const entry = rows.find((r) => r.id === id);
    let calls = 0;
    const archived: Provider = {
      model: "archived",
      supportsReadbacks: true,
      checkInput: checkBindingInput,
      async reserve() {},
      async run() {
        calls++;
        return { text: entry.physical[0].rawText };
      },
    };
    const args = [
      archived,
      "price-confirmation-evaluation",
      "study-operator",
      freshContext(id),
    ] as const;
    const previous = await interpret(...args, "workshop-interpreter/13");
    assert.equal(previous.output?.kind, "clarification", id);
    for (const revision of [DECISION_APPLICABILITY_REVISION, PROMPT_REVISION]) {
      const next = (await interpret(...args, revision)).output;
      if (revision === DECISION_APPLICABILITY_REVISION)
        assert.equal(calls, 2, id);
      assert.deepEqual(
        next?.kind === "proposal" && next.ops,
        [{ op: "set", target: "priceCents", value: cents }],
        id,
      );
      assert.deepEqual(
        next?.kind === "proposal" && next.refs.map((r) => r.sourceId),
        [source],
        id,
      );
    }
  }
});

test("choosing a document requires the price-bearing instruction, not a matching amount in an ancillary file", async () => {
  const card = {
    id: "card",
    version: 1,
    text: "Ticket rate on the card: $32.41.",
  };
  const invoice = {
    id: "invoice",
    version: 1,
    text: "The supply invoice total is $32.41.",
  };
  const wanted =
    "Use the rate on the card for future paid tickets. The invoice covers supplies.";
  for (const [request, ref] of [
    [wanted, "P2"],
    [wanted, ["P1", "P2"]],
    ["Use the card or the invoice for future paid tickets.", "P1"],
    ["Use the card for future paid tickets if the invoice is approved.", "P1"],
    [
      "The card lists a paid ticket price of $32.41. Is that still the right price?",
      "P1",
    ],
  ] as const) {
    const { result } = await probe(
      request,
      { edits: [["price", "$32.41", ref]] },
      [card, invoice],
    );
    assert.notEqual(result.output?.kind, "proposal", request);
  }
});

test("repairs for old and inclusive figures preserve scope, current-price preconditions and extra edits", async () => {
  for (const [request, edits] of [
    [
      "Change the ticket price from $24 to $32.41 going forward.",
      [["price", "$32.41", "P1"]],
    ],
    [
      "The materials for each paid ticket will cost $32.41.",
      [["price", "$32.41", "P1"]],
    ],
    [
      "The ticket fee will be $32.41 plus materials.",
      [["price", "$32.41", "P1"]],
    ],
    [
      "I would like to know whether the future admission rate is $32.41.",
      [["price", "$32.41", "P1"]],
    ],
    [
      "I would like to offer a ticket for $32.41 if we book the venue.",
      [["price", "$32.41", "P1"]],
    ],
    [
      "New tickets cost $32.41. Update the registration form to require a mailing address.",
      [["price", "$32.41", "P1"]],
    ],
    [
      "Set the room rental to $200. For future tickets charge $32.41.",
      [
        ["expense", "$200", "P1"],
        ["price", "$32.41", "P2"],
      ],
    ],
  ] as const) {
    const { result } = await probe(request, { edits });
    if (result.output?.kind === "proposal")
      assert.equal(result.output.ops.length, 2, request);
  }
});

test("a group rate in either the request or its selected source cannot be applied per person", async () => {
  const group = [
    [
      "Make the ticket price $28.66 per pair. That price is for two people together.",
      0,
    ],
    [
      "Set the admission price to $28.66. The amount is for three participants together.",
      1,
    ],
    ["Make the new ticket a family rate of $28.66.", 0],
  ] as const;
  for (const [request, calls] of group) {
    const r = await probe(
      request,
      { edits: [["price", "$28.66", "P1"]] },
      [],
      SCOPE_PATCH_REVISION,
      calls,
    );
    assert.notEqual(r.result.output?.kind, "proposal", request);
    if (calls === 0) assert.equal(r.result.code, "unsupported_scope", request);
  }
  const source = {
    id: "handout",
    version: 1,
    text: "Paid workshop tickets cost $28.66 per couple.",
  };
  const r = await probe(
    "Use the ticket price from the handout.",
    { edits: [["price", "$28.66", "P1"]] },
    [source],
  );
  assert.notEqual(r.result.output?.kind, "proposal");
  const valid = await probe(
    "Set tickets to $28.66 per person. Two people are signing up tomorrow.",
    { edits: [["price", "$28.66", "P1"]] },
  );
  assert.equal(valid.result.output?.kind, "proposal");
});

test("a stated source gap cannot be satisfied by a same-price background attachment", async () => {
  const guide = {
    id: "printed-handout",
    version: 1,
    text: "Printed handout. Ticket price $28.66.",
  };
  for (const request of [
    "Set the ticket price from the missing signed note. I attached the printed handout for background.",
    "Use the signed note to price future tickets. I attached the handout for context only.",
    "Set the ticket price from the unavailable signed note.",
  ]) {
    const r = await probe(request, { edits: [["price", "$28.66", "P2"]] }, [
      guide,
    ]);
    assert.notEqual(r.result.output?.kind, "proposal", request);
  }
  const source = {
    id: "signed-note",
    version: 1,
    text: "Signed note. Standard admission costs $28.66.",
  };
  const valid = await probe(
    "Use the signed note to price future tickets. I attached the printed handout for background.",
    { edits: [["price", "$28.66", "P4"]] },
    [guide, source],
  );
  assert.deepEqual(
    valid.result.output?.kind === "proposal" &&
      valid.result.output.refs.map((r) => r.sourceId),
    [source.id],
  );
});
