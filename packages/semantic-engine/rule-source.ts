import type { Rules } from "./types.ts";

/** A mutable brief can change without adopting a new business decision. */
export function adoptedSource<S extends { id: string; version: number }>(
  revisions: readonly {
    head: number;
    rules: Rules;
    sourceVersions?: Record<string, number>;
  }[],
  history: readonly S[],
  key: keyof Rules,
  rule: Rules[keyof Rules],
): S | undefined {
  const adopted = revisions.find(
    ({ rules }) =>
      rules[key].id === rule.id &&
      rules[key].version === rule.version &&
      rules[key].sourceId === rule.sourceId,
  );
  if (!adopted) return;
  // v1.0.0 created a new immutable decision document in the adoption
  // transaction, after collecting its other source pins.
  const version =
    adopted.sourceVersions?.[rule.sourceId] ??
    (rule.sourceId === "decision-" + adopted.head ? 1 : undefined);
  return history.find((s) => s.id === rule.sourceId && s.version === version);
}
