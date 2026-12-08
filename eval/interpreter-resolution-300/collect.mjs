import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { loopback } from "../price-transfer-17/local.mjs";
import { digest, nativeReply, studyDir, withStudy } from "./study.mjs";

// This collector only accepts a loopback port and an external output directory.
const [output, portArg] = process.argv.slice(2);
assert(
  output && /^\d+$/.test(portArg),
  "Pass an unused output directory and an already running local llama.cpp port.",
);
const dir = resolve(output),
  port = Number(portArg);
assert(relative(resolve(studyDir, "../.."), dir).startsWith(".." + sep));
assert(
  !existsSync(dir),
  "Refusing to overwrite a study ledger or accidentally run an arm twice.",
);
const save = (name, data) =>
  writeFileSync(join(dir, name), data, { flag: "wx", mode: 0o600 });
await withStudy(async ({ identity, schedule, interpret, input }) => {
  assert.deepEqual(
    (await loopback(port, "/v1/models")).data.map((m) => m.id),
    [identity.model],
  );
  mkdirSync(dir, { mode: 0o700, recursive: false });
  const db = new DatabaseSync(join(dir, "ledger.sqlite"));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
    CREATE TABLE calls(id INTEGER PRIMARY KEY, caseId TEXT,arm TEXT,idx INTEGER,body TEXT NOT NULL,bodyHash TEXT,started TEXT,raw TEXT,ms REAL,finished TEXT, UNIQUE(caseId,arm,idx));
    CREATE TABLE slots(caseId TEXT,arm TEXT,result TEXT NOT NULL,dispatches TEXT NOT NULL,PRIMARY KEY(caseId,arm));`);
  const reserve = db.prepare(
    "INSERT INTO calls(caseId,arm,idx,body,bodyHash,started) VALUES(?,?,?,?,?,?)",
  );
  const store = db.prepare(
    "UPDATE calls SET raw=?, ms=?,finished=? WHERE id=? AND raw IS NULL",
  );
  const slot = db.prepare("INSERT INTO slots VALUES(?,?,?,?)");
  let stopped = null,
    caseId,
    compatible = new Map();
  const startedUtc = new Date().toISOString();
  try {
    for (const [i, scheduled] of schedule.entries()) {
      const { id, arm } = scheduled;
      if (caseId !== id) {
        caseId = id;
        compatible = new Map();
      }
      let current,
        idx = 0;
      const dispatches = [];
      const provider = {
        model: identity.model,
        supportsReadbacks: true,
        checkInput(system, user) {
          const body = input(system, user);
          current = { body, serialized: JSON.stringify(body), reserved: false };
        },
        async reserve() {
          if (
            !current ||
            current.reserved ||
            ++idx > identity.perArmCaseMaximum
          ) {
            stopped =
              "Invalid reservation order or per-arm attempt ceiling reached.";
            throw Error(stopped);
          }
          current.key = idx + ":" + digest(current.serialized);
          current.cached = compatible.get(current.key);
          if (!current.cached) {
            if (
              db.prepare("SELECT count(*) n FROM calls").get().n >=
              identity.ceiling
            ) {
              stopped = "Physical attempt ceiling reached.";
              throw Error(stopped);
            }
            current.physical = Number(
              reserve.run(
                id,
                arm,
                idx,
                current.serialized,
                digest(current.serialized),
                new Date().toISOString(),
              ).lastInsertRowid,
            );
          }
          current.reserved = true;
        },
        async run(system, user) {
          assert(current?.reserved);
          assert.equal(current.serialized, JSON.stringify(input(system, user)));
          const inputHash = digest(current.serialized);
          if (current.cached) {
            assert.equal(current.serialized, current.cached.serialized);
            assert.notEqual(current.cached.arm, arm);
            dispatches.push({
              type: "matched-replay",
              physical: current.cached.physical,
              inputHash,
            });
            return structuredClone(current.cached.reply);
          }
          const start = performance.now();
          try {
            const raw = await loopback(
              port,
              "/v1/chat/completions",
              current.body,
            );
            const done = store.run(
              JSON.stringify(raw),
              performance.now() - start,
              new Date().toISOString(),
              current.physical,
            );
            assert.equal(Number(done.changes), 1);
            const reply = nativeReply(raw, identity.model);
            compatible.set(current.key, {
              serialized: current.serialized,
              arm,
              physical: current.physical,
              reply,
            });
            dispatches.push({
              type: "physical",
              physical: current.physical,
              inputHash,
            });
            return reply;
          } catch (error) {
            stopped = "Unresolved local model response: " + error.message;
            throw error;
          }
        },
      };
      const result = await interpret(scheduled, provider);
      slot.run(id, arm, JSON.stringify(result), JSON.stringify(dispatches));
      if (stopped) break;
      if ((i + 1) % 32 === 0)
        console.log(
          "Completed",
          i + 1,
          "of",
          schedule.length,
          "scheduled outcomes.",
        );
    }
  } catch (error) {
    stopped = error.message;
  } finally {
    const outcomes = db
      .prepare("SELECT * FROM slots ORDER BY rowid")
      .all()
      .map((r) => ({
        id: r.caseId,
        arm: r.arm,
        result: JSON.parse(r.result),
        dispatches: JSON.parse(r.dispatches),
      }));
    const calls = db
      .prepare("SELECT * FROM calls ORDER BY id")
      .all()
      .map((r) => ({
        ...r,
        body: JSON.parse(r.body),
        raw: r.raw ? JSON.parse(r.raw) : null,
      }));
    for (const [name, rows] of [
      ["physical-responses.ndjson", calls],
      ["outcomes.ndjson", outcomes],
    ])
      save(name, rows.map((row) => JSON.stringify(row) + "\n").join(""));
    const summary = {
      startedUtc,
      finishedUtc: new Date().toISOString(),
      stopped,
      planned: schedule.length,
      completed: outcomes.length,
      physical: calls.length,
      unresolved: calls.filter((c) => !c.raw).length,
      matchedReplays: outcomes
        .flatMap((o) => o.dispatches)
        .filter((d) => d.type === "matched-replay").length,
      zeroAttemptOutcomes: outcomes.filter((o) => !o.dispatches.length).length,
    };
    save("run.json", JSON.stringify(summary, null, 2) + "\n");
    console.log(summary);
    db.close();
    if (stopped || summary.unresolved || summary.completed !== schedule.length)
      process.exitCode = 1;
  }
});
