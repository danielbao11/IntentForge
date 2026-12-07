import assert from "node:assert/strict";
import test from "node:test";
import { readBindingReply } from "../worker/model-reply.ts";
import { interpret } from "../server/ai.ts";
import { freshContext } from "../eval/price-grounding-reserve/protocol.mjs";

test("the binding keeps the HTTP failure class and discards the provider error body", async () => {
  for (const status of [400, 403, 429, 503]) {
    const failure = new Response("fictional private source text", { status });
    await assert.rejects(
      readBindingReply(failure),
      (e: Error & { status: number }) => {
        assert.equal(e.status, status);
        assert.equal(e.message, "Workers AI request failed.");
        assert.equal(failure.bodyUsed, true);
        return true;
      },
    );
  }
});

test("successful raw binding replies preserve the same output and usage as the JSON binding", async () => {
  const reply = {
    response: { ask: "Which price?" },
    usage: { prompt_tokens: 432, completion_tokens: 16 },
  };
  assert.deepEqual(await readBindingReply(Response.json(reply)), reply);
});

test("a Workers AI 429 distinguishes exhausted Free allocation from unavailable capacity with one debit", async () => {
  for (const [envelope, reason, code] of [
    [{ internalCode: 4006 }, "free_allocation_exhausted", 4006],
    [{ errors: [{ code: 3036 }] }, "free_allocation_exhausted", 3036],
    [{ errors: [{ code: 3040 }] }, "capacity_limited", 3040],
    [{ message: "4006", internalCode: 1234 }, "rate_limited", undefined],
    [{ internalCode: "3036" }, "rate_limited", undefined],
    [{ internalCode: 4006, pad: "x".repeat(9000) }, "rate_limited", undefined],
  ] as const) {
    let debits = 0;
    const result = await interpret(
      {
        model: "fixture:provider",
        supportsReadbacks: true,
        async reserve() {
          debits++;
        },
        async run() {
          await readBindingReply(
            Response.json(
              { ...envelope, description: "private debug marker" },
              { status: 429 },
            ),
          );
          throw Error("Expected an HTTP failure");
        },
      },
      "room",
      "author",
      freshContext("gr020"),
    );
    assert.equal(result.output, null);
    assert.equal(result.code, "provider_error");
    assert.deepEqual([debits, result.attempts.length], [1, 1]);
    assert.equal(result.attempts[0].reason, reason);
    assert.equal(result.attempts[0].providerCode, code);
    assert(!JSON.stringify(result).includes("private debug marker"));
    if (code === 4006)
      assert.match(
        result.reason ?? "",
        /free inference allocation is exhausted/,
      );
  }
});
