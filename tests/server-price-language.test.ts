import assert from "node:assert/strict";
import test from "node:test";
import { interpret, SCOPE_REVISION, PROMPT_REVISION } from "../server/ai.ts";
import {
  defaultSpec,
  initialRules,
} from "../packages/semantic-engine/index.ts";

type Source = [string, string];
type Edit = [string, string, string, string];
async function review(
  request: string,
  docs: Source[],
  edits: Edit[],
  revision: typeof SCOPE_REVISION | typeof PROMPT_REVISION = PROMPT_REVISION,
) {
  const sources = [
    ["brief", "The accepted paid ticket costs $25."],
    ...docs,
    ["request", request],
  ].map(([id, text]) => ({ id, text, version: 1 }));
  let calls = 0;
  const result = await interpret(
    {
      model: "fixture-role",
      supportsReadbacks: true,
      async reserve() {},
      async run(_system, body) {
        calls++;
        const passages = JSON.parse(body).passages as Record<
          string,
          [string, number, string]
        >;
        assert(passages);
        const reply = edits.map(([target, amount, id, part]) => {
          const p = Object.entries(passages).find(
            ([, s]) => s[0] === id && s[2].includes(part),
          );
          assert(p);
          return [target, amount, p[0]];
        });
        return { text: JSON.stringify({ edits: reply }) };
      },
    },
    "room",
    "user",
    {
      requestId: "fixture",
      request,
      role: "editor",
      head: 1,
      data: {
        dataVersion: 0,
        freeConfirmed: 0,
        paidConfirmed: 0,
        paidQuotedCents: 0,
      },
      spec: defaultSpec(),
      rules: initialRules(),
      sources,
      thread: [],
    },
    revision,
  );
  assert.equal(calls, 1);
  return result.output;
}
test("omitting a model's capacity echo requires both unchanged state and a matching original instruction", async () => {
  const rate = "Sell future paid seats for $34.57 apiece.",
    freeze = "Keep the participation limit where it is.";
  const req = rate + " " + freeze;
  const e: Edit = ["price", "$34.57", "request", "$34.57"];
  const unchanged: Edit = ["capacity", "40", "request", freeze];
  const old = await review(req, [], [e, unchanged], SCOPE_REVISION);
  assert.equal(old?.kind, "clarification");
  const now = await review(req, [], [e, unchanged]);
  assert.equal(now?.kind, "proposal");
  if (now?.kind === "proposal") {
    assert.deepEqual(now.ops, [
      { op: "set", target: "priceCents", value: 3457 },
    ]);
    assert.deepEqual(now.refs, [{ sourceId: "request", quote: rate }]);
  }
  for (const [request, other] of [
    [req, ["capacity", "41", "request", freeze]],
    [
      rate + " Raise capacity to 41.",
      ["capacity", "41", "request", "Raise capacity"],
    ],
    [req, ["capacity", "40", "paper", freeze]],
  ] as [string, Edit][]) {
    const out = await review(request, [["paper", freeze]], [e, other]);
    assert.ok(out?.kind !== "proposal" || out.ops.length === 2, request);
  }
});
test("an excluded source and an obsolete price cannot supply the accepted rate", async () => {
  const req =
    "Use the brass sign fee to price future paid places. Do not use the setup estimate.";
  const docs: Source[] = [
    ["setup", "Setup estimate: $36.71."],
    ["brass", "Brass sign. Original ticket $25. Standard seat $36.71."],
  ];
  const oldSelected = await review(
    "Use the original ticket price from the brass sign for new seats.",
    docs,
    [["price", "$36.71", "brass", "$36.71"]],
  );
  assert.notEqual(oldSelected?.kind, "proposal");
  for (const d of [docs, [...docs].reverse()]) {
    const right = await review(req, d, [
      ["price", "$36.71", "brass", "$36.71"],
    ]);
    assert.equal(right?.kind, "proposal");
    if (right?.kind === "proposal")
      assert.deepEqual(right.refs, [
        { sourceId: "brass", quote: "Standard seat $36.71." },
      ]);
    const wrong = await review(req, d, [
      ["price", "$36.71", "setup", "$36.71"],
    ]);
    assert.equal(wrong?.kind, "clarification");
    const past = await review(req, d, [["price", "$25", "brass", "$25"]]);
    assert.equal(past?.kind, "clarification");
  }
});
test("participant units distinguish registration itself from what a person buys", async () => {
  const req = "Set the paid rate from the north note.";
  const v = (s: string) =>
    review(
      req,
      [["north-note", "North note. " + s]],
      [["price", "$18.79", "north-note", "$18.79"]],
    );
  const ok = await v("One attending participant $18.79.");
  assert.equal(ok?.kind, "proposal");
  for (const s of [
    "One attending participant badge $18.79.",
    "One attending participant $18.79. A pass is required for this rate.",
    "One attending participant $18.79, only for members.",
    "One attending participant CAD $18.79.",
    "One attending participant $18.79 or $27.81.",
  ])
    assert.notEqual((await v(s))?.kind, "proposal", s);
});
test("a stated starting price must equal the current accepted price", async () => {
  const request = (d: string) =>
    "Raise each paid ticket from the current " +
    d +
    " to $35.36. Do not touch completed bookings.";
  const e: Edit = ["price", "$35.36", "request", "$35.36"];
  assert.equal((await review(request("$25"), [], [e]))?.kind, "proposal");
  assert.notEqual((await review(request("$24"), [], [e]))?.kind, "proposal");
});
