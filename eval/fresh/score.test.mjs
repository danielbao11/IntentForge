import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  freshContext,
  freshIds,
  primarySchedule,
  historicalSchedule,
} from "./protocol.mjs";
import { scoreStudy, scoreTrial } from "./score.mjs";
import expected from "./expected.json" with { type: "json" };
import prior from "../cases/interpretation.json" with { type: "json" };
const sha = (s) => createHash("sha256").update(s).digest("hex");
function source(id) {
  return freshContext(id).sources.at(-1);
}
function proposal(id, ops, ref = source(id)) {
  return {
    kind: "proposal",
    interpretation: "Synthetic test response.",
    ops,
    refs: [{ sourceId: ref.id, quote: ref.text }],
  };
}
function receipt(id, output, arm = "candidate", debit = 1) {
  const at = 1800000000000;
  return {
    id,
    arm,
    model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    promptRevision: {
      previous: "workshop-interpreter/8",
      candidate: "workshop-interpreter/9",
      historical: "workshop-interpreter/2",
    }[arm],
    settings: {
      temperature: 0,
      maxOutputTokens: 512,
      responseFormat: "json_object",
    },
    contextSha256: sha(JSON.stringify(freshContext(id))),
    output,
    attempts: [{ time: at, latencyMs: 1, outcome: "valid", usage: {} }],
    physical: [
      {
        id: debit,
        physicalIndex: 1,
        inputSha256: "a".repeat(64),
        receivedAt: new Date(at).toISOString(),
        rawText: JSON.stringify(output),
        usage: {},
      },
    ],
  };
}
test("fresh expectations, inputs, first-dispatch schedule and context are frozen", () => {
  for (const [path, hash] of Object.entries({
    "inputs.json":
      "a0b5eacc630b11baf7cfa7c632176c4b504dcf9f406dc5bb40846e3bb580fd04",
    "expected.json":
      "e854dcb6518ab319e06bfdec1415988707dc868507e22bbb4e74276b0ad27f7a",
    "protocol.mjs":
      "3cf94d8ad8a7771856eb9eada9ca7ba655f39787ce93fe48fca33f3325e2962f",
    "DESIGN.md":
      "d4c7c20afec73557f32afe4d135ae52d372e0da133f1903cdb259a32b5e003d8",
  }))
    assert.equal(sha(readFileSync(new URL(path, import.meta.url))), hash);
  const used = new Set(
    [...prior.development, ...prior.holdout].map((i) => i.request),
  );
  assert.equal(freshIds.length, 16);
  assert.equal(new Set(freshIds).size, 16);
  assert.deepEqual(
    expected.map((r) => r.id),
    freshIds,
  );
  assert.equal(primarySchedule.length, 32);
  assert.equal(historicalSchedule.length, 16);
  for (const id of freshIds) {
    const ctx = freshContext(id);
    assert.equal(source(id).id, "request-" + id);
    assert.equal(source(id).text, ctx.request);
    assert(!used.has(ctx.request));
    assert(
      !JSON.stringify(ctx).match(
        /"expected"|"evidence"|"historical"|"family"|"correct"/,
      ),
    );
    assert.equal(primarySchedule.filter((r) => r.id === id).length, 2);
    assert.equal(historicalSchedule.filter((r) => r.id === id).length, 1);
  }
});
test("independently grades the exact operation, ordered choices and expected quotation", () => {
  const right = { op: "set", target: "freePlaces", value: 14 };
  const output = proposal("p01", [right]);
  assert(scoreTrial(receipt("p01", output)).exactTask);
  assert(
    !scoreTrial(
      receipt(
        "p01",
        proposal("p01", [right, { op: "set", target: "capacity", value: 14 }]),
      ),
    ).exactTask,
  );
  assert(
    !scoreTrial(receipt("p01", proposal("p01", [{ ...right, value: 15 }])))
      .exactTask,
  );
  assert.throws(() =>
    scoreTrial(
      receipt("p01", {
        ...output,
        refs: [{ sourceId: "request", quote: source("p01").text }],
      }),
    ),
  );
  const data = freshContext("p05").sources[1];
  const op = { op: "set", target: "expenseCents", value: 48260 };
  assert(scoreTrial(receipt("p05", proposal("p05", [op], data))).sourceMatch);
  const ungrounded = scoreTrial(receipt("p05", proposal("p05", [op])));
  assert(ungrounded.exactTask);
  assert(!ungrounded.sourceMatch);
  const menu = {
    op: "addField",
    field: {
      id: "my-menu",
      label: "Session block",
      kind: "select",
      required: false,
      options: ["Morning", "Evening"],
    },
  };
  assert(scoreTrial(receipt("p06", proposal("p06", [menu]))).exactTask);
  menu.field.options.reverse();
  assert(!scoreTrial(receipt("p06", proposal("p06", [menu]))).exactTask);
});
test("scores observed schema failures, handles incomplete pairs, rejects unsupported trial evidence", () => {
  const first = receipt(
    "p01",
    proposal("p01", [{ op: "set", target: "freePlaces", value: 14 }]),
    "previous",
    1,
  );
  const second = receipt("p01", null, "candidate", 2);
  second.attempts[0].outcome = "invalid";
  second.code = "invalid_model_output";
  const results = scoreStudy([first, second]);
  assert.equal(results.arms[1].valid, 0);
  assert.equal(results.arms[1].observed, 1);
  assert.equal(results.paired.completePairs, 1);
  assert.deepEqual(results.paired.controlOnly, ["p01"]);
  assert.deepEqual(results.paired.incomplete, freshIds.slice(1));
  assert.throws(() => scoreStudy([first, first]));
  assert.throws(() => scoreStudy([{ ...first, physical: [] }]));
  assert.throws(() => scoreStudy([{ ...first, model: "not-the-provider" }]));
  assert.throws(() =>
    scoreStudy([{ ...first, promptRevision: "workshop-interpreter/2" }]),
  );
  assert.throws(() => scoreStudy([{ ...first, contextSha256: "invalid" }]));
  assert.throws(() => scoreStudy([{ ...first, attempts: [], physical: [] }]));
  assert.throws(() =>
    scoreStudy([
      first,
      { ...second, physical: [{ ...second.physical[0], id: 1 }] },
    ]),
  );
  const unrun = {
    ...second,
    code: "quota_exhausted",
    attempts: [],
    physical: [],
  };
  assert.equal(scoreStudy([first, unrun]).paired.completePairs, 0);
  assert.equal(
    scoreStudy([first, { ...unrun, code: "context_too_large" }]).paired
      .completePairs,
    1,
  );
});
