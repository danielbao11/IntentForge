import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import {
  digest,
  nativeReply,
  readJson,
  rows,
  studyDir,
  withStudy,
} from "./study.mjs";

const withoutTiming = (result) => ({
  ...result,
  attempts: result.attempts.map(({ time, latencyMs, ...rest }) => rest),
});
await withStudy(async ({ identity, schedule, interpret, input }) => {
  const outcomes = rows(studyDir, "outcomes.ndjson"),
    physical = rows(studyDir, "physical-responses.ndjson");
  const run = readJson(studyDir, "run.json");
  const byId = new Map(physical.map((c) => [c.id, c]));
  const used = new Set();
  let shared = 0;
  assert.equal(run.stopped, null);
  assert.equal(run.unresolved, 0);
  assert.equal(run.completed, schedule.length);
  assert.equal(run.physical, byId.size);
  assert.equal(physical.length, byId.size);
  assert(physical.length <= identity.ceiling);
  assert.deepEqual(
    outcomes.map(({ id, arm }) => ({ id, arm })),
    schedule,
  );
  for (const row of outcomes) {
    let checked,
      reserved = false,
      idx = 0;
    const provider = {
      model: identity.model,
      supportsReadbacks: true,
      checkInput(sys, user) {
        checked = input(sys, user);
      },
      async reserve() {
        assert(
          checked &&
            !reserved &&
            idx < row.dispatches.length &&
            idx < identity.perArmCaseMaximum,
        );
        reserved = true;
      },
      async run(sys, user) {
        assert(reserved);
        reserved = false;
        const body = input(sys, user);
        assert.deepEqual(checked, body);
        const d = row.dispatches[idx++],
          c = byId.get(d.physical);
        assert.equal(c.caseId, row.id);
        assert.equal(c.idx, idx);
        assert.equal(digest(JSON.stringify(body)), c.bodyHash);
        assert.equal(d.inputHash, c.bodyHash);
        assert.deepEqual(c.body, body);
        if (d.type === "physical") {
          assert.equal(c.arm, row.arm);
          assert(!used.has(c.id));
          used.add(c.id);
        } else {
          assert.equal(d.type, "matched-replay");
          assert.notEqual(c.arm, row.arm);
          assert(used.has(c.id));
          shared++;
        }
        return nativeReply(c.raw, identity.model);
      },
    };
    const result = await interpret(row, provider);
    assert.equal(idx, row.dispatches.length);
    assert(!reserved);
    assert.deepEqual(
      withoutTiming(result),
      withoutTiming(row.result),
      row.id + "/" + row.arm,
    );
  }
  assert.equal(used.size, physical.length);
  assert.equal(shared, run.matchedReplays);
  assert.equal(
    outcomes.filter((x) => x.dispatches.length === 0).length,
    run.zeroAttemptOutcomes,
  );
  console.log(
    `${outcomes.length} exact interpreter outcomes replayed from ${physical.length} original local calls with ${shared} byte-identical cross-arm reuses.`,
  );
});
execFileSync("python3", [join(studyDir, "grade.py"), "--verify"], {
  stdio: "inherit",
});
