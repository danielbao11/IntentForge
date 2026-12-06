export type NumericTarget =
  | "capacity"
  | "freePlaces"
  | "priceCents"
  | "expenseCents";
export type Field = {
  id: string;
  label: string;
  kind: "select";
  required: false;
  options: string[];
};
export interface Spec {
  schemaVersion: 1;
  title: string;
  capacity: number;
  freePlaces: number;
  priceCents: number;
  expenseCents: number;
  fields: Field[];
}
export type Op =
  | { op: "set"; target: NumericTarget; value: number }
  | { op: "set"; target: "title"; value: string }
  | { op: "addField"; field: Field };
export interface Proposal {
  id: string;
  baseHead: number;
  sourceIds: string[];
  ops: Op[];
}
export interface RuleRef {
  id: string;
  version: number;
  sourceId: string;
  /** Source at adoption. Older standalone fixtures record only the observed source version. */
  sourceVersion?: number;
}
export interface Rules {
  budget: RuleRef;
  price: RuleRef & { valueCents: number };
}
export interface Decision {
  ruleId: "ticket-price";
  fromVersion: number;
  valueCents: number;
  rationale: string;
}
export interface DataSummary {
  dataVersion: number;
  paidConfirmed: number;
  freeConfirmed: number;
  paidQuotedCents: number;
}
export interface Input {
  head: number;
  spec: Spec;
  rules: Rules;
  data: DataSummary;
  proposals: Proposal[];
  sourceVersions: Record<string, number>;
  decision?: Decision;
  // Organizer choices are separate from the independently submitted requests.
  resolution?: Pick<Alternative, "target" | "value">;
  restoration?: {
    revision: number;
    proposalId: string;
    sourceIds: string[];
    spec: Spec;
  };
}
export interface RecordQuote {
  status: "confirmed" | "waitlisted";
  ticketTier: "free" | "paid";
  quotedPriceCents: number;
}
export interface Alternative {
  target: "priceCents" | "expenseCents" | "freePlaces";
  value: number;
  balanceCents: number;
  decisionLabel: string;
}
