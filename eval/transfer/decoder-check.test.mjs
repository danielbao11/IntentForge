import assert from "node:assert/strict";
import { test } from "node:test";
import { freshContext, revisions } from "./protocol.mjs";
import { decoderCheck } from "./decoder-check.mjs";
import { sha } from "./score.mjs";
import { bindingInput } from "../../worker/model-input.ts";
import { frozenModel, settings } from "../language-context.mjs";

test("the offline paired-decoder count excludes a changed prompt and a missing repair", async () => {
  const id = "t01",
    arm = "previous",
    time = 1800000000000,
    ctx = freshContext(id);
  const out = {
    kind: "proposal",
    interpretation: "Synthetic test.",
    ops: [{ op: "set", target: "freePlaces", value: 17 }],
    refs: [{ sourceId: "request-" + id, quote: ctx.request }],
  };
  const t = {
    id,
    arm,
    promptRevision: revisions[arm],
    settings,
    model: frozenModel,
    contextSha256: sha(ctx),
    output: null,
    code: "invalid_model_output",
    attempts: [{ time, latencyMs: 1, outcome: "invalid", usage: {} }],
    physical: [
      {
        id: 1,
        physicalIndex: 1,
        inputSha256: sha(bindingInput("test", "body")),
        receivedAt: new Date(time).toISOString(),
        rawText: "unparseable",
        usage: {},
      },
    ],
  };
  const injected =
    (mode) => async (provider, _room, _actor, _ctx, revision) => {
      const revised = revision === revisions.candidate;
      await provider.reserve();
      const returned = await provider.run(
        mode === "changed" && revised ? "other" : "test",
        "body",
      );
      assert.equal(returned.text, "unparseable");
      if (mode === "repair" && revised) {
        await assert.rejects(() => provider.reserve());
        return { output: null, code: "quota_exhausted" };
      }
      return revised
        ? { output: out }
        : { output: null, code: "invalid_model_output" };
    };
  const a = await decoderCheck([t], injected("same"));
  assert.equal(a.newPhysicalCalls, 0);
  assert.equal(a.summary[0].assessed, 1);
  assert.equal(a.summary[0].candidateOnly, 1);
  assert.equal(a.summary[0].missingSlot, 11);
  assert.equal(a.summary[1].missingSlot, 12);
  const b = await decoderCheck([t], injected("changed"));
  assert.equal(b.summary[0].differentPrompt, 1);
  assert.equal(b.summary[0].assessed, 0);
  const c = await decoderCheck([t], injected("repair"));
  assert.equal(c.summary[0].unobservedRepair, 1);
  assert.equal(c.summary[0].assessed, 0);
});
