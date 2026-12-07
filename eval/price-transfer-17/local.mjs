import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { request } from "node:http";
import {
  mkdir,
  readFile,
  readdir,
  realpath,
  writeFile,
} from "node:fs/promises";
import { join, resolve, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { collectPhase } from "../fresh/collect.mjs";
import { settings } from "../language-context.mjs";
import { localJournal } from "./local-journal.mjs";
import * as protocol from "./protocol.mjs";
const repo = fileURLToPath(new URL("../../", import.meta.url));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
export function loopback(port, route, body) {
  assert(Number.isInteger(port) && port > 0 && port < 65536);
  assert(["/v1/chat/completions", "/v1/models"].includes(route));
  return new Promise((ok, fail) => {
    const r = request(
      {
        method: body ? "POST" : "GET",
        hostname: "127.0.0.1",
        port,
        path: route,
        agent: false,
        headers: body ? { "Content-Type": "application/json" } : {},
        signal: AbortSignal.timeout(240000),
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          const e = Error("Local HTTP " + res.statusCode);
          e.status = res.statusCode;
          fail(e);
          return;
        }
        const chunks = [];
        let length = 0;
        res.on("error", fail);
        res.on("data", (b) => {
          length += b.length;
          if (length > 1048576) {
            res.destroy(Error("Local response exceeded bound"));
            return;
          }
          chunks.push(b);
        });
        res.on("end", () => {
          try {
            ok(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch (e) {
            fail(e);
          }
        });
      },
    );
    r.on("error", fail);
    r.end(body ? JSON.stringify(body) : undefined);
  });
}
export function runtimeInfo(raw) {
  const keys = [
    "modelAlias",
    "modelSourceRevision",
    "runtimeVersion",
    "runtimeArchiveSha256",
    "platform",
  ];
  const result = {};
  for (const k of keys) {
    assert(
      typeof raw[k] === "string" && raw[k].length > 0 && raw[k].length <= 200,
      k,
    );
    result[k] = raw[k];
  }
  assert(/^[0-9a-f]{64}$/.test(result.runtimeArchiveSha256));
  assert(Array.isArray(raw.modelFiles) && raw.modelFiles.length === 2);
  result.modelFiles = raw.modelFiles.map(({ name, size, sha256 }, index) => {
    assert.equal(
      name,
      `qwen2.5-7b-instruct-q4_k_m-0000${index + 1}-of-00002.gguf`,
    );
    assert(
      Number.isSafeInteger(size) && size > 0 && /^[0-9a-f]{64}$/.test(sha256),
    );
    return { name, size, sha256 };
  });
  assert(/^[0-9a-f]{7,64}$/.test(result.modelSourceRevision));
  assert(!result.modelAlias.includes(".."));
  return {
    ...result,
    modelFamily: "Qwen2.5-7B-Instruct",
    quantization: "Q4_K_M",
    seed: 2026120703,
  };
}
async function sourceLock(lock) {
  assert(/^[a-f0-9]{40}$/.test(lock));
  const paths = ["worker/model-input.ts"];
  for (const d of ["server", "packages/semantic-engine"])
    paths.push(
      ...(await readdir(resolve(repo, d)))
        .filter((f) => f.endsWith(".ts"))
        .map((f) => d + "/" + f),
    );
  const files = {};
  for (const p of paths.sort()) {
    const locked = execFileSync("git", ["show", lock + ":" + p], { cwd: repo });
    assert.equal(sha(await readFile(join(repo, p))), sha(locked), p);
    files[p] = sha(locked);
  }
  for (const p of [
    "eval/price-transfer-17/inputs.json",
    "eval/price-transfer-17/expected.json",
    "eval/price-transfer-17/DESIGN.md",
    "eval/price-transfer-17/LOCAL-DESIGN.md",
    "eval/price-transfer-17/protocol.mjs",
    "eval/price-transfer-17/local.mjs",
    "eval/price-transfer-17/local-journal.mjs",
    "eval/fresh/collect.mjs",
    "eval/language-context.mjs",
  ]) {
    files[p] = sha(await readFile(join(repo, p)));
  }
  return files;
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      ledger: { type: "string" },
      runtime: { type: "string" },
      lock: { type: "string" },
      port: { type: "string" },
      slots: { type: "string" },
      export: { type: "boolean" },
    },
  });
  const dir = resolve(v.ledger),
    runtime = runtimeInfo(JSON.parse(await readFile(v.runtime, "utf8")));
  await mkdir(dir, { recursive: true, mode: 0o700 });
  assert(relative(repo, await realpath(dir)).startsWith("../"));
  const port = Number(v.port),
    limit = Number(v.slots ?? 120);
  assert(Number.isInteger(limit) && limit > 0 && limit <= 120);
  const { PROMPT_REVISION } = await import("../../server/ai.ts");
  assert.equal(
    PROMPT_REVISION,
    protocol.revisions.candidate,
    "Only collect the locked candidate.",
  );
  const { inputAudit, schedule } = await protocol.plan();
  const identity = {
    study: "workshop-price-transfer-17-local/1",
    comparisonMode: "conditional-matched",
    settings,
    runtime,
    candidateRef: v.lock,
    sourceHashes: await sourceLock(v.lock),
    inputAudit,
    schedule,
    allowance: { maximumPhysicalCalls: 128 },
  };
  const journal = localJournal(join(dir, "local.sqlite"), identity);
  try {
    const startedBudget = journal.budget();
    assert(
      !startedBudget.unresolvedSlots || v.export,
      "An unresolved dispatch must be inspected.",
    );
    let outcome;
    if (!v.export) {
      const models = await loopback(port, "/v1/models");
      assert.deepEqual(
        models.data.map((m) => m.id),
        [runtime.modelAlias],
        "Expected exactly one matching local model",
      );
      outcome = await collectPhase({
        journal,
        checkpoint: null,
        schedule,
        maximumNewSlots: limit,
        study: {
          ...protocol,
          context: protocol.freshContext,
          inputAudit,
          providerModel: runtime.modelAlias,
        },
        async invoke(model, binding) {
          assert.equal(model, runtime.modelAlias);
          const o = await loopback(port, "/v1/chat/completions", {
            ...binding,
            model,
            seed: runtime.seed,
            stream: false,
          });
          assert.equal(o.model, model, "Unexpected local response model");
          assert.equal(o.choices?.length, 1);
          assert.equal(typeof o.choices[0].message.content, "string");
          return { response: o.choices[0].message.content, usage: o.usage };
        },
      });
    }
    const rows = journal.receipts(),
      budget = journal.budget();
    await writeFile(
      join(dir, "receipts.ndjson"),
      rows.map((r) => JSON.stringify(r) + "\n").join(""),
      { mode: 0o600, flush: true },
    );
    await writeFile(
      join(dir, "run.json"),
      JSON.stringify(
        { ...identity, budget, receiptCount: rows.length },
        null,
        2,
      ) + "\n",
      { mode: 0o600, flush: true },
    );
    console.log(
      JSON.stringify({
        observedSlots: rows.length,
        ...budget,
        stopped: outcome?.stopped ?? null,
      }),
    );
    if (outcome?.stopped) process.exitCode = 1;
  } finally {
    journal.close();
  }
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
)
  await main();
