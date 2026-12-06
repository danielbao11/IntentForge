import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { frozenBudgetPolicy } from "../worker/frozen-budget.ts";
import { reserveAttempt } from "../server/store.ts";
import { createLocalStore } from "../server/local-store.ts";
import { allCases, arms, settings } from "../eval/language-context.mjs";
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

test("pinned and full schedules retrieve all original receipts from an empty ledger without inference", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "intentforge-eval-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = join(dir, "trials.ndjson");
  const ledger = createLocalStore();
  t.after(() => ledger.close());
  const archive = new URL(
    "../eval/results/hosted-language-2026-12-02.ndjson",
    import.meta.url,
  );
  const original = await readFile(archive, "utf8");
  assert.equal(
    createHash("sha256").update(original).digest("hex"),
    "6b19fba904db55a34c617733b1e048c6bf5d798e7551b755cdae83cd5a58d090",
  );
  let charges = 0;
  const provider = {
    model,
    settings,
    async reserve() {
      charges++;
      throw Error("Unexpected reservation");
    },
    async run() {
      throw Error("Unexpected model call");
    },
  };
  const service = {
    fetch: (url: string, init?: RequestInit) =>
      frozenEvaluation(new Request(url, init), provider, ledger),
  };
  await assert.rejects(collectFrozenTrials(service, archive), /Use a copy/);
  const combinedArchive = new URL(
    "../eval/results/hosted-language-through-2026-12-05.ndjson",
    import.meta.url,
  );
  await assert.rejects(
    collectFrozenTrials(service, combinedArchive, { full: true }),
    /Use a copy/,
  );
  assert.deepEqual(await collectFrozenTrials(service, output), {
    completedRows: 4,
    stopped: null,
  });
  assert.equal(await readFile(output, "utf8"), original);
  for (const t of original
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))) {
    const r = await service.fetch("https://private.internal/full/receipt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: t.id, arm: t.arm }),
    });
    assert.deepEqual(await r.json(), t);
  }
  assert.equal(charges, 0);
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
          budgetPolicy: frozenBudgetPolicy(),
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

test("the full frozen schedule reuses four archived rows and spans daily caps on one durable budget", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "intentforge-full-eval-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dbFile = join(dir, "authority.sqlite");
  let ledger = createLocalStore(dbFile);
  t.after(() => ledger.close());
  const archive = new URL(
    "../eval/results/hosted-language-2026-12-02.ndjson",
    import.meta.url,
  );
  const file = join(dir, "results.ndjson");
  await copyFile(archive, file);
  const seen = new Set<string>();
  const accounts = new Set<string>();
  let time = Date.UTC(2026, 0, 1);
  let charges = 0;
  const provider = {
    model,
    settings,
    async reserve(room: string, actor: string) {
      accounts.add(room + "/" + actor);
      reserveAttempt(ledger, room, actor, 200, time);
      charges++;
    },
    async run(system: string, body: string) {
      assert.equal(
        createHash("sha256").update(system).digest("hex"),
        "e061cd297528793d4ff32abc7b3e0217e481fb1c749d5880bbfbdf176457c7c3",
      );
      const ctx = JSON.parse(body);
      assert.ok(
        !Object.hasOwn(ctx, "expected") && !Object.hasOwn(ctx, "family"),
      );
      const key =
        ctx.requestId +
        "/" +
        (ctx.sources.length === 1 ? "request-only" : "shared-brief");
      assert.ok(!seen.has(key));
      seen.add(key);
      return {
        text: JSON.stringify({
          kind: "clarification",
          question: "Which quantity?",
          choices: [],
        }),
      };
    },
  };
  const service = {
    fetch: (url: string, init?: RequestInit) =>
      frozenEvaluation(new Request(url, init), provider, ledger),
  };
  const plan = await (
    await service.fetch("https://private.internal/full/plan")
  ).json();
  assert.deepEqual(plan.allCases, allCases);
  assert.deepEqual(plan.arms, arms);
  assert.equal(plan.allCases.length, 28);
  assert.equal(plan.durableReceipts, true);
  for (let day = 1; day <= 13; day++) {
    const r = await collectFrozenTrials(service, file, { full: true });
    assert.equal(charges, 4 * day);
    assert.equal(r.completedRows, 4 + 4 * day);
    assert.equal(r.stopped, day < 13 ? "quota_exhausted" : null);
    ledger.close();
    ledger = createLocalStore(dbFile);
    time += 86400000;
  }
  assert.deepEqual([...accounts], ["frozen-language-v1/evaluation-operator"]);
  assert.equal(seen.size, 52);
  assert.ok(
    !seen.has("hold-06/shared-brief") && !seen.has("hold-10/request-only"),
  );
  assert.ok(
    (await readFile(file, "utf8")).startsWith(await readFile(archive, "utf8")),
  );
  // A new operator directory after reopening the authority hydrates identical
  // observations. Neither a UTC reset nor a missing local journal can repeat an arm.
  const another = join(dir, "recovered.ndjson");

  assert.deepEqual(
    await collectFrozenTrials(service, another, { full: true }),
    { completedRows: 56, stopped: null },
  );
  assert.deepEqual(
    (await readFile(file, "utf8")).trim().split("\n").sort(),
    (await readFile(another, "utf8")).trim().split("\n").sort(),
  );
  assert.equal(charges, 52);
});

test("a concurrent or repeated frozen trial keeps one provider attempt and its original receipt", async (t) => {
  const ledger = createLocalStore();
  t.after(() => ledger.close());
  const body = { id: "dev-03", arm: "shared-brief" };
  const send = (path: string, contents: unknown = body) =>
    new Request("https://private.internal/full/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(contents),
    });
  let entered!: () => void, release!: () => void;
  const running = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const latch = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reservations = 0;
  const provider = {
    model,
    settings,
    async reserve() {
      reservations++;
    },
    async run() {
      entered();
      await latch;
      throw new Error("fixture timeout");
    },
  };
  for (const invalid of [
    { ...body, id: "hold-999" },
    { ...body, room: "another" },
    { ...body, request: "arbitrary text" },
    { ...body, arm: "custom" },
  ]) {
    assert.equal(
      (await frozenEvaluation(send("trial", invalid), provider, ledger)).status,
      422,
    );
  }
  assert.equal(
    (await frozenEvaluation(send("receipt"), provider, ledger)).status,
    404,
  );
  const original = frozenEvaluation(send("trial"), provider, ledger);
  await running;
  assert.equal(
    (await frozenEvaluation(send("trial"), provider, ledger)).status,
    409,
  );
  assert.equal(
    (await frozenEvaluation(send("receipt"), provider, ledger)).status,
    409,
  );
  release();
  const stored = await (await original).json();
  assert.equal(stored.code, "provider_error");
  assert.equal(stored.attempts.length, 1);
  assert.deepEqual(
    await (await frozenEvaluation(send("receipt"), provider, ledger)).json(),
    stored,
  );
  assert.deepEqual(
    await (await frozenEvaluation(send("trial"), provider, ledger)).json(),
    stored,
  );
  assert.equal(reservations, 1);
});
