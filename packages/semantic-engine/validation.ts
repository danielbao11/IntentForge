import type {
  DataSummary,
  Decision,
  Field,
  Op,
  Proposal,
  Rules,
  Spec,
} from "./types.ts";

export class InvalidCandidate extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidCandidate";
  }
}
export function requireValue(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) throw new InvalidCandidate(message);
}
export function whole(
  value: unknown,
  label: string,
  max = Number.MAX_SAFE_INTEGER,
  min = 0,
): asserts value is number {
  requireValue(
    typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= min &&
      value <= max,
    `${label} must be a whole number between ${min} and ${max}.`,
  );
}
export function object(
  value: unknown,
  label: string,
): asserts value is Record<string, unknown> {
  requireValue(
    value !== null &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      (Object.getPrototypeOf(value) === Object.prototype ||
        Object.getPrototypeOf(value) === null),
    `Invalid ${label}.`,
  );
}
export function exact(value: unknown, keys: string[], label: string) {
  object(value, label);
  requireValue(
    Object.keys(value).length === keys.length &&
      keys.every((k) => Object.hasOwn(value, k)),
    `Unexpected or missing ${label} fields.`,
  );
}
export function string(
  value: unknown,
  label: string,
  max: number,
): asserts value is string {
  requireValue(
    typeof value === "string" &&
      value.trim().length > 0 &&
      value.length <= max &&
      !/[\u0000-\u001f\u007f]/.test(value),
    `Invalid ${label}.`,
  );
}
const forbidden = new Set([
  ...Object.getOwnPropertyNames(Object.prototype),
  "prototype",
]);
export function id(value: unknown, label: string) {
  string(value, label, 96);
  requireValue(
    /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(value) && !forbidden.has(value),
    `Invalid ${label}.`,
  );
}
export const caps = {
  capacity: 10000,
  freePlaces: 10000,
  priceCents: 10_000_000,
  expenseCents: 100_000_000,
};
const reserved = new Set([
  "id",
  "name",
  "attendee",
  "ticketTier",
  "tier",
  "email",
  "status",
  "answers",
  "quotedPriceCents",
  "creationRevision",
]);
export function validateField(f: Field) {
  exact(f, ["id", "label", "kind", "required", "options"], "custom field");
  id(f.id, "field ID");
  requireValue(
    /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(f.id) && !reserved.has(f.id),
    "Choose a different field ID.",
  );
  string(f.label, "field label", 80);
  requireValue(
    f.required === false && f.kind === "select",
    "Only optional dropdowns are supported.",
  );
  requireValue(
    Array.isArray(f.options) && f.options.length >= 2 && f.options.length <= 12,
    "Provide 2 to 12 dropdown choices.",
  );
  f.options.forEach((s) => string(s, "dropdown choice", 80));
  requireValue(
    new Set(f.options.map((s) => s.trim().toLowerCase())).size ===
      f.options.length,
    "Dropdown choices must be distinct.",
  );
}
export function validateSpec(s: Spec) {
  exact(
    s,
    [
      "schemaVersion",
      "capacity",
      "freePlaces",
      "priceCents",
      "expenseCents",
      "title",
      "fields",
    ],
    "application",
  );
  requireValue(
    s.schemaVersion === 1,
    "Unsupported application schema version.",
  );
  string(s.title, "title", 120);
  whole(s.capacity, "Capacity", caps.capacity, 1);
  whole(s.freePlaces, "Free places", caps.freePlaces);
  whole(s.priceCents, "Paid ticket price", caps.priceCents);
  whole(s.expenseCents, "Expense", caps.expenseCents);
  requireValue(s.freePlaces <= s.capacity, "Free places exceed capacity.");
  requireValue(
    Array.isArray(s.fields) && s.fields.length <= 12,
    "A workshop supports up to 12 custom fields.",
  );
  s.fields.forEach(validateField);
  requireValue(
    new Set(s.fields.map((f) => f.id)).size === s.fields.length,
    "A field ID is already in use.",
  );
}
export function validateData(d: DataSummary) {
  exact(
    d,
    ["dataVersion", "paidConfirmed", "freeConfirmed", "paidQuotedCents"],
    "record summary",
  );
  whole(d.dataVersion, "Record version");
  whole(d.paidConfirmed, "Confirmed paid places", caps.capacity);
  whole(d.freeConfirmed, "Confirmed free places", caps.capacity);
  whole(
    d.paidQuotedCents,
    "Stored paid quotes",
    d.paidConfirmed * caps.priceCents,
  );
}
export function accounting(s: Spec, d: DataSummary) {
  requireValue(
    d.freeConfirmed <= s.freePlaces,
    "Free allocation is below existing confirmed free places.",
  );
  requireValue(
    d.paidConfirmed <= s.capacity - s.freePlaces,
    "Paid allocation is below existing confirmed paid places.",
  );
}
export function validateOp(op: Op) {
  object(op, "operation");
  if (op.op === "addField") {
    exact(op, ["op", "field"], "add-field operation");
    validateField(op.field);
    return;
  }
  exact(op, ["op", "target", "value"], "set operation");
  requireValue(op.op === "set", "Unsupported operation.");
  if (op.target === "title") {
    string(op.value, "title", 120);
    return;
  }
  requireValue(
    typeof op.target === "string" && Object.hasOwn(caps, op.target),
    "Unsupported setting.",
  );
  whole(op.value, op.target, caps[op.target], op.target === "capacity" ? 1 : 0);
}
export function targetOf(op: Op) {
  return op.op === "set" ? op.target : `field.${op.field.id}`;
}
export function validateProposal(
  p: Proposal,
  head: number,
  refs: Record<string, number>,
) {
  // The authority may attach a requester and discussion metadata. Only these
  // projected fields participate in evaluation and the candidate identity.
  object(p, "proposal");
  id(p.id, "proposal ID");
  requireValue(
    p.baseHead === head,
    "Proposal is stale. Review it against the current revision.",
  );
  requireValue(
    Array.isArray(p.ops) && p.ops.length > 0 && p.ops.length <= 8,
    "A proposal supports 1 to 8 operations.",
  );
  p.ops.forEach(validateOp);
  validateSources(p.sourceIds, refs);
}
export function validateSources(
  sourceIds: string[],
  refs: Record<string, number>,
) {
  requireValue(
    Array.isArray(sourceIds) && sourceIds.length > 0 && sourceIds.length <= 8,
    "A proposal needs 1 to 8 source references.",
  );
  sourceIds.forEach((s) => {
    id(s, "source ID");
    requireValue(Object.hasOwn(refs, s), "Unknown source reference.");
  });
  requireValue(
    new Set(sourceIds).size === sourceIds.length,
    "Duplicate source reference.",
  );
}
export function validateRules(r: Rules, refs: Record<string, number>) {
  exact(r, ["price", "budget"], "accepted rules");
  const refKeys = (rule: Rules[keyof Rules]) => [
    "id",
    "version",
    "sourceId",
    ...(rule?.sourceVersion === undefined ? [] : ["sourceVersion"]),
  ];
  exact(r.budget, refKeys(r.budget), "budget rule");
  exact(r.price, [...refKeys(r.price), "valueCents"], "ticket-price rule");
  requireValue(
    r.budget.id === "budget-coverage" && r.price.id === "ticket-price",
    "Unsupported accepted rule.",
  );
  whole(r.price.valueCents, "Accepted price", caps.priceCents);
  for (const rule of [r.budget, r.price]) {
    whole(rule.version, "Rule version", Number.MAX_SAFE_INTEGER, 1);
    id(rule.sourceId, "rule source");
    requireValue(
      Object.hasOwn(refs, rule.sourceId),
      "Missing accepted rule source.",
    );
    if (rule.sourceVersion !== undefined)
      whole(
        rule.sourceVersion,
        "Source version at rule adoption",
        refs[rule.sourceId],
        1,
      );
  }
}
export function validateDecision(d: Decision, r: Rules, spec: Spec) {
  exact(
    d,
    ["ruleId", "fromVersion", "valueCents", "rationale"],
    "decision replacement",
  );
  requireValue(
    d.ruleId === r.price.id && d.fromVersion === r.price.version,
    "Review the current price decision before replacing it.",
  );
  requireValue(
    d.valueCents === spec.priceCents && d.valueCents !== r.price.valueCents,
    "Price decision must match the revised application price.",
  );
  string(d.rationale, "decision rationale", 800);
}
