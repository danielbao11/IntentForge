import {
  dailyInferenceLimits,
  reserveWithinLimits,
  type Store,
} from "../server/store.ts";
import { attemptReservation } from "./model-input.ts";

export const frozenAllowanceDay = "2026-12-06";
export const frozenCompletionElection = "finish-frozen-study";
export const frozenRoom = "frozen-language-v1";
export const frozenOperator = "evaluation-operator";

export function frozenBudgetPolicy(
  authorizedDay?: string,
  time = Date.now(),
  election?: string,
) {
  const elevated =
    authorizedDay === frozenAllowanceDay &&
    new Date(time).toISOString().slice(0, 10) === frozenAllowanceDay &&
    (election === undefined || election === frozenCompletionElection);
  if (elevated && election === frozenCompletionElection) {
    // The shared ledger already holds 30 debits. Eighteen remaining slots
    // and one extra physical attempt fit below the nominal daily free limit.
    const attempts = 49;
    return {
      revision: "frozen-budget/2",
      election: frozenCompletionElection,
      elevatedUtcDay: frozenAllowanceDay,
      globalAttempts: attempts,
      globalEstimatedNeurons: attempts * attemptReservation,
      roomAttempts: attempts,
      sessionAttempts: attempts,
      estimatedNeuronsPerAttempt: attemptReservation,
    };
  }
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
  election?: string,
) {
  const policy = frozenBudgetPolicy(authorizedDay, time, election);
  reserveWithinLimits(
    store,
    frozenRoom,
    frozenOperator,
    attemptReservation,
    time,
    policy,
  );
}
