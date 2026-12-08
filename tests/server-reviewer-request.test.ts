import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import * as interpreter from "../server/ai.ts";

const cli = fileURLToPath(
  new URL("../scripts/review-request.mjs", import.meta.url),
);
const exec = promisify(execFile);
async function run(...args) {
  try {
    const { stdout } = await exec(process.execPath, [cli, ...args]);
    return { code: 0, result: JSON.parse(stdout) };
  } catch (e) {
    return {
      code: e.code,
      ...(e.stdout ? { result: JSON.parse(e.stdout) } : {}),
      error: e.stderr,
    };
  }
}

test("a reviewer can type a new expense, inspect its quote and preview, and leave the accepted budget intact", async () => {
  const request = "Set the planned workshop expense to $681.25.";
  const { code, result: r } = await run(request);
  assert.equal(code, 0);
  assert.equal(r.status, "pending");
  assert.equal(r.method, "explicit directive");
  assert.equal(r.contributor.role, "owner");
  assert.equal(r.basedOnRevision, r.accepted.head);
  assert.deepEqual(r.modelAttempts, []);
  assert.deepEqual(r.source, { title: "Workshop brief", version: 1 });
  assert.deepEqual(r.ops, [
    { op: "set", target: "expenseCents", value: 68125 },
  ]);
  assert.deepEqual(r.citations, [
    { source: "Original request", version: 1, quote: request },
  ]);
  assert.equal(r.preview.balanceCents, 11875);
  assert.equal(r.accepted.expenseCents, 65000);
  assert.equal(r.accepted.unchanged, true);
  assert.equal(r.accepted.head, 1);
});

test("no configured model honestly reports an unavailable interpretation; external URLs are refused", async () => {
  const { code, result: r } = await run(
    "--note",
    "The steward asked us to review the request.",
    "Some attendees cannot afford a ticket. Could we hold 10 free places for them?",
  );
  assert.equal(code, 1);
  assert.equal(r.error, "ai_unavailable");
  assert.deepEqual(r.source, { title: "Reviewer note", version: 1 });
  assert.deepEqual(r.modelAttempts, []);
  assert.equal(r.accepted.freePlaces, 8);
  const rejected = await run(
    "--local-model-port",
    "https://example.invalid",
    "Set the workshop capacity to 43.",
  );
  assert.equal(rejected.code, 1);
  assert.match(rejected.error, /Only 127.0.0.1/);
});

test("an identified loopback test double can request clarification without applying a change or following redirects", async (t) => {
  let numberOfPosts = 0;
  let redirect = false;
  const alias = "synthetic-test-double";
  const stub = createServer(async (req, res) => {
    const json = (obj) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(obj));
    };
    if (req.method === "GET" && req.url === "/v1/models")
      return json({ data: [{ id: alias }] });
    assert.equal(req.method, "POST");
    assert.equal(req.url, "/v1/chat/completions");
    numberOfPosts++;
    let body = "";
    for await (const part of req) body += part;
    const input = JSON.parse(body);
    assert.equal(input.max_tokens, 512);
    assert.equal(input.model, alias);
    if (redirect) {
      res.writeHead(307, {
        Location: "http://127.0.0.1:" + stub.address().port + "/unexpected",
      });
      res.end();
      return;
    }
    json({
      model: alias,
      choices: [
        {
          message: {
            content: JSON.stringify({
              ask: "Which registration field should change?",
            }),
          },
        },
      ],
    });
  });
  stub.listen(0, "127.0.0.1");
  await once(stub, "listening");
  t.after(() => new Promise((resolve) => stub.close(resolve)));
  const args = [
    "--local-model-port",
    String(stub.address().port),
    "Some attendees cannot afford a ticket. Could we hold 10 free places for them?",
  ];
  const { code, result: r } = await run(...args);
  assert.equal(code, 0);
  assert.equal(r.status, "clarification");
  assert.equal(r.modelReportedByLocalServer, alias);
  assert.equal(r.modelAttempts.length, 1);
  assert.equal(r.method, "Local loopback model attempted");
  assert.equal(r.accepted.unchanged, true);
  redirect = true;
  const failed = await run(...args);
  assert.equal(failed.code, 1);
  assert.equal(failed.result.status, "error");
  assert.equal(failed.result.modelAttempts[0].outcome, "provider_error");
  assert.equal(failed.result.accepted.unchanged, true);
  assert.equal(numberOfPosts, 2);
});

test("the opt-in candidate revision is actually recorded by the room or refused when absent", async () => {
  const { code, result, error } = await run(
    "--revision",
    "23",
    "Reserve 10 free places for this workshop.",
  );
  if (Object.values(interpreter).includes("workshop-interpreter/23")) {
    assert.equal(code, 0);
    assert.equal(result.revision, "workshop-interpreter/23");
    assert.equal(result.status, "pending");
    assert.equal(result.accepted.unchanged, true);
  } else {
    assert.equal(code, 1);
    assert.match(error, /does not support/);
    assert.equal(result, undefined);
  }
});

test("a repeated accepted allocation leaves the request open for clarification", async () => {
  const { code, result: r } = await run("Reserve 8 free places.");
  assert.equal(code, 0);
  assert.equal(r.status, "clarification");
  assert.equal(r.interpretationCode, "allocation_already_accepted");
  assert.deepEqual(r.ops, []);
  assert.deepEqual(r.modelAttempts, []);
  assert.equal(r.accepted.unchanged, true);
});
