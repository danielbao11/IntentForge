import { createHash } from "node:crypto";
import { interpret, FROZEN_PROMPT_REVISION } from "../server/ai.ts";
import {
  defaultSpec,
  initialRules,
} from "../packages/semantic-engine/index.ts";
import manifest from "./cases/interpretation.json" with { type: "json" };
export { manifest };
export const rows = [...manifest.development, ...manifest.holdout];
export const allCases = Object.freeze(rows.map((row) => row.id));
export const manifestFingerprint = createHash("sha256")
  .update(JSON.stringify(manifest))
  .digest("hex");
export const frozenModel = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export const arms = ["shared-brief", "request-only"];
export const settings = Object.freeze({
  temperature: 0,
  maxOutputTokens: 512,
  responseFormat: "json_object",
});
export function matchingSettings(actual) {
  return (
    actual &&
    Object.keys(actual).length === Object.keys(settings).length &&
    Object.entries(settings).every(([key, value]) => actual[key] === value)
  );
}
export function languageContext(row, arm) {
  if (!arms.includes(arm)) throw Error("Unknown interpretation arm.");
  const sources = [{ id: "request", version: 1, text: row.request }];
  if (arm === "shared-brief")
    sources.push(...structuredClone(manifest.sources));
  return {
    requestId: row.id,
    request: row.request,
    role: "editor",
    head: 1,
    data: {
      dataVersion: 0,
      paidConfirmed: 0,
      freeConfirmed: 0,
      paidQuotedCents: 0,
    },
    spec: defaultSpec(),
    rules: arm === "shared-brief" ? initialRules() : {},
    sources,
    thread: [],
  };
}
export async function runLanguageCase(provider, room, session, id, arm) {
  const row = rows.find((x) => x.id === id);
  if (
    !row ||
    !provider ||
    typeof provider.reserve !== "function" ||
    !provider.model ||
    !matchingSettings(provider.settings)
  )
    throw Error("A verified budgeted provider and manifest case are required.");
  const outcome = await interpret(
    provider,
    room,
    session,
    languageContext(row, arm),
    FROZEN_PROMPT_REVISION,
  );
  return {
    id,
    arm,
    model: provider.model,
    settings,
    promptRevision: FROZEN_PROMPT_REVISION,
    ...outcome,
  };
}
export const pinnedCases = Object.freeze(["hold-06", "hold-10"]);
