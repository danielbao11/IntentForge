// Operator-only. Ordinary tests and benchmarks never initialize a remote binding.
import {
  appendFile,
  mkdir,
  readFile,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import {
  allCases,
  frozenModel as model,
  manifestFingerprint,
  arms,
  matchingSettings,
  pinnedCases,
} from "../eval/language-context.mjs";
import { reportLanguage } from "../eval/language.mjs";
import { FROZEN_PROMPT_REVISION } from "../server/ai.ts";

const historicalFile = new URL(
  "../eval/results/hosted-language-2026-12-02.ndjson",
  import.meta.url,
);
const schedule = (full) =>
  (full ? allCases : pinnedCases).flatMap((id) =>
    arms.map((arm) => ({ id, arm })),
  );
const base = "https://evaluation.internal";
const key = (trial) => trial.id + "-" + trial.arm;

function checkReceipt(record) {
  const score = reportLanguage([record]).results[0];
  const attempts = record.attempts;
  if (
    !attempts.every(
      (a) =>
        a &&
        Number.isSafeInteger(a.latencyMs) &&
        a.latencyMs >= 0 &&
        Number.isSafeInteger(a.time) &&
        a.time > 0 &&
        ["valid", "invalid", "provider_error"].includes(a.outcome),
    ) ||
    (record.output !== null
      ? !score.validOutput || attempts.at(-1)?.outcome !== "valid"
      : ![
          "invalid_model_output",
          "provider_error",
          "quota_exhausted",
          "context_too_large",
        ].includes(record.code) || attempts.some((a) => a.outcome === "valid"))
  )
    throw Error(
      "Invalid trial receipt. Inspect the stored observation before continuing.",
    );
}

export async function collectFrozenTrials(
  service,
  file,
  { full = false } = {},
) {
  // Protect the dated publication, including aliases created as links.
  const target = await stat(file).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
  if (target) {
    const archive = await stat(historicalFile);
    if (target.dev === archive.dev && target.ino === archive.ino)
      throw Error("Use a copy of the archived observations for collection.");
  }
  const endpoint = full ? base + "/full" : base;
  const plan = schedule(full);
  const check = await service.fetch(endpoint + "/plan");
  if (!check.ok) throw Error("Private evaluation service preflight failed.");
  const remote = await check.json();
  if (
    remote.model !== model ||
    remote.promptRevision !== FROZEN_PROMPT_REVISION ||
    !matchingSettings(remote.settings) ||
    JSON.stringify(remote.pinnedCases) !== JSON.stringify(pinnedCases) ||
    JSON.stringify(remote.arms) !== JSON.stringify(arms) ||
    (full &&
      (JSON.stringify(remote.allCases) !== JSON.stringify(allCases) ||
        remote.manifestFingerprint !== manifestFingerprint ||
        remote.durableReceipts !== true))
  )
    throw Error(
      "The deployed model or frozen protocol does not match this checkout.",
    );

  let prior = "";
  try {
    prior = await readFile(file, "utf8");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const rows = prior
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  reportLanguage(rows);
  rows.forEach(checkReceipt);
  const scheduled = new Set(plan.map(key));
  if (
    rows.some(
      (row) =>
        row.model !== model ||
        !scheduled.has(key(row)) ||
        (row.code === "quota_exhausted" && row.attempts.length === 0),
    )
  )
    throw Error("This trial file contains a different model or case schedule.");
  const complete = new Set(rows.map(key));
  const journal = file + ".journal";
  await mkdir(dirname(file), { recursive: true });
  await mkdir(journal, { recursive: true });
  for (const trial of plan) {
    if (complete.has(key(trial))) continue;
    // Write before dispatch; a crash or uncertain delivery cannot trigger a retry on restart.
    const marker = resolve(journal, key(trial) + ".json");
    try {
      await writeFile(
        marker,
        JSON.stringify({ ...trial, startedAt: new Date().toISOString() }) +
          "\n",
        { flag: "wx", mode: 0o600, flush: true },
      );
    } catch (e) {
      if (e.code === "EEXIST")
        throw Error(
          "Unresolved dispatch for " +
            key(trial) +
            ". Inspect the journal before proceeding. No retry sent.",
        );
      throw e;
    }
    const response = await service.fetch(endpoint + "/trial", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(trial),
    });
    if (!response.ok)
      throw Error(
        "The private trial request failed with HTTP " +
          response.status +
          ". Dispatch retained in journal.",
      );
    const record = await response.json();
    if (
      record.id !== trial.id ||
      record.arm !== trial.arm ||
      record.model !== model
    )
      throw Error("Unexpected trial identity. Dispatch retained in journal.");
    checkReceipt(record);
    if (record.code === "quota_exhausted" && record.attempts.length === 0) {
      // The server confirmed it never dispatched a model call. A later explicit
      // operator invocation can resume after capacity is available.
      await appendFile(
        resolve(journal, "budget.ndjson"),
        JSON.stringify({
          ...trial,
          time: new Date().toISOString(),
          code: record.code,
          physicalAttempts: 0,
        }) + "\n",
        { mode: 0o600, flush: true },
      );
      await unlink(marker);
      return { completedRows: rows.length, stopped: "quota_exhausted" };
    }
    await appendFile(file, JSON.stringify(record) + "\n", {
      mode: 0o600,
      flush: true,
    });
    rows.push(record);
  }
  return { completedRows: rows.length, stopped: null };
}

async function main() {
  const args = process.argv.slice(2);
  const full = args.at(-1) === "--full";
  if (full) args.pop();
  const [mode, file, ...extra] = args;
  if (mode === "--plan" && args.length === 1) {
    console.log(
      JSON.stringify(
        { model, plan: schedule(full), maximumPhysicalAttemptsPerUtcDay: 4 },
        null,
        2,
      ),
    );
    return;
  }
  if (mode !== "--run" || !file || file.startsWith("--") || extra.length)
    throw Error(
      "Usage: node scripts/live-language.mjs --plan [--full] | --run .local/frozen-v1.ndjson [--full]",
    );
  const { getPlatformProxy } = await import("wrangler");
  const proxy = await getPlatformProxy({
    configPath: fileURLToPath(
      new URL("../eval/wrangler.remote.json", import.meta.url),
    ),
    persist: false,
    remoteBindings: true,
  });
  try {
    console.log(
      JSON.stringify(
        await collectFrozenTrials(proxy.env.EVALUATION, resolve(file), {
          full,
        }),
      ),
    );
  } finally {
    await proxy.dispose();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
