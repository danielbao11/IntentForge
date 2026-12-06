import {
  dailyInferenceLimits,
  reserveAttempt,
  type Store,
} from "../server/store.ts";
import { attemptReservation } from "./model-input.ts";

export const frozenAllowanceDay = "2026-12-06";
export const frozenRoom = "frozen-language-v1";
export const frozenOperator = "evaluation-operator";

export function frozenBudgetPolicy(authorizedDay?: string, time = Date.now()) {
  const elevated =
    authorizedDay === frozenAllowanceDay &&
    new Date(time).toISOString().slice(0, 10) === frozenAllowanceDay;
  return {
    revision: "frozen-budget/1",
    elevatedUtcDay: elevated ? frozenAllowanceDay : null,
    ...dailyInferenceLimits,
    ...(elevated
      ? {
          roomAttempts: dailyInferenceLimits.globalAttempts,
          sessionAttempts: dailyInferenceLimits.globalAttempts,
        }
      : {}),
    estimatedNeuronsPerAttempt: attemptReservation,
  };
}

// Only the private service binding executes this fixed corpus. Retain the
// historic actor, room, UTC bucket and global coordinator for every dispatch.
export function reserveFrozenAttempt(
  store: Store,
  authorizedDay?: string,
  time = Date.now(),
) {
  const policy = frozenBudgetPolicy(authorizedDay, time);
  reserveAttempt(
    store,
    frozenRoom,
    frozenOperator,
    attemptReservation,
    time,
    policy,
  );
}
