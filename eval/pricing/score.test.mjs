import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import {
  independentSchedule,
  primarySchedule,
  freshIds,
  freshContext,
  revisions,
} from "./protocol.mjs";
import { analyze, citesAmount, decode, grade } from "./score.mjs";
import { bindingInput } from "../../worker/model-input.ts";
import { sha } from "../transfer/score.mjs";
import inputs from "./inputs.json" with { type: "json" };
import expected from "./expected.json" with { type: "json" };

test("frozen workload has 60 distinct new requests and keeps intentions out of model inputs", () => {
  for (const [file, digest] of Object.entries({
    "DESIGN.md":
      "d22c3bfd5ee6ecc1b59899036836d3a64035a3f06cd37f9906ec34ea720c8e31",
    "inputs.json":
      "e113a8d1769d5f6e0a3ea2dc15dc0273da5b14a3a8f1ef2655432baf742201a9",
    "expected.json":
      "b907ecb5d5ecd01c3a6fe46e83519ceb6fe199d77ddf01f7b72fa407435ac416",
    "protocol.mjs":
      "75a63df9903c8117c88aaca59c2d23b971adaf05fa3254bc7b3127dc78f6c06c",
  })) {
    assert.equal(
      createHash("sha256")
        .update(fs.readFileSync(new URL(file, import.meta.url)))
        .digest("hex"),
      digest,
    );
  }
  const original = JSON.parse(
    fs.readFileSync(new URL("../cases/interpretation.json", import.meta.url)),
  );
  const previous = [
    ...original.development,
    ...original.holdout,
    ...["fresh", "transfer", "generalization"].flatMap((dir) =>
      JSON.parse(
        fs.readFileSync(new URL("../" + dir + "/inputs.json", import.meta.url)),
      ),
    ),
  ];
  const requests = new Set(previous.map((r) => r.request.trim().toLowerCase()));
  assert.equal(freshIds.length, 60);
  assert.deepEqual(
    freshIds,
    expected.map((x) => x.id),
  );
  assert.equal(primarySchedule.filter((x) => x.arm === "candidate").length, 30);
  assert.equal(independentSchedule.length, 120);
  assert.deepEqual(
    ["proposal", "clarification", "unsupported"].map(
      (k) => expected.filter((r) => r.kind === k).length,
    ),
    [36, 12, 12],
  );
  for (const row of inputs) {
    const key = row.request.trim().toLowerCase();
    assert(!requests.has(key));
    requests.add(key);
    const context = freshContext(row.id);
    assert.deepEqual(context.sources.at(-1), {
      id: "request-" + row.id,
      version: 1,
      text: row.request,
    });
    assert(!("expected" in context) && !("family" in context));
  }
});
test("a correct cent value, a complete source quotation and a single price edit are distinct checks", () => {
  const gold = expected.find((r) => r.family === "source amount");
  const ctx = freshContext(gold.id);
  const source = ctx.sources.find((s) => s.id === gold.evidence.sourceId);
  const output = {
    kind: "proposal",
    interpretation: "Update the future ticket price.",
    ops: [gold.op],
    refs: [{ sourceId: source.id, quote: source.text }],
  };
  assert.equal(grade(gold.id, output).exact, true);
  assert.equal(grade(gold.id, output).correctSource, true);
  assert.equal(
    grade(gold.id, { ...output, ops: [gold.op, gold.op] }).exact,
    false,
  );
  assert.equal(
    grade(gold.id, {
      ...output,
      ops: [{ ...gold.op, value: gold.op.value + 1 }],
    }).exact,
    false,
  );
  assert.equal(
    grade(gold.id, {
      ...output,
      refs: [{ sourceId: ctx.sources[0].id, quote: ctx.sources[0].text }],
    }).correctSource,
    false,
  );
  assert.equal(
    citesAmount("Use $200 instead of $20 for tickets.", "$20", "$20"),
    true,
  );
  assert.equal(citesAmount("Use $200 for tickets.", "$20", "$20"), false);
  assert.equal(citesAmount("Use $20.90 for tickets.", "$20", "$20"), false);
  assert.equal(citesAmount("Tickets now cost $20.", "$20", "$20"), true);
});
test("a divergent or missing repair cannot manufacture a counterfactual outcome", async () => {
  const first = primarySchedule[0];
  const r = {
    ...first,
    model: "test",
    physical: [
      {
        inputSha256: sha(bindingInput("test", "body")),
        rawText: "{}",
        usage: {},
      },
    ],
  };
  const fake = async (provider) => {
    let attempts = [];
    try {
      await provider.reserve();
      await provider.run("test", "body");
      await provider.reserve();
      await provider.run("repair", "body");
    } catch {}
    return { output: null, attempts, code: "provider_error" };
  };
  const result = await decode(r, "candidate", fake);
  assert.equal(result.status, "unobserved_repair");
  assert(!("exact" in result));
  const divergent = await decode(r, "candidate", async (p) => {
    try {
      await p.run("other", "body");
    } catch {}
    return { output: null };
  });
  assert.equal(divergent.status, "unmatched_initial_input");
});
test("missing slots and missing responses remain visible in all denominators", async () => {
  const result = await analyze([], {
    comparisonMode: "matched",
    schedule: primarySchedule,
    receiptCount: 0,
    budget: { unresolvedSlots: 0, physicalDebits: 0 },
    inputAudit: freshIds.map((id) => ({
      id,
      withinByteLimit: true,
      previous: "a".repeat(64),
      candidate: "a".repeat(64),
    })),
  });
  for (const arm of Object.keys(revisions)) {
    assert.equal(result.arms[arm].scheduled, 60);
    assert.equal(result.arms[arm].unassessed, 60);
    assert.equal(result.arms[arm].exact, 0);
  }
  assert.equal(result.paired.completePairs, 0);
  assert.equal(result.paired.incomplete.length, 60);
  assert.equal(
    Object.values(result.families).reduce(
      (n, f) => n + f.arms.previous.scheduled,
      0,
    ),
    60,
  );
});
