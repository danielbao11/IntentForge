import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { interpret } from "../../server/ai.ts";
import { checkBindingInput, bindingInput } from "../../worker/model-input.ts";
import { frozenModel } from "../language-context.mjs";
import { sha } from "../transfer/score.mjs";
import { citesAmount } from "../pricing/score.mjs";
import expected from "./expected.json" with { type: "json" };
import {
  freshIds,
  revisions,
  primarySchedule,
  room,
  freshContext,
} from "./protocol.mjs";
import { grade, analyze, decode } from "./score.mjs";
import { priorUsage } from "./collect.mjs";

test("pre-collection corpus, gold, design and scheduling protocol are unchanged", () => {
  const pinned = {
    "DESIGN.md":
      "cac0c07e4e1326d7bc429ef4a531b937a02dc3595ff2f218b80dbd172bddcf83",
    "inputs.json":
      "b7046094a243589ccb1feba89edf3c10817931958d5020d5f127ef46f167405d",
    "expected.json":
      "bf32cf780362ba7b41350aec2eae254f9f831848ef4caab5392c46ceacb328dc",
    "protocol.mjs":
      "75bef40302e5fcf61f0df049a3f94ed09cff63e388e4f9798833ceaef66c6a59",
  };
  for (const [path, digest] of Object.entries(pinned)) {
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL(path, import.meta.url)))
        .digest("hex"),
      digest,
      path,
    );
  }
});

test("frozen origins, target passages and expected prices are present in the bounded v13 messages", async () => {
  assert.deepEqual(
    freshIds,
    expected.map((r) => r.id),
  );
  assert.equal(new Set(freshIds).size, 108);
  assert.equal(primarySchedule.filter((x) => x.arm === "previous").length, 54);
  assert.deepEqual(
    ["proposal", "clarification", "unsupported"].map(
      (kind) => expected.filter((x) => x.kind === kind).length,
    ),
    [72, 18, 18],
  );
  for (const row of expected) {
    const context = freshContext(row.id);
    let visible = false;
    await interpret(
      {
        model: frozenModel,
        supportsReadbacks: true,
        checkInput(system, body) {
          checkBindingInput(system, body);
          const input = JSON.parse(body);
          if (row.evidence) {
            const id =
              row.evidence.sourceId === "request"
                ? "request-" + row.id
                : row.evidence.sourceId;
            const texts = [
              ...Object.values(input.passages ?? {})
                .filter((a) => a[0] === id)
                .map((a) => a[2]),
              ...(input.sources ?? [])
                .filter((s) => s.id === id)
                .map((s) => s.text),
              ...(id === "request-" + row.id ? [input.request] : []),
            ].filter(Boolean);
            assert(
              texts.some((text) =>
                row.evidence.terms.every((amount) =>
                  citesAmount(text, text, amount),
                ),
              ),
              "A designated price never reached the provider on " + row.id,
            );
          }
          visible = true;
        },
        async reserve() {
          throw Error("Offline preflight.");
        },
        async run() {
          assert.fail("Unexpected dispatch.");
        },
      },
      room,
      "study-operator",
      context,
      revisions.previous,
    );
    assert(visible, row.id);
  }
});
test("scheduled denominators survive a partial study and the paired analysis rejects mismatched inputs", async () => {
  const meta = {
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
  };
  const result = await analyze([], meta);
  assert.equal(result.arms.candidate.unassessed, 108);
  assert.equal(result.arms.previous.requestedProposals, 72);
  assert.equal(result.actionablePaired.incomplete.length, 72);
  meta.inputAudit[0].candidate = "b".repeat(64);
  await assert.rejects(analyze([], meta));
});
test("validating a partial dollar citation or an additional operation cannot earn the primary endpoint", () => {
  const g = expected.find(
    (e) => e.evidence && e.evidence.sourceId !== "request",
  );
  const ctx = freshContext(g.id),
    s = ctx.sources.find((x) => x.id === g.evidence.sourceId);
  const op = {
    kind: "proposal",
    interpretation: "Set the new ticket price.",
    ops: [g.op],
    refs: [{ sourceId: s.id, quote: s.text }],
  };
  assert(grade(g.id, op).exact && grade(g.id, op).correctSource);
  assert.equal(grade(g.id, { ...op, ops: [g.op, g.op] }).exact, false);
  assert.equal(
    grade(g.id, {
      ...op,
      refs: [{ sourceId: s.id, quote: g.evidence.terms[0].slice(0, -1) }],
    }).correctSource,
    false,
  );
});
test("a new repair during baseline replay cannot spend or acquire invented evidence", async () => {
  const r = {
    ...primarySchedule[0],
    model: frozenModel,
    physical: [
      { inputSha256: sha(bindingInput("system", "body")), rawText: "{}" },
    ],
  };
  const outcome = await decode(r, "candidate", async (p) => {
    await p.run("system", "body");
    try {
      await p.run("repair", "body");
    } catch {}
    return { output: null };
  });
  assert.equal(outcome.status, "unobserved_repair");
  assert.equal(outcome.exact, undefined);
});
test("carry the previous eight observation streams and the outstanding meter difference exactly once", async () => {
  const check = { checkedAt: "2026-12-06T23:45:00Z", priorAppAttempts: 304 };
  const carry = await priorUsage(check);
  assert.equal(carry.physicalCalls, 304);
  assert.equal(Object.keys(carry.receiptHashes).length, 8);
  assert.equal(carry.anchorUpper, 6116);
  assert(
    carry.tailEstimatedNeurons > 0 &&
      carry.accountUsageProjection >=
        carry.anchorUpper + carry.tailEstimatedNeurons,
  );
  await assert.rejects(priorUsage({ ...check, priorAppAttempts: 303 }));
  const later = await priorUsage({
    checkedAt: "2026-12-07T00:00:05Z",
    priorAppAttempts: 0,
  });
  assert.equal(later.accountUsageProjection, 0);
});
