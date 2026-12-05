import { portable } from "../packages/semantic-engine/index.ts";
import type {
  Input,
  Proposal as Patch,
  Op,
  Decision,
} from "../packages/semantic-engine/types.ts";
import { demand } from "./store.ts";
import {
  dataSummary,
  checkVersionLineage,
  versions,
  problemFreeCheck,
  fingerprint,
  type State,
  type Selection,
} from "./model.ts";

export type ReviewSelection = Selection & {
  alternativeValue?: number;
  replacePrice?: boolean;
};
export function prepare(s: State, selection: ReviewSelection) {
  const { proposalIds, alternative } = selection;
  demand(
    Array.isArray(proposalIds) &&
      proposalIds.length >= 1 &&
      proposalIds.length <= 3 &&
      new Set(proposalIds).size === proposalIds.length,
    422,
    "invalid_selection",
    "Select one to three distinct requests.",
  );
  const items = [...proposalIds].sort().map((key) => {
    const p = s.proposals.find((x) => x.id === key);
    demand(p, 404, "proposal_missing", "This proposal was not found.");
    checkVersionLineage(s, p);
    demand(
      p.status === "pending" && p.baseHead === s.head,
      409,
      "stale_proposal",
      "This proposal needs a fresh review against the accepted revision.",
    );
    demand(
      fingerprint(p.sourceVersions) === fingerprint(versions(s, p.sourceIds)),
      409,
      "stale_source",
      "A source changed. Refresh the proposal to review the new version.",
    );
    return p;
  });
  const restored = items.find((p) => p.restoreHead !== undefined);
  demand(
    !restored || (items.length === 1 && !alternative),
    422,
    "invalid_selection",
    "Review a restoration separately.",
  );
  const rationale = selection.rationale ?? restored?.rationale;
  const originalSpec = restored
    ? s.revisions.find((r) => r.head === restored.restoreHead)!.spec
    : s.spec;
  const refs = versions(
    s,
    items.flatMap((x) => x.sourceIds),
  );
  const patches: Patch[] = items
    .filter((x) => x !== restored)
    .map(({ id, baseHead, sourceIds, ops }) => ({
      id,
      baseHead,
      sourceIds,
      ops: structuredClone(ops),
    }));
  const input: Input = {
    head: s.head,
    spec: originalSpec,
    rules: s.rules,
    data: dataSummary(s),
    sourceVersions: refs,
    proposals: patches,
  };
  let preliminary = problemFreeCheck(input);
  let pinned: number | undefined;
  if (alternative) {
    const target = (
      {
        price: "priceCents",
        expense: "expenseCents",
        free: "freePlaces",
      } as const
    )[alternative];
    demand(target, 422, "invalid_alternative", "Unknown decision alternative.");
    pinned =
      selection.alternativeValue ??
      preliminary.alternatives.find((x) => x.target === target)?.value;
    demand(
      typeof pinned === "number" && Number.isSafeInteger(pinned),
      422,
      "invalid_alternative",
      "This alternative is unavailable at the current quantities.",
    );
    const op: Op = { op: "set", target, value: pinned };
    const existing = patches.find((p) =>
      p.ops.some((x) => x.op === "set" && x.target === target),
    );
    if (existing) {
      existing.id += "-alternative";
      existing.ops = existing.ops.map((x) =>
        x.op === "set" && x.target === target ? op : x,
      );
    } else {
      // A derived, explicitly reviewed bundle still obeys the engine's selection/operation limits.
      if (patches.length === 3) {
        patches[2].id += "-alternative";
        patches[2].ops.push(op);
      } else
        patches.push({
          id: "resolution-" + alternative,
          baseHead: s.head,
          sourceIds: [s.rules.price.sourceId],
          ops: [op],
        });
    }
    preliminary = problemFreeCheck(input);
  }
  let decision: Decision | undefined;
  if (
    preliminary.spec.priceCents !== s.rules.price.valueCents &&
    (alternative === "price" || restored || selection.replacePrice === true)
  ) {
    decision = {
      ruleId: "ticket-price",
      fromVersion: s.rules.price.version,
      valueCents: preliminary.spec.priceCents,
      rationale:
        rationale ||
        "Hypothetical price replacement pending organizer rationale.",
    };
    input.decision = decision;
  }
  const result = decision ? problemFreeCheck(input) : preliminary;
  const bundle = {
    engine: result.candidate,
    proposalIds: [...proposalIds].sort(),
    restoredFrom: restored?.restoreHead ?? null,
    alternative: alternative ?? null,
    rationale: rationale ?? null,
  };
  const candidateHash = fingerprint(bundle),
    evidenceHash = fingerprint({ candidateHash, evidence: result.evidence });
  return {
    input,
    decision,
    result,
    bundle,
    selection: {
      ...selection,
      ...(rationale ? { rationale } : {}),
      ...(pinned === undefined ? {} : { alternativeValue: pinned }),
    },
    view: {
      ...result,
      candidateHash,
      evidenceHash,
      baseHead: s.head,
      ...(pinned === undefined ? {} : { alternativeValue: pinned }),
    },
  };
}
export function exportReview(s: State, selection: ReviewSelection) {
  return portable(prepare(s, selection).input);
}
