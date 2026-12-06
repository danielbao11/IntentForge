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
import { analyze, decode, grade } from "./score.mjs";
import { citesAmount } from "../pricing/score.mjs";
import { bindingInput } from "../../worker/model-input.ts";
import { sha } from "../transfer/score.mjs";
import inputs from "./inputs.json" with { type: "json" };
import expected from "./expected.json" with { type: "json" };

test("frozen workload has 72 distinct new requests and keeps intentions out of model inputs", () => {
  for (const [file, digest] of Object.entries({
    "DESIGN.md":
      "ad842dfc45cdb41b2775e13657367e3ad9d1d730eda976889faa6736aa7c3efa",
    "inputs.json":
      "7838cbf9b3f4c35d89a8331dc681c1c9d9ff8e286cb7785b73bcafd3502466c8",
    "expected.json":
      "c5413924f3cb968e16096d40e9b89370748444c31ebd32529796c0d326236d02",
    "protocol.mjs":
      "ba9dd694c7beed89315709c5aa94bd35ce0f31dd41d10f54e9dc6cbf862e7a35",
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
    ...["fresh", "transfer", "generalization", "pricing"].flatMap((dir) =>
      JSON.parse(
        fs.readFileSync(new URL("../" + dir + "/inputs.json", import.meta.url)),
      ),
    ),
  ];
  const requests = new Set(previous.map((r) => r.request.trim().toLowerCase()));
  assert.equal(freshIds.length, 72);
  assert.deepEqual(
    freshIds,
    expected.map((x) => x.id),
  );
  assert.equal(primarySchedule.filter((x) => x.arm === "candidate").length, 36);
  assert.equal(independentSchedule.length, 144);
  assert.deepEqual(
    ["proposal", "clarification", "unsupported"].map(
      (k) => expected.filter((r) => r.kind === k).length,
    ),
    [48, 12, 12],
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
  for (const arm of [...Object.keys(revisions), "intermediate"]) {
    assert.equal(result.arms[arm].scheduled, 72);
    assert.equal(result.arms[arm].unassessed, 72);
    assert.equal(result.arms[arm].exact, 0);
  }
  assert.equal(result.paired.completePairs, 0);
  assert.equal(result.paired.incomplete.length, 72);
  assert.equal(
    Object.values(result.families).reduce(
      (n, f) => n + f.arms.previous.scheduled,
      0,
    ),
    72,
  );
});

test("the secondary control decodes only matching bytes with the v12 revision", async () => {
  const first = primarySchedule[0];
  const row = {
    ...first,
    model: "test",
    physical: [
      { inputSha256: sha(bindingInput("test", "body")), rawText: "{}" },
    ],
  };
  const result = await decode(
    row,
    "intermediate",
    async (provider, room, _session, ctx, version) => {
      assert.equal(room, "price-confirmation-evaluation");
      assert.equal(ctx.requestId, first.id);
      assert.equal(version, "workshop-interpreter/12");
      await provider.run("test", "body");
      return { output: null, code: "invalid_model_output", attempts: [] };
    },
  );
  assert.equal(result.status, "assessed");
  assert.equal(result.provenance, "same-response replay");
});
