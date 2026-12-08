import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { digest, readJson } from "../interpreter-resolution-300/study.mjs";
export { digest, readJson, nativeReply, rows } from "../interpreter-resolution-300/study.mjs";

export const studyDir = dirname(fileURLToPath(import.meta.url));
const repo = resolve(studyDir, "../..");
const load = (dir, name) => import(pathToFileURL(join(dir, name)));
const shipped = "0f875bbb6fe11d8189fc02d7d8dad0e31529e8f8";

async function withSources(run) {
  const identity = readJson(studyDir, "identity.json");
  const manifest = readJson(studyDir, "manifest.json");
  assert.equal(identity.previousSha, shipped);
  for (const [name, checksum] of Object.entries({...manifest.hashes, ...identity.frozenHashes})) {
    assert.equal(digest(readFileSync(join(studyDir, name))), checksum, name);
  }
  for (const [name, checksum] of Object.entries(identity.sharedHashes)) {
    assert.equal(digest(readFileSync(join(repo, name))), checksum, name);
  }
  const scratch = mkdtempSync(join(tmpdir(), "intentforge-confirmation-"));
  try {
    const paths = {};
    for (const [arm, commit] of Object.entries({previous: shipped, candidate: identity.candidateCommit})) {
      assert.match(commit, /^[0-9a-f]{40}$/);
      const archive = execFileSync("git", ["-C", repo, "archive", commit, "packages", "worker", "server", "eval/matched-pricing/protocol.mjs", "eval/fresh/protocol.mjs", "eval/fresh/inputs.json", "package.json"], {maxBuffer: 16*1024*1024});
      paths[arm] = join(scratch, arm);
      mkdirSync(paths[arm]);
      execFileSync("tar", ["-xf", "-", "-C", paths[arm]], {input:archive});
    }
    await run({identity, manifest, paths});
  } finally {
    rmSync(scratch, {recursive:true, force:true});
  }
}

export async function withStudy(run) {
  await withSources(async ({ identity, paths, manifest }) => {
    const cases = readJson(studyDir, "inputs.json");
    assert.equal(manifest.inputs, 720);
    assert.equal(cases.length, manifest.inputs);
    assert.equal(new Set(cases.map((c) => c.id)).size, manifest.inputs);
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
  });
}
