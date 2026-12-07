import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chooseOrigin } from "./protocol.mjs";
import { priorUsage, requireClearProvider } from "./budget.mjs";
import { localJournal } from "./local-journal.mjs";
import { fixtureReply } from "./offline.mjs";
test("physical origin is selected by need; different inputs cannot be shared", () => {
  const hash = "a".repeat(64),
    present = { inputHash: hash },
    absent = { inputHash: null };
  for (const arm of ["previous", "candidate"]) {
    assert.equal(
      chooseOrigin(arm, { previous: present, candidate: present }),
      arm,
    );
    assert.equal(
      chooseOrigin(arm, { previous: absent, candidate: absent }),
      arm,
    );
    assert.equal(
      chooseOrigin(arm, { previous: absent, candidate: present }),
      "candidate",
    );
    assert.equal(
      chooseOrigin(arm, { previous: present, candidate: absent }),
      "previous",
    );
  }
  assert.throws(() =>
    chooseOrigin("previous", {
      previous: present,
      candidate: { inputHash: "b".repeat(64) },
    }),
  );
});
test("account carry includes 172 preceding calls, including three failed hosted attempts", async () => {
  const check = {
    checkedAt: "2026-12-07T06:20:00.000Z",
    priorAppAttempts: 172,
  };
  const x = await priorUsage(check);
  assert.equal(x.physicalCalls, 172);
  assert.equal(x.accountUsageProjection, 3774);
  await assert.rejects(priorUsage({ ...check, priorAppAttempts: 169 }));
  const extra = await priorUsage({
    ...check,
    priorAppAttempts: 173,
    additionalKnownAttempts: 1,
  });
  assert.equal(extra.accountUsageProjection, 3974);
  const reset = await priorUsage({
    checkedAt: "2026-12-08T00:10:00Z",
    priorAppAttempts: 0,
  });
  assert.equal(reset.accountUsageProjection, 0);
  assert.throws(() => requireClearProvider({ ...check, plan: "Workers Free" }));
  assert.throws(() =>
    requireClearProvider({
      ...check,
      plan: "Workers Free",
      recovery: {
        at: "2026-12-07T04:59:59Z",
        basis: "provider-confirmed-recovery",
        evidence: "Observed working binding",
      },
    }),
  );
});
test("a skipped model slot and a crashed in-flight reservation survive restart", () => {
  const dir = mkdtempSync(join(tmpdir(), "intentforge-local-pricing-"));
  const path = join(dir, "run.db"),
    identity = { control: "fixture" };
  try {
    let j = localJournal(path, identity);
    assert.equal(j.claim("first"), null);
    j.finish("first", { attempts: [] });
    assert.equal(j.claim("second"), null);
    j.reserve("second", 1);
    j.close();
    j = localJournal(path, identity);
    assert.deepEqual(j.claim("first"), { attempts: [] });
    assert.throws(() => j.claim("second"), /Unresolved/);
    assert.deepEqual(j.budget(), { physicalDebits: 1, unresolvedSlots: 1 });
    j.close();
    assert.throws(() => localJournal(path, { control: "different" }));
  } finally {
    rmSync(dir, { recursive: true });
  }
});
test("the public synthetic provider follows only visible passages in their original order", () => {
  const body = (passages) => JSON.stringify({ passages });
  const v = {
    P1: ["brief", 1, "$25"],
    P2: ["red", 3, "Paper $9 and seats $17"],
    P3: ["request-a", 1, "Use the rate in the sheet."],
  };
  assert.deepEqual(fixtureReply(body(v)), { edits: [["price", "$9", "P2"]] });
  v.P3[2] = "I had $12. Today put $16.42.";
  assert.deepEqual(fixtureReply(body(v)), {
    edits: [["price", "$16.42", "P3"]],
  });
});
