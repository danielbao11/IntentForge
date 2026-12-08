import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultSpec,
  initialRules,
} from "../packages/semantic-engine/index.ts";
import {
  capacityDecision,
  unresolvedCapacityEdit,
} from "../server/capacity-decision.ts";
import {
  DIRECTIVE_REVISION,
  interpret,
  requestPreflight,
} from "../server/ai.ts";
const spec = defaultSpec();
test("an interval, tentative scalar, or pending permit never authorizes an endpoint", () => {
  for (const q of [
    "We'd like a workshop capacity somewhere between 43 and 50 for bronze casting. The seating plan hasn't been selected.",
    "Our room permit gives 'between 43 and 57 pending setup'. Please update the participant limit after we get the final setup approval.",
    "Please plan for between forty and fifty paid attendees.",
    "A room seating 43–58 is available. Hold our workshop capacity decision until Thursday.",
    "Attendance might range from 41 through 52. We have not settled the final maximum.",
    "The preliminary workshop capacity is 56 participants.",
    "The two options for attendance are 43 people and 58 people. Please ask me to choose.",
    "The registration cap may be 43 or 58. The layout is still being reviewed.",
  ]) {
    assert.deepEqual(capacityDecision(q), {}, q);
    assert.equal(
      requestPreflight(q, spec)?.code,
      "capacity_decision_pending",
      q,
    );
  }
});
test("a compound word count, a confirmed change or a free-seat range does not manufacture a pending capacity decision", () => {
  for (const q of [
    "We can accommodate fifty-four attendees at once. Change workshop capacity to that number.",
    "Set the workshop capacity from 40 to 58.",
    "Reserve 6 or 9 free seats.",
    "The free-seat allocation ranges from 6 to 9; the workshop capacity stays at 40.",
  ]) {
    assert.equal(capacityDecision(q), undefined, q);
    assert.notEqual(
      requestPreflight(q, spec)?.code,
      "capacity_decision_pending",
      q,
    );
  }
  const q =
    "The room permit gave between 43 and 58 for workshop capacity. The final capacity is 51.";
  assert.deepEqual(capacityDecision(q), { final: 51 });
  assert.equal(unresolvedCapacityEdit(q, 51, [], []), false);
  for (const endpoint of [43, 58])
    assert.equal(unresolvedCapacityEdit(q, endpoint, [], []), true);
});
test("a correctly cited endpoint in a selected permit remains under review irrespective of the provider’s choice", async () => {
  const request = "Set capacity from the room permit. It lists 43 and 58.";
  const ctx = {
    requestId: "capacity",
    request,
    role: "editor" as const,
    head: 1,
    spec,
    rules: initialRules(),
    thread: [],
    data: {
      dataVersion: 0,
      paidConfirmed: 0,
      freeConfirmed: 0,
      paidQuotedCents: 0,
    },
    sources: [
      {
        id: "permit",
        version: 1,
        text: "The approved room range is between 43 and 58 places pending inspection.",
      },
      { id: "request-capacity", version: 1, text: request },
    ],
  };
  for (const endpoint of [43, 58]) {
    const provider = {
      model: "fixture",
      supportsReadbacks: true,
      reserve: async () => {},
      run: async () => ({
        text: JSON.stringify({ edits: [["capacity", endpoint, "P1"]] }),
      }),
    };
    const old = await interpret(
      provider,
      "room",
      "editor",
      ctx,
      DIRECTIVE_REVISION,
    );
    assert.equal(old.output?.kind, "proposal");
    assert.deepEqual(old.output.ops, [
      { op: "set", target: "capacity", value: endpoint },
    ]);
    const out = await interpret(provider, "room", "editor", ctx);
    assert.equal(out.code, "capacity_decision_pending");
    assert.equal(out.output?.kind, "clarification");
    assert.equal(out.attempts.length, 1);
    assert.equal(
      unresolvedCapacityEdit(
        request,
        endpoint,
        [{ sourceId: "permit" }],
        ctx.sources,
      ),
      true,
    );
  }
});

test("a nominated final memo may supersede another selected draft, while the room brief cannot stand in for a requested pending memo", async () => {
  const draft = {
    id: "source-alpha",
    version: 1,
    text: "Capacity could be between 43 and 58 pending inspection.",
  };
  const signed = {
    id: "source-omega",
    version: 2,
    text: "The final workshop capacity is 51 attendees.",
  };
  const brief = {
    id: "brief",
    version: 1,
    text: "Our earlier capacity was 43 attendees.",
  };
  const titles = new Map([
    ["source-alpha", "Draft permit"],
    ["source-omega", "Signed memo"],
    ["brief", "Workshop brief"],
  ]);
  for (const [request, offered, pid, valid] of [
    [
      "Set capacity from the Signed memo. The number there is 51.",
      51,
      "P3",
      true,
    ],
    [
      "Set capacity from the Draft permit. The numbers there include 43.",
      43,
      "P1",
      false,
    ],
  ] as const) {
    const sources = [
      brief,
      draft,
      signed,
      { id: "request-proof", version: 1, text: request },
    ];
    const ctx = {
      requestId: "named",
      request,
      role: "editor" as const,
      head: 1,
      spec,
      rules: initialRules(),
      thread: [],
      data: {
        dataVersion: 0,
        paidConfirmed: 0,
        freeConfirmed: 0,
        paidQuotedCents: 0,
      },
      sources,
    };
    const provider = {
      model: "fixture",
      supportsReadbacks: true,
      reserve: async () => {},
      run: async () => ({
        text: JSON.stringify({ edits: [["capacity", offered, pid]] }),
      }),
    };
    const r = await interpret(
      provider,
      "room",
      "editor",
      ctx,
      undefined,
      titles,
    );
    assert.equal(
      r.output?.kind,
      valid ? "proposal" : "clarification",
      JSON.stringify(r),
    );
    if (r.output?.kind === "proposal") {
      assert.deepEqual(r.output.ops, [
        { op: "set", target: "capacity", value: 51 },
      ]);
      assert.equal(r.output.refs[0].sourceId, signed.id);
    }
    const sourceId = pid === "P3" ? signed.id : brief.id;
    assert.equal(
      unresolvedCapacityEdit(request, offered, [{ sourceId }], sources, titles),
      !valid,
    );
  }
});

test("a positive source nomination must identify one visible document, including imperative lookups", () => {
  const request = "Use the Signed memo to set the workshop capacity.";
  const sources = [
    { id: "brief", text: "Capacity 43." },
    { id: "a", text: "A range of 43–58 pending inspection." },
    { id: "b", text: "Final capacity 51." },
    { id: "request-e", text: request },
  ];
  const labels = new Map([
    ["a", "Pending memo"],
    ["b", "Signed memo"],
  ]);
  assert.equal(
    unresolvedCapacityEdit(request, 51, [{ sourceId: "b" }], sources, labels),
    false,
  );
  assert.equal(
    unresolvedCapacityEdit(
      request,
      43,
      [{ sourceId: "brief" }],
      sources,
      labels,
    ),
    true,
  );
  labels.set("a", "Signed memo");
  assert.equal(
    unresolvedCapacityEdit(request, 51, [{ sourceId: "b" }], sources, labels),
    true,
  );
});
