// Post-study development replay on the now disclosed 160. These are never fresh cases for 18.1.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { defineProtocol } from "../matched-pricing/protocol.mjs";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
const here = dirname(fileURLToPath(import.meta.url));
const json = (name) => JSON.parse(readFileSync(resolve(here, name), "utf8"));
const rows = (name) =>
  readFileSync(resolve(here, name), "utf8")
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));
const { interpret, PROMPT_REVISION } = await import(
  pathToFileURL(resolve(process.argv[2] || ".", "server/ai.ts"))
);
const cases = json("inputs.json"),
  receipts = new Map(rows("physical-responses.ndjson").map((r) => [r.id, r]));
const observations = rows("outcomes.ndjson").filter(
  (r) => r.arm === "previous",
);
const protocol = defineProtocol(cases, "independent-workshop-release", "", "");
const replayed = [];
for (const row of observations) {
  const item = cases.find((c) => c.id === row.id),
    ctx = protocol.freshContext(row.id),
    titles = new Map([
      ["brief", "Workshop brief"],
      ...(item.sources ?? []).map((s) => [s.id, s.title]),
      ["request-" + row.id, "Original request"],
    ]);
  ctx.sources = ctx.sources.map(({ id, version, text }) => ({
    id,
    version,
    text,
  }));
  let index = 0,
    mismatch = false;
  const provider = {
    model: "archived-local-qwen",
    supportsReadbacks: true,
    checkInput: checkBindingInput,
    async reserve() {},
    async run(sys, user) {
      const call = receipts.get(row.dispatches[index++]?.physical);
      const body = bindingInput(sys, user);
      try {
        assert(call);
        assert.equal(call.caseId, row.id);
        assert.equal(call.idx, index);
        const { model, seed, stream, ...observation } = call.body;
        assert.deepEqual(body, observation);
      } catch {
        mismatch = true;
        throw Error("Archive did not observe this prompt");
      }
      return {
        text: call.raw.choices[0].message.content,
        usage: {
          promptTokens: call.raw.usage.prompt_tokens,
          outputTokens: call.raw.usage.completion_tokens,
        },
      };
    },
  };
  const result = await interpret(
    provider,
    protocol.room,
    "independent-synthetic-editor",
    ctx,
    PROMPT_REVISION,
    titles,
  );
  replayed.push({
    id: row.id,
    previous: row.result.output ?? {},
    current: result.output ?? {},
    unmatched: mismatch,
  });
}
const grade = spawnSync(
  "python3",
  ["-B", resolve(here, "development-replay.py")],
  { input: JSON.stringify(replayed), encoding: "utf8" },
);
process.stdout.write(grade.stdout);
process.stderr.write(grade.stderr);
process.exitCode = grade.status ?? 1;
