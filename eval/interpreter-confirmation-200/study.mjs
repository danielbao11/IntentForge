import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const studyDir = dirname(fileURLToPath(import.meta.url));
export const readJson = (dir, name) =>
  JSON.parse(readFileSync(join(dir, name), "utf8"));
export const rows = (dir, name) =>
  readFileSync(join(dir, name), "utf8")
    .trimEnd()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
export const digest = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");
export const baseline = "14fbe87fc50836dd49f95812b58340264b4995da";
const load = (dir, name) => import(pathToFileURL(join(dir, name)));

// Only the collector needs a model. Reproduction uses the archived native responses.
export async function withStudy(run) {
  const identity = readJson(studyDir, "identity.json");
  assert.equal(identity.previousSha, baseline);
  for (const [name, sha] of Object.entries(identity.frozenHashes))
    assert.equal(digest(readFileSync(join(studyDir, name))), sha, name);
  const manifest = readJson(studyDir, "manifest.json");
  for (const [name, sha] of Object.entries(manifest.hashes))
    assert.equal(digest(readFileSync(join(studyDir, name))), sha, name);
  const repo = resolve(studyDir, "../..");
  let archive;
  try {
    archive = execFileSync(
      "git",
      [
        "-C",
        repo,
        "archive",
        baseline,
        "--",
        "server",
        "packages/semantic-engine",
        "worker/model-input.ts",
        "eval/fresh",
        "eval/matched-pricing/protocol.mjs",
        "package.json",
      ],
      { maxBuffer: 64 * 1024 * 1024 },
    );
  } catch (error) {
    throw new Error(
      "The offline model replay needs v1.1.3 Git history. In a shallow clone fetch it with git fetch --depth=1 origin tag v1.1.3.",
      { cause: error },
    );
  }
  const scratch = mkdtempSync(join(tmpdir(), "intentforge-interpretation-"));
  try {
    const paths = {
      previous: join(scratch, "previous"),
      candidate: join(scratch, "candidate"),
    };
    for (const root of Object.values(paths)) {
      mkdirSync(root);
      execFileSync("tar", ["-xf", "-", "-C", root], { input: archive });
    }
    execFileSync(
      "git",
      ["apply", "--whitespace=nowarn", join(studyDir, "candidate.patch")],
      { cwd: paths.candidate },
    );
    for (const [name, sha] of Object.entries(identity.candidateFiles))
      assert.equal(
        digest(readFileSync(join(paths.candidate, name))),
        sha,
        name,
      );
    const cases = readJson(studyDir, "inputs.json");
    assert.equal(manifest.inputs, 200);
    assert.equal(cases.length, manifest.inputs);
    assert.equal(new Set(cases.map((row) => row.id)).size, manifest.inputs);
    const engines = {
      previous: await load(paths.previous, "server/ai.ts"),
      candidate: await load(paths.candidate, "server/ai.ts"),
    };
    for (const [arm, engine] of Object.entries(engines))
      assert.equal(engine.PROMPT_REVISION, identity.revisions[arm]);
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
      identity.revisions.previous.split("/").at(-1),
      identity.revisions.candidate.split("/").at(-1),
    );
    const schedule = cases.flatMap((row, i) =>
      (i % 2 ? ["candidate", "previous"] : ["previous", "candidate"]).map(
        (arm) => ({ id: row.id, arm }),
      ),
    );
    async function interpret(slot, provider) {
      const row = cases.find((c) => c.id === slot.id);
      const ctx = protocol.freshContext(slot.id);
      // The room sends a separate, version-pinned title map to its interpreter.
      const titles = new Map([
        ["brief", "Workshop brief"],
        ...row.sources.map((s) => [s.id, s.title ?? s.id]),
        ["request-" + slot.id, "Original request"],
      ]);
      ctx.sources = ctx.sources.map(({ id, version, text }) => ({
        id,
        version,
        text,
      }));
      return engines[slot.arm].interpret(
        provider,
        protocol.room,
        "independent-synthetic-editor",
        ctx,
        identity.revisions[slot.arm],
        titles,
      );
    }
    function input(system, user) {
      checkBindingInput(system, user);
      const body = {
        ...bindingInput(system, user),
        model: identity.model,
        seed: identity.settings.seed,
        stream: false,
      };
      assert.equal(body.temperature, 0);
      assert.equal(body.max_tokens, 512);
      assert.deepEqual(body.response_format, { type: "json_object" });
      return body;
    }
    await run({ identity, schedule, interpret, input });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function nativeReply(raw, model) {
  assert.equal(raw.model, model);
  assert.equal(raw.choices.length, 1);
  assert.equal(typeof raw.choices[0].message.content, "string");
  for (const key of ["prompt_tokens", "completion_tokens"])
    assert(Number.isSafeInteger(raw.usage[key]) && raw.usage[key] >= 0);
  return {
    text: raw.choices[0].message.content,
    usage: {
      promptTokens: raw.usage.prompt_tokens,
      outputTokens: raw.usage.completion_tokens,
    },
  };
}
