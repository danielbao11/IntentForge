import {
  arms,
  pinnedCases,
  runLanguageCase,
  settings,
} from "../eval/language-context.mjs";
import { type Provider, FROZEN_PROMPT_REVISION } from "../server/ai.ts";
import { json, failure, readBody } from "../server/http.ts";
import { demand } from "../server/store.ts";

// The named service binding supplies this handler. No application route calls it.
export async function frozenEvaluation(
  req: Request,
  provider?: Provider & { settings: typeof settings },
) {
  try {
    const path = new URL(req.url).pathname;
    if (path === "/plan" && req.method === "GET") {
      return json({
        pinnedCases,
        arms,
        promptRevision: FROZEN_PROMPT_REVISION,
        settings,
        model: provider?.model ?? null,
      });
    }
    demand(
      path === "/trial" && req.method === "POST",
      404,
      "not_found",
      "Unknown evaluation action.",
    );
    const body = await readBody(req);
    demand(
      Object.keys(body).length === 2 &&
        typeof body.id === "string" &&
        pinnedCases.includes(body.id) &&
        typeof body.arm === "string" &&
        arms.includes(body.arm),
      422,
      "invalid_trial",
      "Choose a pinned case and an evaluation arm.",
    );
    demand(
      provider,
      503,
      "model_unavailable",
      "Free inference has not been verified for this deployment.",
    );
    // Both experimental arms are the same operator. All physical attempts,
    // including structure repairs, debit the production Gate using this identity.
    return json(
      await runLanguageCase(
        provider,
        "frozen-language-v1",
        "evaluation-operator",
        body.id,
        body.arm,
      ),
    );
  } catch (error) {
    return failure(error);
  }
}
