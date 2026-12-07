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
      "1399ec945703542b1f148d5801f41f30a8575fad35acd3a73f94d3d290ae4105",
    "inputs.json":
      "28c6390459e8974367a0bfd540d6f22088b0ec3480a4f7fb2ffa7f34a94e4f58",
    "expected.json":
      "4be9a04c0365d00f1f053ea995ec051fc65d9485df1a7a0066c4ab09f46eec35",
    "protocol.mjs":
      "709a50502421058b6da6162b35cc6fe37b5ca3f238d72316490ba928c2cf2ef3",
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

test("frozen origins, target passages and expected prices are present in the bounded v14 messages", async () => {
  assert.deepEqual(
    freshIds,
    expected.map((r) => r.id),
  );
  assert.equal(new Set(freshIds).size, 120);
  assert.equal(primarySchedule.filter((x) => x.arm === "previous").length, 60);
  assert.deepEqual(
    ["proposal", "clarification", "unsupported"].map(
      (kind) => expected.filter((x) => x.kind === kind).length,
    ),
    [80, 20, 20],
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
  assert.equal(result.arms.candidate.unassessed, 120);
  assert.equal(result.arms.previous.requestedProposals, 80);
  assert.equal(result.actionablePaired.incomplete.length, 80);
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
test("the new UTC day clears earlier reservations but retains the archive identities", async () => {
  const sameDay = await priorUsage({
    checkedAt: "2026-12-06T23:00:00Z",
    priorAppAttempts: 412,
  });
  assert.equal(sameDay.physicalCalls, 412);
  const next = { checkedAt: "2026-12-07T00:05:00Z", priorAppAttempts: 0 };
  const carry = await priorUsage(next);
  assert.equal(carry.physicalCalls, 0);
  assert.equal(carry.accountUsageProjection, 0);
  assert.equal(Object.keys(carry.receiptHashes).length, 9);
  await assert.rejects(priorUsage({ ...next, priorAppAttempts: 412 }));
});
