// Development only: compare two source checkouts against disclosed native observations.
// The untouched 300 cases and model service are never opened by this script.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
const [baseArg, candArg, dstArg, repoArg] = process.argv.slice(2);
assert(
  baseArg && candArg && dstArg && repoArg,
  "Pass the 18.1 checkout, 19 checkout, output JSON path and repository.",
);
const roots = [resolve(baseArg), resolve(candArg)],
  repo = resolve(repoArg);
const imp = (root, file) => import(pathToFileURL(join(root, file)));
const base = await imp(roots[0], "server/ai.ts"),
  next = await imp(roots[1], "server/ai.ts");
assert.equal(base.PROMPT_REVISION, "workshop-interpreter/18.1");
assert.equal(next.PROMPT_REVISION, "workshop-interpreter/19");
const { defineProtocol } = await imp(
  roots[0],
  "eval/matched-pricing/protocol.mjs",
);
const { bindingInput, checkBindingInput } = await imp(
  roots[0],
  "worker/model-input.ts",
);
const json = (dir, n) => JSON.parse(readFileSync(join(dir, n), "utf8"));
const rows = (dir, n) =>
  readFileSync(join(dir, n), "utf8")
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
const digest = (s) => createHash("sha256").update(s).digest("hex");
const all = [];
for (const study of [
  "interpreter-holdout-160",
  "interpreter-confirmation-200",
  "interpreter-citation-240",
]) {
  const dir = join(repo, "eval", study);
  const identity = json(dir, "identity.json");
  const cases = json(dir, "inputs.json");
  const calls = rows(dir, "physical-responses.ndjson");
  const prot = defineProtocol(
    cases,
    "independent-workshop-release",
    "18.1",
    "19",
  );
  const keyed = new Map(
    calls.map((c) => [[c.caseId, c.idx, c.bodyHash].join("/"), c]),
  );
  const archivedArm =
    study === "interpreter-confirmation-200"
      ? "candidate"
      : study === "interpreter-citation-240"
        ? "previous"
        : null;
  const oldOutcomes = archivedArm
    ? new Map(
        rows(dir, "outcomes.ndjson")
          .filter((r) => r.arm === archivedArm)
          .map((r) => [r.id, r.result]),
      )
    : null;

  for (const item of cases) {
    const caseRow = { study, id: item.id };
    const context = prot.freshContext(item.id);
    context.sources = context.sources.map(({ id, version, text }) => ({
      id,
      version,
      text,
    }));
    const titles = new Map([
      ["brief", "Workshop brief"],
      ...item.sources.map((s) => [s.id, s.title ?? s.id]),
      ["request-" + item.id, "Original request"],
    ]);
    for (const [arm, engine] of [
      ["previous", base],
      ["candidate", next],
    ]) {
      let attempts = 0,
        missing = false,
        reserved = false;
      const provider = {
        model: identity.model,
        supportsReadbacks: true,
        checkInput: checkBindingInput,
        async reserve() {
          assert(!reserved);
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
          const hash = digest(JSON.stringify(body));
          const c = keyed.get([item.id, ++attempts, hash].join("/"));
          if (!c) {
            missing = true;
            throw Error("No native receipt for changed input");
          }
          assert.deepEqual(c.body, body);
          return {
            text: c.raw.choices[0].message.content,
            usage: {
              promptTokens: c.raw.usage.prompt_tokens,
              outputTokens: c.raw.usage.completion_tokens,
            },
          };
        },
      };
      const r = await engine.interpret(
        provider,
        prot.room,
        "independent-synthetic-editor",
        context,
        engine.PROMPT_REVISION,
        titles,
      );
      caseRow[arm] = {
        missing,
        code: r.code ?? null,
        output: r.output ?? null,
        attempts,
      };
      if (arm === "previous" && oldOutcomes) {
        assert(!missing);
        const original = oldOutcomes.get(item.id);
        assert.deepEqual(r.output, original.output);
        assert.equal(r.code, original.code);
      }
    }
    all.push(caseRow);
  }
}
writeFileSync(resolve(dstArg), JSON.stringify(all));
console.log(
  all.length,
  "already-disclosed paired case observations. Zero native requests.",
);
