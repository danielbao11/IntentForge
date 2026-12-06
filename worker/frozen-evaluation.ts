import {
  allCases,
  manifestFingerprint,
  frozenModel,
  matchingSettings,
  arms,
  pinnedCases,
  runLanguageCase,
  settings,
} from "../eval/language-context.mjs";
import historicalObservations from "../eval/results/hosted-language-2026-12-02.json" with { type: "json" };
import { type Provider, FROZEN_PROMPT_REVISION } from "../server/ai.ts";
import { json, failure, readBody } from "../server/http.ts";
import { demand, type Store } from "../server/store.ts";
import {
  frozenBudgetPolicy,
  frozenOperator,
  frozenRoom,
} from "./frozen-budget.ts";

// The named service binding supplies this handler. No application route calls it.
export async function frozenEvaluation(
  req: Request,
  provider?: Provider & { settings: typeof settings },
  store?: Store,
  budgetPolicy = frozenBudgetPolicy(),
) {
  try {
    const path = new URL(req.url).pathname.replace(/^\/frozen(?=\/)/, "");
    const full = path.startsWith("/full/");
    const action = full ? path.slice(5) : path;
    if (action === "/plan" && req.method === "GET") {
      return json({
        pinnedCases,
        ...(full
          ? { allCases, manifestFingerprint, durableReceipts: true }
          : {}),
        arms,
        promptRevision: FROZEN_PROMPT_REVISION,
        settings,
        budgetPolicy,
        model: provider?.model ?? null,
      });
    }
    demand(
      (action === "/trial" || action === "/receipt") && req.method === "POST",
      404,
      "not_found",
      "Unknown evaluation action.",
    );
    const body = await readBody(req);
    demand(
      Object.keys(body).length === 2 &&
        typeof body.id === "string" &&
        (full ? allCases : pinnedCases).includes(body.id) &&
        typeof body.arm === "string" &&
        arms.includes(body.arm),
      422,
      "invalid_trial",
      "Choose a case in this frozen schedule and an evaluation arm.",
    );
    demand(
      provider &&
        provider.model === frozenModel &&
        matchingSettings(provider.settings),
      503,
      "model_unavailable",
      "Free inference has not been verified for this deployment.",
    );
    demand(
      store,
      503,
      "missing_ledger",
      "The evaluator receipt store is unavailable.",
    );
    // One permanent slot per frozen protocol, case and arm. A pending row covers
    // both concurrent callers and a lost physical response across a UTC reset.
    const slot = [
      manifestFingerprint,
      FROZEN_PROMPT_REVISION,
      frozenModel,
      JSON.stringify(settings),
      body.id,
      body.arm,
    ].join("/");
    store.rows(
      "CREATE TABLE IF NOT EXISTS frozen_trials(slot TEXT PRIMARY KEY, receipt TEXT)",
    );
    const existing = store.transaction(() => {
      const [row] = store.rows(
        "SELECT receipt FROM frozen_trials WHERE slot = ?",
        slot,
      );
      if (row) return row;
      // Observed before this ledger existed. Never dispatch these four slots again.
      const historical = historicalObservations.find(
        (trial) => trial.id === body.id && trial.arm === body.arm,
      );
      if (historical) {
        const receipt = JSON.stringify(historical);
        store.rows(
          "INSERT INTO frozen_trials(slot, receipt) VALUES (?, ?)",
          slot,
          receipt,
        );
        return { receipt };
      }
      if (action === "/trial")
        store.rows(
          "INSERT INTO frozen_trials(slot, receipt) VALUES (?, NULL)",
          slot,
        );
      return row;
    });
    if (existing) {
      demand(
        typeof existing.receipt === "string",
        409,
        "trial_pending",
        "This arm has an unresolved dispatch.",
      );
      return json(JSON.parse(existing.receipt));
    }
    demand(
      action === "/trial",
      404,
      "no_receipt",
      "No dispatch is recorded for this arm.",
    );
    // Both schedules and both arms debit the same global/room/session identity.
    const result = await runLanguageCase(
      provider,
      frozenRoom,
      frozenOperator,
      body.id,
      body.arm,
    );
    if (result.code === "quota_exhausted" && result.attempts.length === 0)
      store.rows(
        "DELETE FROM frozen_trials WHERE slot = ? AND receipt IS NULL",
        slot,
      );
    else
      store.rows(
        "UPDATE frozen_trials SET receipt = ? WHERE slot = ?",
        JSON.stringify(result),
        slot,
      );
    return json(result);
  } catch (error) {
    return failure(error);
  }
}
