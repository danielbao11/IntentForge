// This CLI is separate from the public Worker. It never receives an invitation,
// attendee data or scoring labels. A dated Free account check is mandatory.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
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
import * as interpreter from "../../server/ai.ts";
import { frozenModel, settings } from "../language-context.mjs";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import { allowance, openJournal } from "./ledger.mjs";
import {
  freshContext,
  primarySchedule,
  historicalSchedule,
} from "./protocol.mjs";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const sha = (data) => createHash("sha256").update(data).digest("hex");
const revisions = {
  historical: "workshop-interpreter/2",
  previous: "workshop-interpreter/8",
  candidate: "workshop-interpreter/9",
};

const freshStudy = {
  name: "fresh-workshop/1",
  directory: "eval/fresh",
  inputsSha256:
    "a0b5eacc630b11baf7cfa7c632176c4b504dcf9f406dc5bb40846e3bb580fd04",
  revisions,
  context: freshContext,
  primarySchedule,
  historicalSchedule,
  maximumPhysicalCalls: allowance.maximumPhysicalCalls,
  checkRevisions(interpreter) {
    assert.equal(
      interpreter.PASSAGE_PROMPT_REVISION ?? interpreter.PROMPT_REVISION,
      revisions.candidate,
    );
    assert.equal(interpreter.PREVIOUS_PROMPT_REVISION, revisions.previous);
  },
};

async function sourceIdentity(study) {
  const dir = study.directory;
  const names = [
    dir + "/inputs.json",
    dir + "/protocol.mjs",
    "eval/fresh/ledger.mjs",
    "eval/fresh/collect.mjs",
    dir + "/DESIGN.md",
    dir + "/expected.json",
    dir + "/score.mjs",
    ...(study.additionalSources ?? []),
    "eval/language-context.mjs",
    "worker/model-input.ts",
  ];
  for (const dir of ["server", "packages/semantic-engine"]) {
    for (const file of await readdir(join(repo, dir)))
      if (file.endsWith(".ts")) names.push(dir + "/" + file);
  }
  const hashes = {};
  for (const name of names.sort())
    hashes[name] = sha(await readFile(join(repo, name)));
  assert.equal(hashes[dir + "/inputs.json"], study.inputsSha256);
  return hashes;
}
function safeFailure(e) {
  if (e?.name === "TimeoutError") return "timeout";
  const status = [e?.status, e?.statusCode, e?.httpStatusCode].find(
    (n) => Number.isInteger(n) && n >= 400 && n <= 599,
  );
  return status ? "http_" + status : "provider_error";
}
export async function collectPhase({
  journal,
  checkpoint,
  schedule,
  invoke,
  runInterpret = interpreter.interpret,
  study = freshStudy,
  maximumNewSlots = Infinity,
}) {
  const model = study.providerModel ?? frozenModel;
  let stopped = null;
  let newSlots = 0;
  for (const { id, arm } of schedule) {
    if (newSlots >= maximumNewSlots) break;
    const slot = id + "." + arm;
    const prior = journal.claim(slot);
    if (prior) {
      if (prior.code === "provider_error") {
        stopped = "provider_error";
        break;
      }
      continue;
    }
    const context = study.context(id);
    let physicalIndex = 0,
      reservation;
    let inputMismatch = false;
    const provider = {
      model,
      supportsReadbacks: true,
      checkInput(system, body) {
        if (study.inputAudit && physicalIndex === 0) {
          const frozen = study.inputAudit.find((row) => row.id === id);
          const digest = sha(JSON.stringify(bindingInput(system, body)));
          if (frozen?.[arm] !== digest) {
            inputMismatch = true;
            throw Error("First model input changed after the preflight.");
          }
        }
        checkBindingInput(system, body);
      },
      async reserve() {
        reservation = journal.reserve(slot, physicalIndex + 1, checkpoint);
        physicalIndex++;
      },
      async run(system, body) {
        assert(
          Number.isSafeInteger(reservation),
          "Missing physical reservation.",
        );
        const debit = reservation;
        reservation = null;
        const payload = bindingInput(system, body);
        const inputSha256 = sha(JSON.stringify(payload));
        let response;
        try {
          response = await invoke(model, payload);
        } catch (e) {
          journal.observe(debit, {
            inputSha256,
            receivedAt: new Date().toISOString(),
            errorClass: safeFailure(e),
          });
          throw e;
        }
        const text =
          typeof response?.response === "string"
            ? response.response
            : JSON.stringify(response?.response ?? null);
        const usage = {};
        if (Number.isSafeInteger(response?.usage?.prompt_tokens))
          usage.promptTokens = response.usage.prompt_tokens;
        if (Number.isSafeInteger(response?.usage?.completion_tokens))
          usage.outputTokens = response.usage.completion_tokens;
        // Keep malformed synthetic returns as well as accepted ones. Raw replies
        // are essential for distinguishing provider errors from local rejection.
        journal.observe(debit, {
          inputSha256,
          receivedAt: new Date().toISOString(),
          rawText: text,
          usage,
        });
        return { text, usage };
      },
    };
    const result = await runInterpret(
      provider,
      study.room ?? "fresh-evaluation",
      "study-operator",
      context,
      study.revisions[arm],
    );
    assert(
      !inputMismatch,
      "First model input changed after the preflight; no dispatch was authorized.",
    );
    const receipt = {
      id,
      arm,
      model,
      settings,
      promptRevision: study.revisions[arm],
      contextSha256: sha(JSON.stringify(context)),
      ...result,
      physical: journal.physical(slot),
    };
    journal.finish(slot, receipt);
    newSlots++;
    // No output or per-case scores are shown while a policy is being tested.
    if (["provider_error", "quota_exhausted"].includes(receipt.code)) {
      stopped = receipt.code;
      break;
    }
  }
  return { complete: journal.receipts().length, stopped };
}
export async function runCollection(study = freshStudy) {
  const { revisions, primarySchedule, historicalSchedule } = study;
  const { values } = parseArgs({
    options: {
      phase: { type: "string" },
      slots: { type: "string" },
      ledger: { type: "string" },
      preflight: { type: "string" },
      export: { type: "boolean" },
    },
    strict: true,
  });
  assert(
    values.ledger && values.preflight,
    "Specify --ledger <private study directory> --preflight <verified account check.json>.",
  );
  assert(
    values.export || ["primary", "historical"].includes(values.phase),
    "Choose --phase primary or --phase historical.",
  );
  const maximumNewSlots =
    values.slots === undefined
      ? (study.batchSlots ?? Infinity)
      : Number(values.slots);
  assert(
    maximumNewSlots === Infinity ||
      (Number.isSafeInteger(maximumNewSlots) && maximumNewSlots > 0),
    "Invalid segment size.",
  );
  if (study.allowShortBatch) {
    assert(
      maximumNewSlots <= study.batchSlots,
      "Segment exceeds its preregistered maximum.",
    );
  } else if (study.batchSlots)
    assert.equal(
      maximumNewSlots,
      study.batchSlots,
      "Use the preregistered segment size.",
    );
  const path = resolve(values.ledger);
  await mkdir(path, { recursive: true, mode: 0o700 });
  const actual = await realpath(path);
  assert(
    relative(repo, actual).startsWith("../"),
    "Use a private study directory outside the repository.",
  );
  const attested = JSON.parse(
    await readFile(resolve(values.preflight), "utf8"),
  );
  assert.equal(attested.plan, "Workers Free");
  assert(
    /^[0-9a-f]{32}$/.test(attested.account),
    "Require the verified account ID.",
  );
  assert(
    Number.isSafeInteger(attested.priorAppAttempts) &&
      attested.priorAppAttempts >= 0,
  );
  study.checkRevisions(interpreter);
  if (revisions.historical)
    assert.equal(interpreter.FROZEN_PROMPT_REVISION, revisions.historical);
  if (!historicalSchedule.length)
    assert(
      values.phase !== "historical",
      "This comparison uses only the primary phase.",
    );
  const day = attested.checkedAt.slice(0, 10);
  const identity = {
    study: study.name,
    ...(study.inputAudit
      ? {
          comparisonMode: study.comparisonMode,
          inputAudit: study.inputAudit,
          budgetMode: study.budgetMode,
        }
      : {}),
    day,
    accountHash: sha(attested.account),
    priorAppAttempts: attested.priorAppAttempts,
    ...(study.carryPrior
      ? { priorUsage: await study.carryPrior(attested) }
      : {}),
    sourceHashes: await sourceIdentity(study),
    model: frozenModel,
    settings,
    schedule: [...primarySchedule, ...historicalSchedule],
    allowance: {
      ...allowance,
      maximumPhysicalCalls: study.maximumPhysicalCalls,
    },
  };
  const journal = openJournal(join(actual, "trials.sqlite"), identity);
  let proxy;
  try {
    if (!values.export) {
      if (study.batchSlots && journal.receipts().length) {
        const last = journal.budget().checkpoints.at(-1);
        assert(
          last && Date.parse(attested.checkedAt) > Date.parse(last.checkedAt),
          "Refresh the account plan and meter between segments.",
        );
      }
      const checkpoint = journal.checkpoint({
        plan: attested.plan,
        day,
        checkedAt: attested.checkedAt,
        meterUpperBound: attested.meterUpperBound,
      });
      if (values.phase === "historical") {
        const recorded = new Set(
          journal.receipts().map((r) => r.id + "." + r.arm),
        );
        assert(
          primarySchedule.every((r) => recorded.has(r.id + "." + r.arm)),
          "Complete all primary slots before the historical bridge.",
        );
      }
      const conf = join(actual, "wrangler.fresh.json");
      // The sole binding calls the fixed native account model. No gateway,
      // fallback provider, public HTTP route or deployment command exists here.
      await writeFile(
        conf,
        JSON.stringify({
          name: "intentforge-eval-client",
          account_id: attested.account,
          compatibility_date: "2026-05-01",
          workers_dev: false,
          preview_urls: false,
          ai: { binding: "AI", remote: true },
        }),
        { mode: 0o600 },
      );
      assert(
        !process.env.CLOUDFLARE_ACCOUNT_ID ||
          process.env.CLOUDFLARE_ACCOUNT_ID === attested.account,
        "Account mismatch.",
      );
      process.env.CLOUDFLARE_ACCOUNT_ID = attested.account;
      process.env.WRANGLER_SEND_METRICS = "false";
      const { getPlatformProxy } = await import("wrangler");
      proxy = await getPlatformProxy({
        configPath: conf,
        persist: false,
        remoteBindings: true,
      });
      assert(
        proxy.env.AI && typeof proxy.env.AI.run === "function",
        "A real remote Workers AI binding is required.",
      );
      const run = await collectPhase({
        journal,
        checkpoint,
        study,
        maximumNewSlots,
        schedule:
          values.phase === "primary" ? primarySchedule : historicalSchedule,
        async invoke(model, payload) {
          assert.equal(model, frozenModel);
          let timer;
          try {
            return await Promise.race([
              proxy.env.AI.run(model, payload),
              new Promise((_, reject) => {
                timer = setTimeout(
                  () =>
                    reject(new DOMException("Model timeout", "TimeoutError")),
                  20000,
                );
              }),
            ]);
          } finally {
            clearTimeout(timer);
          }
        },
      });
      console.log(JSON.stringify(run));
      if (run.stopped) process.exitCode = 1;
    }
    const { accountHash, ...publicIdentity } = identity;
    const receipts = journal.receipts();
    await writeFile(
      join(actual, "receipts.ndjson"),
      receipts.map((r) => JSON.stringify(r) + "\n").join(""),
      { mode: 0o600, flush: true },
    );
    const metadata = {
      ...publicIdentity,
      budget: journal.budget(),
      receiptCount: receipts.length,
    };
    await writeFile(
      join(actual, "run.json"),
      JSON.stringify(metadata, null, 2) + "\n",
      { mode: 0o600, flush: true },
    );
    console.log(
      JSON.stringify({ receiptCount: receipts.length, ...journal.budget() }),
    );
  } finally {
    journal.close();
    if (proxy) await proxy.dispose();
  }
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
)
  runCollection().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
