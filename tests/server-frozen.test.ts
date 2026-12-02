import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { settings } from "../eval/language-context.mjs";
import { frozenEvaluation } from "../worker/frozen-evaluation.ts";
import { collectFrozenTrials } from "../scripts/live-language.mjs";

const model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const request = (body: unknown) =>
  new Request("https://private.internal/trial", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

test("private evaluator permits only pinned synthetic case/arm inputs", async () => {
  for (const body of [
    { id: "hold-11", arm: "request-only" },
    { id: "hold-10", arm: "other" },
    { id: "hold-10", arm: "shared-brief", request: "Other" },
    { id: "hold-06", arm: "request-only", actor: "other" },
  ])
    assert.equal((await frozenEvaluation(request(body))).status, 422);
  assert.equal(
    (await frozenEvaluation(request({ id: "hold-06", arm: "shared-brief" })))
      .status,
    503,
  );
});

test("both arms share the same authority and resume without spending again", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "intentforge-eval-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = join(dir, "trials.ndjson");
  const charges: string[][] = [],
    contexts: any[] = [];
  let budget = 2;
  const provider = {
    model,
    settings,
    async reserve(room: string, actor: string) {
      if (charges.length >= budget) throw Error("Budget unavailable");
      charges.push([room, actor]);
    },
    async run(system: string, raw: string) {
      assert.equal(
        createHash("sha256").update(system).digest("hex"),
        "e061cd297528793d4ff32abc7b3e0217e481fb1c749d5880bbfbdf176457c7c3",
      );
      contexts.push(JSON.parse(raw));
      return {
        text: JSON.stringify({
          kind: "clarification",
          question: "How many?",
          choices: [],
        }),
      };
    },
  };
  const service = {
    fetch: (url: string, init?: RequestInit) =>
      frozenEvaluation(new Request(url, init), provider),
  };
  const first = await collectFrozenTrials(service, output);
  assert.deepEqual(first, { completedRows: 2, stopped: "quota_exhausted" });
  budget = 4;
  assert.deepEqual(await collectFrozenTrials(service, output), {
    completedRows: 4,
    stopped: null,
  });
  assert.deepEqual(await collectFrozenTrials(service, output), {
    completedRows: 4,
    stopped: null,
  });
  assert.equal(
    new Set(charges.map((identity) => JSON.stringify(identity))).size,
    1,
  );
  assert.equal(charges.length, 4);
  assert.deepEqual(
    contexts.map((x) => x.requestId),
    ["hold-06", "hold-06", "hold-10", "hold-10"],
  );
  assert.deepEqual(
    contexts.map((x) => x.sources.length),
    [2, 1, 2, 1],
  );
  assert.ok(
    contexts.every(
      (x) => !Object.hasOwn(x, "expected") && !Object.hasOwn(x, "family"),
    ),
  );
  const rows = (await readFile(output, "utf8"))
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
  assert.equal(rows.length, 4);
  assert.ok(
    rows.every(
      (row) => row.attempts.length === 1 && row.attempts[0].outcome === "valid",
    ),
  );
});

test("ambiguous transport loss leaves a durable claim and prevents redispatch", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "intentforge-eval-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = join(dir, "trials.ndjson");
  let dispatches = 0;
  const service = {
    async fetch(url: string) {
      if (url.endsWith("/plan"))
        return Response.json({
          model,
          pinnedCases: ["hold-06", "hold-10"],
          arms: ["shared-brief", "request-only"],
          settings,
          promptRevision: "workshop-interpreter/2",
        });
      dispatches++;
      throw Error("transport closed");
    },
  };
  await assert.rejects(
    collectFrozenTrials(service, output),
    /transport closed/,
  );
  await assert.rejects(
    collectFrozenTrials(service, output),
    /Unresolved dispatch/,
  );
  assert.equal(dispatches, 1);
});
