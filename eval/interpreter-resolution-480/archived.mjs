import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  withSources,
  readJson,
  rows,
  digest,
  studyDir,
  nativeReply,
} from "./study.mjs";

const [studyNumber, destination] = process.argv.slice(2);
assert(["360", "420"].includes(studyNumber));
assert(
  destination,
  "Pass a new private output file; this replay makes zero generated calls.",
);
const archive = resolve(studyDir, "../interpreter-resolution-" + studyNumber);
const load = (root, file) => import(pathToFileURL(join(root, file)));
await withSources(async ({ paths, identity }) => {
  const cases = readJson(archive, "inputs.json"),
    physical = rows(archive, "physical-responses.ndjson"),
    known = rows(archive, "outcomes.ndjson");
  const prior = readJson(archive, "identity.json");
  assert.equal(prior.model, identity.model);
  assert.deepEqual(prior.settings, identity.settings);
  assert.equal(known.length, Number(studyNumber) * 2);
  const recorded = new Map(known.map((r) => [r.id + "/" + r.arm, r]));
  const receipts = new Map(
    physical.map((c) => [[c.caseId, c.idx, c.bodyHash].join("/"), c]),
  );
  const { defineProtocol } = await load(
    paths.previous,
    "eval/matched-pricing/protocol.mjs",
  );
  const { checkBindingInput, bindingInput } = await load(
    paths.previous,
    "worker/model-input.ts",
  );
  const protocol = defineProtocol(
    cases,
    "independent-workshop-release",
    "18.1",
    identity.revisions.candidate.split("/").at(-1),
  );
  const engines = {};
  for (const key of studyNumber === "360"
    ? ["previous", "prior20", "prior201", "candidate"]
    : ["previous", "prior201", "candidate"])
    engines[key] = await load(paths[key], "server/ai.ts");
  for (const [key, engine] of Object.entries(engines))
    assert.equal(
      engine.PROMPT_REVISION,
      {
        previous: identity.revisions.previous,
        prior20: "workshop-interpreter/20",
        prior201: "workshop-interpreter/20.1",
        candidate: identity.revisions.candidate,
      }[key],
    );
  const observations = [];
  for (const row of cases) {
    const titles = new Map([
      ["brief", "Workshop brief"],
      ...row.sources.map((s) => [s.id, s.title ?? s.id]),
      ["request-" + row.id, "Original request"],
    ]);
    const result = { id: row.id };
    for (const [arm, engine] of Object.entries(engines)) {
      const ctx = protocol.freshContext(row.id);
      ctx.sources = ctx.sources.map(({ id, version, text }) => ({
        id,
        version,
        text,
      }));
      let index = 0,
        reserved = false,
        missing = false;
      const refs = [];
      const provider = {
        model: identity.model,
        supportsReadbacks: true,
        checkInput: checkBindingInput,
        async reserve() {
          assert(!reserved && index < 2);
          reserved = true;
        },
        async run(system, user) {
          assert(reserved);
          reserved = false;
          const body = {
            ...bindingInput(system, user),
            model: identity.model,
            seed: identity.settings.seed,
            stream: false,
          };
          const c = receipts.get(
            [row.id, ++index, digest(JSON.stringify(body))].join("/"),
          );
          if (!c) {
            missing = true;
            throw Error("No native reply for these exact model-input bytes.");
          }
          assert.deepEqual(c.body, body);
          refs.push(c.id);
          return nativeReply(c.raw, identity.model);
        },
      };
      const r = await engine.interpret(
        provider,
        protocol.room,
        "independent-synthetic-editor",
        ctx,
        engine.PROMPT_REVISION,
        titles,
      );
      assert(!reserved);
      if (
        arm === "previous" ||
        arm === (studyNumber === "360" ? "prior20" : "prior201")
      ) {
        assert(!missing, arm + " " + row.id);
        const old = recorded.get(
          row.id + "/" + (arm === "previous" ? "previous" : "candidate"),
        );
        assert.deepEqual(r.output, old.result.output, row.id);
        assert.deepEqual(r.code, old.result.code, row.id);
        assert.deepEqual(
          refs,
          old.dispatches.map((d) => d.physical),
          row.id,
        );
      }
      result[arm] = {
        output: r.output ?? null,
        code: r.code ?? null,
        missing,
        refs,
      };
    }
    observations.push(result);
  }
  writeFileSync(destination, JSON.stringify(observations), { flag: "wx" });
}, true);
