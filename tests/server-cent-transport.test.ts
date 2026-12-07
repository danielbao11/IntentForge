import assert from "node:assert/strict";
import test from "node:test";
import {
  interpret,
  PROMPT_REVISION,
  requestScopeRefusal,
} from "../server/ai.ts";
import {
  defaultSpec,
  initialRules,
} from "../packages/semantic-engine/index.ts";

type Revision = Parameters<typeof interpret>[4];
async function decode(
  request: string,
  makeReply: (id: (source: string, text: string) => string) => unknown,
  documents: [string, string][] = [],
  revision: Revision = PROMPT_REVISION,
) {
  const sources = [
    ["brief", "The accepted paid ticket costs $25."],
    ...documents,
    ["request", request],
  ].map(([id, text]) => ({ id, text, version: 1 }));
  return interpret(
    {
      model: "offline-cent-fixture",
      supportsReadbacks: true,
      async reserve() {},
      async run(_system, input) {
        const p: Record<string, [string, number, string]> =
          JSON.parse(input).passages;
        const id = (source: string, text: string) => {
          const found = Object.entries(p).find(
            ([, v]) => v[0] === source && v[2].includes(text),
          );
          assert.ok(found, source + " " + text);
          return found[0];
        };
        return { text: JSON.stringify(makeReply(id)) };
      },
    },
    "test-room",
    "editor",
    {
      requestId: "r",
      head: 1,
      role: "editor",
      request,
      spec: defaultSpec(),
      rules: initialRules(),
      thread: [],
      sources,
      data: {
        dataVersion: 0,
        freeConfirmed: 0,
        paidConfirmed: 0,
        paidQuotedCents: 0,
      },
    },
    revision,
  );
}

test("integer cents and exact digit text require a single literal in the named, authorized passage", async () => {
  const request =
    "Use the slate sign to set the price for future paid tickets.";
  const doc: [string, string][] = [
    ["slate", "Slate sign. Admission $31.57 per person."],
    ["invoice", "Setup invoice. Materials $31.57."],
  ];
  for (const amount of [3157, "3157"]) {
    const fixture = (id: (source: string, text: string) => string) => ({
      edits: [["priceCents", amount, id("slate", "$31.57")]],
    });
    const old = await decode(
      request,
      fixture,
      doc,
      "workshop-interpreter/17.1",
    );
    assert.notEqual(old.output?.kind, "proposal");
    const result = await decode(request, fixture, doc);
    assert.equal(result.output?.kind, "proposal");
    assert.equal(result.attempts.length, 1);
    if (result.output?.kind === "proposal") {
      assert.deepEqual(result.output.ops, [
        { op: "set", target: "priceCents", value: 3157 },
      ]);
      assert.deepEqual(result.output.refs, [
        { sourceId: "slate", quote: "Admission $31.57 per person." },
      ]);
    }
  }
  for (const [value, from] of [
    [3157, "invoice"],
    [3157, "brief"],
    [31.57, "slate"],
    ["31.57", "slate"],
    ["03157", "slate"],
    ["3157 ", "slate"],
    [315700, "slate"],
    [-3157, "slate"],
    [Number.MAX_SAFE_INTEGER, "slate"],
  ] as const) {
    const result = await decode(
      request,
      (id) => ({
        edits: [
          ["priceCents", value, id(from, from === "brief" ? "$25" : "$31.57")],
        ],
      }),
      doc,
    );
    assert.notEqual(result.output?.kind, "proposal");
  }
});

test("cent transport never infers a missing source, collapses distinct edits or corrects a wrong nomination", async () => {
  const request = "Set the price from the green sign for future paid tickets.";
  const docs: [string, string][] = [
    ["green", "Green sign. Regular admission $39.24 each."],
  ];
  for (const edits of [
    [["priceCents", 3924]],
    [["priceCents", 3924, "P999"]],
    [["priceCents", 3924, ["P1", "P3"]]],
    [["priceCents", 2500, "P1"]],
    [
      ["priceCents", 3924, "P3"],
      ["expense", "$39.24", "P3"],
    ],
  ]) {
    const result = await decode(request, () => ({ edits }), docs);
    assert.notEqual(result.output?.kind, "proposal");
  }
  for (const text of [
    "Day rate $39.24 per seat or $49.10 on weekends.",
    "Adult tickets CAD $39.24 each.",
    "Whole-team admission $39.24.",
    "Draft admission $39.24, pending approval.",
    "Two people share one admission for $39.24.",
  ]) {
    const result = await decode(
      request,
      (id) => ({ edits: [["priceCents", 3924, id("green", "$39.24")]] }),
      [["green", "Green sign. " + text]],
    );
    assert.notEqual(result.output?.kind, "proposal", text);
  }
});

test("audience membership does not change the sale unit; shared and undecided prices remain blocked", async () => {
  const r =
    "Price regular admission at $24.17 now, whether the attendee is a member of a team or works solo.";
  assert.equal(
    requestScopeRefusal(r, "workshop-interpreter/17.1")?.kind,
    "clarification",
  );
  assert.equal(requestScopeRefusal(r), undefined);
  const a = await decode(r, (id) => ({
    edits: [["priceCents", 2417, id("request", "$24.17")]],
  }));
  assert.equal(a.output?.kind, "proposal", JSON.stringify(a));
  if (a.output?.kind === "proposal")
    assert.deepEqual(a.output.ops, [
      { op: "set", target: "priceCents", value: 2417 },
    ]);
  for (const req of [
    "Is the $24.17 fee per person or the rate for a group?",
    "Make a household ticket $24.17 whether the attendee is a member of a team or works solo.",
    "Price each seat at $24.17, but it is unclear whether the price is per person or per team.",
  ]) {
    const res = await decode(req, (id) => ({
      edits: [["priceCents", 2417, id("request", "$24.17")]],
    }));
    assert.notEqual(res.output?.kind, "proposal", req);
  }
});

test("an explicit rate election can coexist with a settled budget, while a conditional or competing decision stays open", async () => {
  const rate = "Go with $57.73 for the full standard ticket";
  for (const [request, expected] of [
    [rate + "; the coffee budget is already sorted.", true],
    [
      "Please go with $57.73 for one paid seat; our travel budget was already agreed.",
      true,
    ],
    [rate + " if the organizer approves it.", false],
    [rate + " or charge $60.14 instead.", false],
    [rate + "; raise the coffee budget to $300.", false],
    ["Do not go with $57.73 for one paid seat.", false],
  ] as const) {
    const result = await decode(request, (id) => ({
      edits: [["priceCents", 5773, id("request", "$57.73")]],
    }));
    assert.equal(
      result.output?.kind === "proposal",
      expected,
      request + " " + JSON.stringify(result.output),
    );
  }
});

test("payment collection and companion admissions cannot be interpreted as individual price changes", async () => {
  const cases = [
    [
      "Start collecting card payments on the form and capture $31.22 from every new attendee.",
      "$31.22",
    ],
    [
      "One $95.03 buddy ticket should cover the bearer and their guest together. No separate bookings for either one.",
      "$95.03",
    ],
  ];
  for (const [request, literal] of cases) {
    const syntheticReply = (id: (source: string, text: string) => string) => ({
      edits: [["price", literal, id("request", literal)]],
    });
    const before = await decode(
      request,
      syntheticReply,
      [],
      "workshop-interpreter/17.2",
    );
    assert.equal(before.output?.kind, "proposal");
    const after = await decode(request, () =>
      assert.fail("scope must be checked before inference"),
    );
    assert.equal(after.output?.kind, "unsupported");
    assert.deepEqual(after.attempts, []);
    assert.equal(after.code, "unsupported_scope");
  }
});

test("a different capacity, linked-source instruction or discussion cannot be dismissed as an already accepted allocation", async () => {
  const { requestPreflight } = await import("../server/ai.ts");
  const spec = { ...defaultSpec(), freePlaces: 12, capacity: 40 };
  const same =
    "Reserve 12 free places for this workshop, keeping total capacity at 40.";
  assert.equal(
    requestPreflight(same, spec)?.code,
    "allocation_already_accepted",
  );
  for (const note of [
    "Reserve 14 free places for this workshop, keeping total capacity at 40.",
    "Reserve 12 free places for this workshop, keeping total capacity at 45.",
    "Reserve 12 free places. Cite the supporting passage from the invoice source.",
    "Reserve 12 or 14 free places.",
    "Reserve 12 free places and add a dropdown.",
  ])
    assert.equal(requestPreflight(note, spec), undefined, note);
  assert.equal(requestPreflight(same, undefined), undefined);
  assert.equal(
    requestPreflight(same, spec, "workshop-interpreter/17.2"),
    undefined,
  );
});
