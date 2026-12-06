// Operator-only. Ordinary tests and benchmarks never initialize a remote binding.
import {
  appendFile,
  mkdir,
  readFile,
  readdir,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import {
  frozenAllowanceDay,
  frozenBudgetPolicy,
  frozenCompletionElection,
} from "../worker/frozen-budget.ts";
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

const publicationDirectory = new URL("../eval/results/", import.meta.url);
const schedule = (full) =>
  (full ? allCases : pinnedCases).flatMap((id) =>
    arms.map((arm) => ({ id, arm })),
  );
const base = "https://evaluation.internal";
const key = (trial) => trial.id + "-" + trial.arm;

export async function verifyRemotePlan(service, full, budgetPolicy) {
  const endpoint = full ? base + "/full" : base;
  const check = await service.fetch(endpoint + "/plan");
  if (!check.ok) throw Error("Private evaluation service preflight failed.");
  const remote = await check.json();
  if (!isDeepStrictEqual(remote.budgetPolicy, budgetPolicy))
    throw Error(
      "The deployed evaluator budget policy differs from the operator plan. No trial sent.",
    );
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
  return remote;
}

export async function collectFrozenTrials(
  service,
  file,
  { full = false, allowanceDay, completionDay, clock = Date.now } = {},
) {
  const budgetPolicy = collectorPolicy(
    full,
    allowanceDay,
    completionDay,
    clock(),
  );
  // Protect the dated publication, including aliases created as links.
  const target = await stat(file).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
  if (target) {
    const names = await readdir(publicationDirectory);
    for (const name of names.filter((name) => name.endsWith(".ndjson"))) {
      const archive = await stat(new URL(name, publicationDirectory));
      if (target.dev === archive.dev && target.ino === archive.ino)
        throw Error("Use a copy of the archived observations for collection.");
    }
  }
  await verifyRemotePlan(service, full, budgetPolicy);
  const endpoint = full ? base + "/full" : base;
  const plan = schedule(full);

  let prior = "";
  try {
    prior = await readFile(file, "utf8");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  if (completionDay) {
    const archived = await Promise.all(
      [
        "hosted-language-through-2026-12-05.ndjson",
        "hosted-language-2026-12-06.ndjson",
        "hosted-language-2026-12-06-extension.ndjson",
      ].map((name) => readFile(new URL(name, publicationDirectory), "utf8")),
    );
    if (!prior.startsWith(archived.join("")))
      throw Error(
        "The completion run must resume the exact 38 published receipts. No trial sent.",
      );
  }
  const rows = prior
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  reportLanguage(rows);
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
    if (
      budgetPolicy.elevatedUtcDay &&
      new Date(clock()).toISOString().slice(0, 10) !==
        budgetPolicy.elevatedUtcDay
    )
      return { completedRows: rows.length, stopped: "allowance_window_closed" };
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
    reportLanguage([record]);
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

function collectorPolicy(full, allowanceDay, completionDay, time) {
  if (completionDay !== undefined && allowanceDay !== undefined)
    throw Error("Choose a single dated budget election.");
  const day = completionDay ?? allowanceDay;
  if (day !== undefined && (!full || day !== frozenAllowanceDay))
    throw Error(
      "The dated study allowance requires --full and the authorized UTC day.",
    );
  const policy = frozenBudgetPolicy(
    day,
    time,
    completionDay ? frozenCompletionElection : undefined,
  );
  if (day && policy.elevatedUtcDay !== day)
    throw Error("The dated study allowance is outside its authorized UTC day.");
  return policy;
}

async function main() {
  const { values } = parseArgs({
    options: {
      plan: { type: "boolean" },
      "verify-plan": { type: "boolean" },
      run: { type: "string" },
      full: { type: "boolean", default: false },
      "allowance-day": { type: "string" },
      "finish-frozen-study": { type: "string" },
    },
    strict: true,
  });
  const {
    plan,
    "verify-plan": verify,
    run: file,
    full,
    "allowance-day": allowanceDay,
    "finish-frozen-study": completionDay,
  } = values;
  if (
    [plan, verify, file].filter(Boolean).length !== 1 ||
    file?.startsWith("--")
  )
    throw Error(
      "Choose --plan, --verify-plan or --run <output.ndjson>, optionally --full and one dated budget election.",
    );
  const budgetPolicy = collectorPolicy(
    full,
    allowanceDay,
    completionDay,
    Date.now(),
  );
  if (plan) {
    console.log(
      JSON.stringify(
        {
          model,
          plan: schedule(full),
          maximumPhysicalAttemptsPerUtcDay: budgetPolicy.sessionAttempts,
          budgetPolicy,
        },
        null,
        2,
      ),
    );
    return;
  }
  const { getPlatformProxy } = await import("wrangler");
  const proxy = await getPlatformProxy({
    configPath: fileURLToPath(
      new URL("../eval/wrangler.remote.json", import.meta.url),
    ),
    persist: false,
    remoteBindings: true,
  });
  try {
    if (verify) {
      console.log(
        JSON.stringify(
          await verifyRemotePlan(proxy.env.EVALUATION, full, budgetPolicy),
          null,
          2,
        ),
      );
      return;
    }
    console.log(
      JSON.stringify(
        await collectFrozenTrials(proxy.env.EVALUATION, resolve(file), {
          full,
          allowanceDay,
          completionDay,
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
