import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import previous from "../fresh/inputs.json" with { type: "json" };
import original from "../cases/interpretation.json" with { type: "json" };
import input from "./inputs.json" with { type: "json" };
import gold from "./expected.json" with { type: "json" };
import {
  freshContext,
  primarySchedule,
  historicalSchedule,
  revisions,
} from "./protocol.mjs";
import { scoreStudy, scoreTrial, sha } from "./score.mjs";
import { frozenModel, settings } from "../language-context.mjs";
test("transfer design and labels retain their locked hashes and first-request source identities", () => {
  for (const [path, hash] of Object.entries({
    "DESIGN.md":
      "68f34602e4ab5b197bf343dc2d44946b4ac6b08b5c2131d2ca453b8655d9d41a",
    "inputs.json":
      "eed4e0767470e2b0aec45b3e1a8f8dd2ad4150c2f2dc618a2a1def5403b1cc47",
    "expected.json":
      "1a26417366b20c25db42e599c3bec320657c655eb1202f3d54de09c228a3a15a",
  }))
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL(path, import.meta.url)))
        .digest("hex"),
      hash,
    );
  const earlier = [
    ...previous,
    ...original.development,
    ...original.holdout,
  ].map((r) => r.request);
  assert.equal([...primarySchedule, ...historicalSchedule].length, 36);
  assert.deepEqual(
    input.map((r) => r.id),
    gold.map((r) => r.id),
  );
  assert.equal(new Set(input.map((r) => r.request)).size, 12);
  for (const item of input) {
    const ctx = freshContext(item.id);
    assert(!earlier.includes(item.request));
    assert.equal(ctx.request, item.request);
    assert.deepEqual(ctx.sources.at(-1), {
      id: "request-" + item.id,
      version: 1,
      text: item.request,
    });
    assert(!JSON.stringify(ctx).includes('"expected"'));
  }
});
test("transfer scorer keeps source credit separate and detects extra and mismatched edits", () => {
  const id = "t03",
    arm = "previous",
    ctx = freshContext(id),
    source = ctx.sources[1];
  const op = { op: "set", target: "expenseCents", value: 41990 };
  const output = {
    kind: "proposal",
    interpretation: "Set the invoice expense.",
    ops: [op],
    refs: [{ sourceId: source.id, quote: source.text }],
  };
  const at = 1800000000000;
  const t = {
    id,
    arm,
    settings,
    model: frozenModel,
    promptRevision: revisions[arm],
    contextSha256: sha(ctx),
    output,
    attempts: [{ time: at, latencyMs: 1, outcome: "valid", usage: {} }],
    physical: [
      {
        id: 1,
        physicalIndex: 1,
        inputSha256: "a".repeat(64),
        receivedAt: new Date(at).toISOString(),
        rawText: "{}",
        usage: {},
      },
    ],
  };
  assert(scoreTrial(t).exactTask && scoreTrial(t).sourceMatch);
  output.refs = [{ sourceId: "request-" + id, quote: ctx.request }];
  assert(!scoreTrial(t).sourceMatch);
  op.value = 4199;
  assert(!scoreTrial(t).exactTask);
  output.ops.push({ ...op, value: 41990 });
  assert(!scoreTrial(t).exactTask);
  assert.throws(() => scoreTrial({ ...t, contextSha256: "wrong" }));
  assert.throws(() => scoreTrial({ ...t, attempts: [] }));
  assert.throws(() => scoreStudy([t]));
  assert.equal(scoreStudy([]).paired.incomplete.length, 12);
});
