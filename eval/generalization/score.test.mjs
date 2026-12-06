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
import { bindingInput } from "../../worker/model-input.ts";
import { sha } from "../transfer/score.mjs";
import inputs from "./inputs.json" with { type: "json" };
import expected from "./expected.json" with { type: "json" };

test("frozen workload has 40 distinct new requests and keeps intentions out of model inputs", () => {
  for (const [file, digest] of Object.entries({
    "DESIGN.md":
      "81f1fdf63d10cdd20f18faa72ac4e354bd891b453aad59a4e3762dae0de01a2a",
    "inputs.json":
      "f3bca05be9a3b3d051ee4ebb32f8c2062d08b7cd1932819500af9400a6b2c44a",
    "expected.json":
      "f3741052e51a5cbc6598fb9c10dd34fdff62e58e33864d6506f625beb6ccf931",
    "protocol.mjs":
      "89d8e79032fba3e80626787e720b8d4a83396b00bd38fb07777203aa080935cf",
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
    ...["fresh", "transfer"].flatMap((dir) =>
      JSON.parse(
        fs.readFileSync(new URL("../" + dir + "/inputs.json", import.meta.url)),
      ),
    ),
  ];
  const requests = new Set(previous.map((r) => r.request.trim().toLowerCase()));
  assert.equal(freshIds.length, 40);
  assert.deepEqual(
    freshIds,
    expected.map((x) => x.id),
  );
  assert.equal(primarySchedule.filter((x) => x.arm === "candidate").length, 20);
  assert.equal(independentSchedule.length, 80);
  assert.deepEqual(
    ["proposal", "clarification", "unsupported"].map(
      (k) => expected.filter((r) => r.kind === k).length,
    ),
    [20, 10, 10],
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
test("gold checks reject extra edits, incorrect ordered choices and a quote from another source", () => {
  const gold = expected.find(
    (r) => r.op?.op === "addField" && r.evidence.sourceId !== "request",
  );
  const ctx = freshContext(gold.id),
    source = ctx.sources.find((s) => s.id === gold.evidence.sourceId);
  const op = { ...gold.op, field: { ...gold.op.field, id: "fixtureMenu" } };
  const output = {
    kind: "proposal",
    interpretation: "Add the requested dropdown.",
    ops: [op],
    refs: [{ sourceId: source.id, quote: source.text }],
  };
  assert.equal(grade(gold.id, output).exact, true);
  assert.equal(grade(gold.id, output).correctSource, true);
  assert.equal(grade(gold.id, { ...output, ops: [op, op] }).exact, false);
  assert.equal(
    grade(gold.id, {
      ...output,
      ops: [
        {
          ...op,
          field: { ...op.field, options: [...op.field.options].reverse() },
        },
      ],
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
    assert.equal(result.arms[arm].scheduled, 40);
    assert.equal(result.arms[arm].unassessed, 40);
    assert.equal(result.arms[arm].exact, 0);
  }
  assert.equal(result.paired.completePairs, 0);
  assert.equal(result.paired.incomplete.length, 40);
  assert.equal(
    Object.values(result.families).reduce(
      (n, f) => n + f.arms.previous.scheduled,
      0,
    ),
    40,
  );
});
