import assert from "node:assert/strict";
import test from "node:test";
import { readBindingReply } from "../worker/model-reply.ts";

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
