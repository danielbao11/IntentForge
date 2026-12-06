import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "node:test";
import { fileURLToPath } from "node:url";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi, observationPrefix } from "../tests/authority-client.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (name) => readFileSync(join(root, name));
const digest = (name) => createHash("sha256").update(read(name)).digest("hex");
const protocolFile = "eval/cases/approval-systems-v1.json";
const protocol = JSON.parse(read(protocolFile));
const protocolHash =
  "efcb1189297a5f62bddeea25569da16df3ff257cae8077fa2c69726ce45e48ec";
assert.equal(
  digest(protocolFile),
  protocolHash,
  "The frozen systems protocol changed.",
);

async function approvalTrial(trial, observed) {
  const store = createLocalStore();
  try {
    const api = createApi(createApp(store));
    const post = async (route, payload, session) => {
      observed.requestsAttempted++;
      const response = await api(route, payload, session);
      observed.responsesReceived++;
      return response;
    };
    const room = await post("/api/rooms", {});
    assert.equal(room.status, 201);
    const session = room.body;
    const call = (route, payload) =>
      post("/api/rooms/" + session.roomId + "/" + route, payload, session);
    const ok = async (route, payload) => {
      const response = await call(route, payload);
      assert.equal(
        response.status,
        200,
        route + " returned " + response.status,
      );
      return response.body;
    };
    const initial = await ok("preview", protocol.selection);
    observed.reviewedBalanceCents = initial.witness.balanceCents;
    const binding = {
      candidateHash: initial.candidateHash,
      evidenceHash: initial.evidenceHash,
    };
    const approval = await ok("approve", { ...protocol.selection, ...binding });
    for (const tier of ["paid", "free"]) {
      for (let i = 0; i < trial[tier]; i++) {
        const saved = await ok("register", {
          name: "Fictional " + tier + " attendee " + (i + 1),
          ticketTier: tier,
          head: 1,
          quotedPriceCents: tier === "paid" ? 2500 : 0,
          answers: {},
        });
        assert.equal(saved.registration.status, "confirmed");
      }
    }
    const current = await ok("preview", protocol.selection);
    const fresh = current.ok;
    const candidateMatch = binding.candidateHash === current.candidateHash;
    const evidenceMatch = binding.evidenceHash === current.evidenceHash;
    // Evaluate both predicates on the *same* two server observations. The
    // production handler is then called with its real, single-use approval.
    // Neither experimental predicate can authorize a live mutation.
    observed.candidateOnly = {
      identityMatches: candidateMatch,
      permitsAfterFreshRules: candidateMatch && fresh,
    };
    observed.exact = {
      identityMatches: candidateMatch && evidenceMatch,
      permitsAfterFreshRules: candidateMatch && evidenceMatch && fresh,
    };
    observed.freshRulesPass = fresh;
    observed.currentBalanceCents = current.witness.balanceCents;
    const applied = await call("apply", {
      ...binding,
      approvalId: approval.approvalId,
    });
    observed.applyStatus = applied.status;
    observed.applyCode = applied.body.error?.code ?? null;
    const state = await ok("state");
    observed.finalHead = state.head;
    observed.records = state.registrations.map(
      ({ ticketTier, quotedPriceCents }) => ({
        ticketTier,
        quotedPriceCents,
      }),
    );
    // Independently price all 28 paid seats, with booked seats at the
    // original quote. There are no further changes to revenue for a free seat.
    const ledger = Array(28).fill(2700);
    ledger.fill(2500, 0, trial.paid);
    observed.oracleBalanceCents =
      ledger.reduce((sum, amount) => sum + amount, 0) - 75000;
    assert.equal(observed.reviewedBalanceCents, protocol.expectedInitialCents);
    assert.equal(observed.oracleBalanceCents, trial.expectedCents);
    assert.equal(observed.currentBalanceCents, trial.expectedCents);
    assert.equal(fresh, trial.expectedCents >= 0);
    assert.equal(candidateMatch, true);
    assert.equal(evidenceMatch, trial.expectPriorApproval);
    assert.equal(observed.applyStatus, trial.expectPriorApproval ? 200 : 409);
    assert.equal(
      observed.applyCode,
      trial.expectPriorApproval ? null : "stale_evidence",
    );
    assert.equal(observed.exact.permitsAfterFreshRules, applied.status === 200);
    assert.equal(state.head, trial.expectPriorApproval ? 2 : 1);
    assert.equal(state.revisions.length, state.head);
    assert.deepEqual(observed.records, [
      ...Array(trial.paid).fill({ ticketTier: "paid", quotedPriceCents: 2500 }),
      ...Array(trial.free).fill({ ticketTier: "free", quotedPriceCents: 0 }),
    ]);
  } finally {
    store.close();
  }
}

async function integrationTrials() {
  const rows = protocol.integrationTests.map((test) => ({
    ...test,
    attempted: false,
    status: "unrun",
  }));
  const byName = new Map(rows.map((r) => [r.name, r]));
  const suiteErrors = [];
  const stream = run({
    files: [...new Set(rows.map((r) => join(root, r.file)))],
    testNamePatterns: rows.map((r) => r.name),
    concurrency: 1,
  });
  for await (const { type, data } of stream) {
    if (
      type === "test:diagnostic" &&
      data.message.startsWith(observationPrefix)
    ) {
      const { caseId, values } = JSON.parse(
        data.message.slice(observationPrefix.length),
      );
      const trial = rows.find((r) => r.id === caseId);
      if (trial) trial.observations = { ...trial.observations, ...values };
      continue;
    }
    const row = byName.get(data.name);
    if (!row) {
      if (type === "test:fail")
        suiteErrors.push(data.name + ": " + data.details.error?.message);
      continue;
    }
    if (type === "test:start") row.attempted = true;
    if (type !== "test:pass" && type !== "test:fail") continue;
    row.attempted = !data.skip;
    row.status = data.skip ? "skipped" : type === "test:pass" ? "pass" : "fail";
    row.durationMs = data.details.duration_ms;
    if (type === "test:fail")
      row.failure =
        data.details.error?.cause?.message ?? data.details.error?.message;
  }
  for (const row of rows)
    if (row.status === "pass" && !row.observations)
      suiteErrors.push("Missing test observations for " + row.id);
  return { rows, suiteErrors };
}

function counts(rows) {
  return {
    planned: rows.length,
    attempted: rows.filter((r) => r.attempted).length,
    completed: rows.filter((r) => ["pass", "fail"].includes(r.status)).length,
    passed: rows.filter((r) => r.status === "pass").length,
  };
}
const approvalRows = [];
for (const trial of protocol.cases) {
  const row = {
    ...trial,
    attempted: true,
    requestsAttempted: 0,
    responsesReceived: 0,
  };
  const start = performance.now();
  try {
    await approvalTrial(trial, row);
    row.status = "pass";
  } catch (error) {
    row.status = "fail";
    row.failure = error.message;
  }
  row.durationMs = Number((performance.now() - start).toFixed(3));
  approvalRows.push(row);
}
const { rows: systemRows, suiteErrors } = await integrationTrials();
const sources = [
  protocolFile,
  "eval/approval-systems.mjs",
  "tests/authority-client.ts",
  "tests/sqlite-race.ts",
  "web/src/types.ts",
  "package.json",
  "package-lock.json",
  ...new Set(systemRows.map((r) => r.file)),
  ...["server", "packages/semantic-engine"].flatMap((dir) =>
    readdirSync(join(root, dir))
      .filter((f) => f.endsWith(".ts"))
      .map((f) => dir + "/" + f),
  ),
];
const report = {
  schema: "intentforge-approval-systems/v1",
  synthetic: true,
  command: "node eval/approval-systems.mjs",
  node: process.version,
  sqlite: process.versions.sqlite,
  platform: process.platform,
  architecture: process.arch,
  measuredAtUtc: new Date().toISOString(),
  protocolHash,
  sourceFiles: Object.fromEntries(sources.sort().map((f) => [f, digest(f)])),
  comparison: protocol.intervention,
  execution:
    "In-process Fetch and SQLite for approvals. Independent worker threads and file-backed SQLite WAL for writer races. One fresh room per approval trial. No remote services.",
  approval: { counts: counts(approvalRows), rows: approvalRows },
  integration: { counts: counts(systemRows), rows: systemRows, suiteErrors },
};
const output = JSON.stringify(report, null, 2) + "\n";
if (process.argv[2]) writeFileSync(process.argv[2], output);
else process.stdout.write(output);
if (
  approvalRows.some((r) => r.status !== "pass") ||
  systemRows.some((r) => r.status !== "pass") ||
  suiteErrors.length
)
  process.exitCode = 1;
