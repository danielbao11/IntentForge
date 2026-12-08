import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const studyDir = dirname(fileURLToPath(import.meta.url));
export {
  digest,
  rows,
  readJson,
  nativeReply,
} from "../interpreter-resolution-300/study.mjs";
import { digest, readJson } from "../interpreter-resolution-300/study.mjs";
export const baseline = "17fbba9e0b966e93e0ce388e2be052fa87c59ab7";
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
  for (const [name, sha] of Object.entries(identity.sharedHashes))
    assert.equal(digest(readFileSync(join(repo, name))), sha, name);
  const candidateBase = "eb8042d4336a0e33d61f3311d14773ac28cb0527";
  assert.equal(identity.candidatePatchBaseSha, candidateBase);
  let archives;
  try {
    execFileSync("git", [
      "-C",
      repo,
      "diff",
      "--exit-code",
      baseline,
      candidateBase,
      "--",
      "server",
      "worker",
      "packages",
    ]);
    const archive = (sha) =>
      execFileSync("git", ["-C", repo, "archive", sha], {
        maxBuffer: 256 * 1024 * 1024,
      });
    archives = {
      previous: archive(baseline),
      candidate: archive(candidateBase),
    };
  } catch (error) {
    throw new Error(
      "The offline model replay needs the baseline Git archive. Fetch the exact previousSha in identity.json into a shallow clone.",
      { cause: error },
    );
  }
  const scratch = mkdtempSync(join(tmpdir(), "intentforge-interpretation-"));
  try {
    const paths = {
      previous: join(scratch, "previous"),
      candidate: join(scratch, "candidate"),
    };
    for (const [arm, root] of Object.entries(paths)) {
      mkdirSync(root);
      execFileSync("tar", ["-xf", "-", "-C", root], { input: archives[arm] });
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
    assert.equal(manifest.inputs, 360);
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
