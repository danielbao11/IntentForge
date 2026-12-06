import type {
  Alternative,
  DataSummary,
  Decision,
  Field,
  Input,
  Op,
  Proposal,
  RecordQuote,
  Rules,
  Spec,
} from "./types.ts";
import {
  accounting,
  caps,
  exact,
  id,
  object,
  requireValue,
  targetOf,
  validateData,
  validateDecision,
  validateField,
  validateOp,
  validateProposal,
  validateRules,
  validateSources,
  validateSpec,
  whole,
} from "./validation.ts";
import { budgetExpression, priceExpression, satisfies } from "./expression.ts";
export type * from "./types.ts";
export {
  InvalidCandidate,
  validateField,
  validateOp,
  validateSpec,
  caps,
} from "./validation.ts";
export const checkerVersion = "workshop/1.1.0";
function witnessVersion(input: Input) {
  // Earlier exports retain their exact historical comparison and digests.
  return input.resolution ||
    input.restoration ||
    input.rules.budget.sourceVersion !== undefined ||
    input.rules.price.sourceVersion !== undefined
    ? checkerVersion
    : "workshop/1.0.0";
}
export const assumptions =
  "All remaining paid places sell at the candidate price. Existing confirmed quotes stay fixed. Waitlist, fees, refunds, taxes and donations contribute nothing.";
export function defaultSpec(): Spec {
  return {
    schemaVersion: 1,
    title: "Workshop registration",
    capacity: 40,
    freePlaces: 8,
    priceCents: 2500,
    expenseCents: 65000,
    fields: [],
  };
}
export function initialRules(): Rules {
  return {
    budget: { id: "budget-coverage", version: 1, sourceId: "brief" },
    price: {
      id: "ticket-price",
      version: 1,
      sourceId: "brief",
      valueCents: 2500,
    },
  };
}
export function summarize(
  records: readonly RecordQuote[],
  dataVersion: number,
): DataSummary {
  const d = {
    dataVersion,
    paidConfirmed: 0,
    freeConfirmed: 0,
    paidQuotedCents: 0,
  };
  for (const row of records) {
    requireValue(
      ["confirmed", "waitlisted"].includes(row.status) &&
        ["free", "paid"].includes(row.ticketTier),
      "Invalid registration status or tier.",
    );
    whole(
      row.quotedPriceCents,
      "Stored quote",
      row.ticketTier === "free" ? 0 : caps.priceCents,
    );
    if (row.status === "waitlisted") continue;
    if (row.ticketTier === "free") d.freeConfirmed++;
    else {
      d.paidConfirmed++;
      d.paidQuotedCents += row.quotedPriceCents;
    }
  }
  validateData(d);
  return d;
}
export function plan(spec: Spec, data: DataSummary) {
  validateSpec(spec);
  validateData(data);
  accounting(spec, data);
  const paidAllocation = spec.capacity - spec.freePlaces;
  const remainingPaid = paidAllocation - data.paidConfirmed;
  const revenueCents = data.paidQuotedCents + remainingPaid * spec.priceCents;
  return {
    paidAllocation,
    remainingPaid,
    paidQuotedCents: data.paidQuotedCents,
    revenueCents,
    priceCents: spec.priceCents,
    expenseCents: spec.expenseCents,
    paidConfirmed: data.paidConfirmed,
    freeConfirmed: data.freeConfirmed,
    balanceCents: revenueCents - spec.expenseCents,
  };
}
export function canonical(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string")
    return JSON.stringify(value);
  if (typeof value === "number") {
    requireValue(
      Number.isSafeInteger(value),
      "Canonical numbers must be safe integers.",
    );
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (const item of value) parts.push(canonical(item));
    return "[" + parts.join(",") + "]";
  }
  object(value, "canonical object");
  return (
    "{" +
    Object.keys(value)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonical(value[k]))
      .join(",") +
    "}"
  );
}
export async function digest(value: unknown) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical(value)),
  );
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
function order(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function normalized(proposals: Proposal[]): Proposal[] {
  return proposals
    .map((p) => ({
      id: p.id,
      baseHead: p.baseHead,
      sourceIds: [...p.sourceIds].sort(),
      ops: structuredClone(p.ops).sort((a, b) =>
        order(targetOf(a), targetOf(b)),
      ),
    }))
    .sort((a, b) => order(a.id, b.id));
}
function apply(spec: Spec, ops: Op[]) {
  const next = structuredClone(spec);
  for (const op of ops) {
    if (op.op === "addField") next.fields.push(structuredClone(op.field));
    else if (op.target === "title") next.title = op.value;
    else next[op.target] = op.value;
  }
  validateSpec(next);
  return next;
}
function evaluate(
  spec: Spec,
  input: Input,
  ps: Proposal[],
  decision?: Decision,
) {
  const financial = plan(spec, input.data);
  const facts = {
    ...financial,
    acceptedPriceCents: decision?.valueCents ?? input.rules.price.valueCents,
  };
  const budgetOK = satisfies(budgetExpression, facts);
  const priceOK = satisfies(priceExpression, facts);
  const checks = [
    {
      ...input.rules.budget,
      ok: budgetOK,
      expression: structuredClone(budgetExpression),
      comparison: [financial.revenueCents, ">=", spec.expenseCents],
      message: budgetOK
        ? "Modeled revenue covers the stated expense."
        : "Modeled revenue falls below the stated expense.",
    },
    {
      ...input.rules.price,
      ok: priceOK,
      expression: structuredClone(priceExpression),
      comparison: [spec.priceCents, "=", facts.acceptedPriceCents],
      message: priceOK
        ? decision
          ? "The replacement decision matches the candidate price."
          : "The accepted ticket price is preserved."
        : "The ticket price needs an explicit replacement decision.",
    },
  ];
  return {
    ...financial,
    checkerVersion: witnessVersion(input),
    capacity: spec.capacity,
    freePlaces: spec.freePlaces,
    dataVersion: input.data.dataVersion,
    assumptions,
    checks,
    ok: budgetOK && priceOK,
    affectedFields: ps.flatMap((p) => p.ops.map(targetOf)).sort(),
    sourceIds: [...new Set(ps.flatMap((p) => p.sourceIds))].sort(),
    proposalIds: ps.map((p) => p.id),
  };
}
function referenceAlternatives(s: Spec, data: DataSummary): Alternative[] {
  const current = plan(s, data);
  if (current.balanceCents >= 0) return [];
  const options: Alternative[] = [];
  // Price alternatives use whole dollars, matching the workshop price convention.
  // All revenue and thresholds retain cent precision.
  function add(
    target: Alternative["target"],
    value: number,
    decisionLabel: string,
  ) {
    if (
      !Number.isSafeInteger(value) ||
      value < 0 ||
      value > caps[target] ||
      value === s[target]
    )
      return;
    const trial = { ...s, [target]: value };
    if (
      trial.freePlaces < data.freeConfirmed ||
      trial.freePlaces > trial.capacity - data.paidConfirmed
    )
      return;
    const balanceCents = plan(trial, data).balanceCents;
    if (balanceCents >= 0)
      options.push({ target, value, balanceCents, decisionLabel });
  }
  if (current.remainingPaid > 0)
    add(
      "priceCents",
      100 *
        Math.ceil(
          (s.expenseCents - data.paidQuotedCents) /
            (100 * current.remainingPaid),
        ),
      "Replace the accepted paid ticket price",
    );
  add("expenseCents", current.revenueCents, "Revise the requested expense");
  if (s.priceCents > 0)
    add(
      "freePlaces",
      s.capacity -
        data.paidConfirmed -
        Math.ceil((s.expenseCents - data.paidQuotedCents) / s.priceCents),
      "Revise the requested free allocation",
    );
  return options;
}
function structural(input: Input) {
  whole(input.head, "Application revision");
  validateSpec(input.spec);
  validateData(input.data);
  // Restore may submit a historical spec and an empty patch list, so the final
  // allocation must be checked even when no operation touches a seat setting.
  object(input.sourceVersions, "source versions");
  requireValue(
    Object.keys(input.sourceVersions).length <= 500,
    "Too many source versions.",
  );
  for (const [key, v] of Object.entries(input.sourceVersions)) {
    id(key, "source ID");
    whole(v, "Source version", Number.MAX_SAFE_INTEGER, 1);
  }
  validateRules(input.rules, input.sourceVersions);
  requireValue(
    Array.isArray(input.proposals) && input.proposals.length <= 3,
    "Select at most three proposals.",
  );
  for (const p of input.proposals)
    validateProposal(p, input.head, input.sourceVersions);
  const ps = normalized(input.proposals);
  requireValue(
    new Set(ps.map((p) => p.id)).size === ps.length,
    "Duplicate proposal ID.",
  );
  const ops = ps.flatMap((p) => p.ops);
  requireValue(
    ops.length <= 12,
    "A candidate supports at most 12 total operations.",
  );
  requireValue(
    new Set(ops.map(targetOf)).size === ops.length,
    "Overlapping edits require an explicit revised proposal.",
  );
  let spec = apply(input.spec, ops);
  if (input.restoration) {
    const r = input.restoration;
    exact(r, ["revision", "proposalId", "sourceIds", "spec"], "restoration");
    requireValue(
      !ps.length && !input.resolution,
      "Review a restoration separately.",
    );
    whole(r.revision, "Restored revision", input.head - 1, 1);
    id(r.proposalId, "restoration proposal ID");
    validateSources(r.sourceIds, input.sourceVersions);
    validateSpec(r.spec);
    spec = structuredClone(r.spec);
  }
  if (input.resolution) {
    const r = input.resolution;
    exact(r, ["target", "value"], "resolution");
    requireValue(
      ps.length > 0 &&
        ["priceCents", "expenseCents", "freePlaces"].includes(r.target),
      "A resolution must adjust a supported setting on a selected request.",
    );
    const op: Op = { op: "set", target: r.target, value: r.value };
    validateOp(op);
    requireValue(
      ops.length < 12 || ops.some((o) => targetOf(o) === r.target),
      "A candidate supports at most 12 total operations.",
    );
    spec = apply(spec, [op]);
  }
  accounting(spec, input.data);
  if (input.decision !== undefined && input.decision !== null)
    validateDecision(input.decision, input.rules, spec);
  const aloneSpecs = ps.map((p) => apply(input.spec, p.ops));
  for (const alone of aloneSpecs) accounting(alone, input.data);
  return { ps, spec, aloneSpecs };
}
// Isolated baseline runner only calls this projection. The production server
// calls check() and has no switch for bypassing accepted requirements.
export function inspectStructure(input: Input) {
  return structural(input).spec;
}
function freezeEvidence(value: unknown) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return;
  for (const child of Object.values(value)) freezeEvidence(child);
  Object.freeze(value);
}
function restoredTargets(current: Spec, restored: Spec) {
  const settings = [
    "title",
    "capacity",
    "freePlaces",
    "priceCents",
    "expenseCents",
  ] as const;
  const affected: string[] = settings.filter(
    (key) => current[key] !== restored[key],
  );
  const ids = new Set(
    [...current.fields, ...restored.fields].map((field) => field.id),
  );
  for (const fieldId of ids) {
    const before = current.fields.findIndex((field) => field.id === fieldId);
    const after = restored.fields.findIndex((field) => field.id === fieldId);
    if (
      before !== after ||
      canonical(current.fields[before]) !== canonical(restored.fields[after])
    )
      affected.push("field." + fieldId);
  }
  return affected.sort();
}
export function check(input: Input) {
  const { ps, spec, aloneSpecs } = structural(input);
  const { resolution, restoration: restored, ...submitted } = input;
  const base = evaluate(input.spec, submitted, []);
  const individual = ps.map((p, index) => {
    const alone = aloneSpecs[index];
    const d =
      !resolution &&
      input.decision &&
      p.ops.some((op) => op.op === "set" && op.target === "priceCents")
        ? input.decision
        : undefined;
    const result = evaluate(alone, submitted, [p], d);
    return { ...result, proposalId: p.id };
  });
  const witness = evaluate(spec, input, ps, input.decision);
  if (input.resolution) {
    witness.affectedFields = [
      ...new Set([...witness.affectedFields, input.resolution.target]),
    ].sort();
  }
  if (restored) {
    witness.affectedFields = restoredTargets(input.spec, spec);
    witness.proposalIds = [restored.proposalId];
    witness.sourceIds = [...restored.sourceIds].sort();
    individual.push({ ...witness, proposalId: restored.proposalId });
  }
  const candidate = {
    schemaVersion: 1,
    baseHead: input.head,
    baseSpec: structuredClone(input.spec),
    proposals: ps,
    spec,
    decision: structuredClone(input.decision ?? null),
    ...(input.resolution ? { resolution: { ...input.resolution } } : {}),
    ...(restored
      ? {
          restoration: {
            revision: restored.revision,
            proposalId: restored.proposalId,
            sourceIds: [...restored.sourceIds].sort(),
          },
        }
      : {}),
  };
  const evidence = {
    checkerVersion: witness.checkerVersion,
    candidate,
    rules: structuredClone(input.rules),
    sourceVersions: { ...input.sourceVersions },
    data: { ...input.data },
    witness,
  };
  freezeEvidence(evidence);
  return {
    ok: witness.ok,
    spec,
    base,
    individual,
    witness,
    alternatives: referenceAlternatives(spec, input.data),
    candidate,
    evidence,
  };
}
export function portable(input: Input) {
  check(input);
  // Only the replayable, typed slice crosses the export boundary. Rewrite every
  // identifier and free-text label, even for private drafts in a local room.
  const alias = new Map<string, string>();
  const names = new Map<string, string>();
  const sources: Record<string, number> = {};
  function source(key: string) {
    if (!alias.has(key)) alias.set(key, `source-${alias.size + 1}`);
    const redacted = alias.get(key)!;
    sources[redacted] = input.sourceVersions[key];
    return redacted;
  }
  function field(f: Field): Field {
    validateField(f);
    // Operations are sorted by field ID. Keep the order of up to 12 questions
    // when the redacted operations are normalized again during replay.
    if (!names.has(f.id))
      names.set(f.id, "question-" + String(names.size + 1).padStart(2, "0"));
    return {
      ...f,
      id: names.get(f.id)!,
      label: "Optional question",
      options: f.options.map((_, i) => `Option ${i + 1}`),
    };
  }
  const rules = structuredClone(input.rules);
  rules.budget.sourceId = source(rules.budget.sourceId);
  rules.price.sourceId = source(rules.price.sourceId);
  const safe: Input = {
    head: input.head,
    rules,
    sourceVersions: sources,
    data: { ...input.data },
    spec: {
      ...input.spec,
      title: "Workshop registration",
      fields: input.spec.fields.map(field),
    },
    proposals: normalized(input.proposals).map((p, i) => ({
      ...p,
      id: `proposal-${i + 1}`,
      sourceIds: p.sourceIds.map(source),
      ops: p.ops.map((op) =>
        op.op === "addField"
          ? { op: "addField", field: field(op.field) }
          : op.target === "title"
            ? { ...op, value: "Revised workshop title" }
            : op,
      ),
    })),
  };
  if (input.decision)
    safe.decision = {
      ...input.decision,
      rationale: "Explicit fictional replacement of the prior price decision.",
    };
  if (input.resolution) safe.resolution = { ...input.resolution };
  if (input.restoration) {
    const historical = input.restoration.spec;
    safe.restoration = {
      revision: input.restoration.revision,
      proposalId: "restoration-1",
      sourceIds: input.restoration.sourceIds.map(source),
      spec: {
        ...historical,
        title:
          historical.title === input.spec.title
            ? safe.spec.title
            : "Earlier workshop title",
        fields: historical.fields.map((f) => {
          const redacted = field(f);
          const before = input.spec.fields.find((b) => b.id === f.id);
          if (!before) return redacted;
          if (before.label !== f.label)
            redacted.label = "Earlier question label";
          redacted.options = f.options.map((option, i) => {
            const oldIndex = before.options.indexOf(option);
            return oldIndex === -1
              ? `Earlier option ${i + 1}`
              : `Option ${oldIndex + 1}`;
          });
          return redacted;
        }),
      },
    };
  }
  const { base, individual, candidate, witness, evidence } = check(safe);
  return {
    format:
      witness.checkerVersion === checkerVersion
        ? "intentforge-counterexample/v3"
        : "intentforge-counterexample/v2",
    input: safe,
    expected: {
      candidate,
      base,
      individual,
      witness,
      sourceVersions: evidence.sourceVersions,
    },
  };
}
