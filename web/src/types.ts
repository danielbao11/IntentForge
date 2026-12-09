import {
  plan as evaluatePlan,
  summarize,
} from "../../packages/semantic-engine/index.ts";
import type { check } from "../../packages/semantic-engine/index.ts";
import type { Spec, Field } from "../../packages/semantic-engine/types.ts";
import { adoptedSource } from "../../packages/semantic-engine/rule-source.ts";
export type { Spec, Field } from "../../packages/semantic-engine/types.ts";
export function questionChanges(before: Spec | undefined, after: Spec) {
  const oldFields = before?.fields ?? [];
  const ids = new Set([...oldFields, ...after.fields].map((field) => field.id));
  return [...ids].flatMap((id) => {
    const previous = oldFields.find((f) => f.id === id);
    const current = after.fields.find((f) => f.id === id);
    if (
      previous &&
      current &&
      previous.label === current.label &&
      previous.required === current.required &&
      JSON.stringify(previous.options) === JSON.stringify(current.options)
    )
      return [];
    return [
      {
        id,
        label: (current ?? previous)!.label,
        current,
        action: !previous
          ? "Added to form"
          : !current
            ? "Removed from form"
            : "Question changed",
      },
    ];
  });
}
export type Actor = {
  id: string;
  name: string;
  role: "owner" | "editor" | "viewer";
};
export type Target =
  | "capacity"
  | "freePlaces"
  | "priceCents"
  | "expenseCents"
  | "title";
export type Op =
  | { op: "set"; target: Target; value: number | string }
  | { op: "addField"; field: Field };
export type Proposal = {
  id: string;
  author: Actor;
  request: string;
  interpretation: string;
  sourceIds: string[];
  ops: Op[];
  mode: string;
  status: string;
  baseHead: number;
  parentId?: string;
  restoreHead?: number;
  sourceVersions: Record<string, number>;
  anchors?: { sourceId: string; quote: string }[];
  priceConfirmation?: {
    literal: string;
    previousCents: number;
    assignedIndividualRateFrom?: "group" | "unclear";
  };
  inference?: { choices?: string[]; attempts?: { readback?: string }[] };
  rationale?: string;
  createdAt: number;
};
export type Source = {
  id: string;
  version: number;
  title: string;
  text: string;
  hash: string;
};
export type Rules = {
  budget: { id: string; version: number; sourceId: string };
  price: { id: string; version: number; sourceId: string; valueCents: number };
};
export type Registration = {
  id: string;
  requestKey?: string;
  name: string;
  ticketTier: "paid" | "free";
  status: "confirmed" | "waitlisted";
  answers: Record<string, string>;
  creationRevision: number;
  quotedPriceCents: number;
};
export type RegistrationInput = Pick<
  Registration,
  "name" | "ticketTier" | "answers" | "quotedPriceCents"
> & { head: number };
export type Room = {
  roomId: string;
  actor: Actor;
  mode: string;
  expiresAt: string | number;
  head: number;
  dataVersion: number;
  seq: number;
  spec: Spec;
  rules: Rules;
  sources: Source[];
  sourceHistory: Source[];
  access?: { id: string; name: string; role: string; expiresAt?: number }[];
  proposals: Proposal[];
  comments: {
    id: string;
    proposalId: string;
    author: Actor;
    kind: string;
    text: string;
    createdAt: string;
  }[];
  registrations: Registration[];
  revisions: {
    head: number;
    parentHead: number | null;
    spec: Spec;
    rules: Rules;
    sourceVersions: Record<string, number>;
    summary: string;
    rationale: string;
    proposalIds: string[];
    actor?: Actor;
    createdAt: string;
  }[];
  ai: { available: boolean; reason: string };
};
export function sourcesChanged(versions: Record<string, number>, room: Room) {
  return Object.entries(versions).some(
    ([id, version]) =>
      room.sources.find((source) => source.id === id)?.version !== version,
  );
}
export function canPreview(proposal: Proposal, room: Room) {
  return (
    proposal.status === "pending" &&
    proposal.baseHead === room.head &&
    !sourcesChanged(proposal.sourceVersions, room)
  );
}
export function acceptedRuleSource(
  room: Pick<Room, "revisions" | "sourceHistory">,
  key: keyof Rules,
  head: number,
): Source | undefined {
  const rule = room.revisions.find((revision) => revision.head === head)?.rules[
    key
  ];
  if (rule) return adoptedSource(room.revisions, room.sourceHistory, key, rule);
}
export type Witness = {
  balanceCents: number;
  revenueCents: number;
  remainingPaid: number;
  paidQuotedCents: number;
  priceCents: number;
  expenseCents: number;
  paidConfirmed: number;
  freeConfirmed: number;
  assumptions: string | string[];
  checks: {
    id: string;
    version: number;
    sourceId: string;
    ok: boolean;
    message: string;
  }[];
  affectedFields: string[];
  sourceIds: string[];
  proposalIds: string[];
};
export type Alternative = "price" | "expense" | "free";
export type Selection = {
  proposalIds: string[];
  alternative?: Alternative;
  alternativeValue?: number;
  replacePrice?: boolean;
  rationale?: string;
};
export type Preview = {
  candidate: ReturnType<typeof check>["candidate"];
  alternativeValue?: number;
  base: Witness;
  evidence: {
    data: { dataVersion: number };
    sourceVersions: Record<string, number>;
  };
  ok: boolean;
  spec: Spec;
  baseHead: number;
  candidateHash: string;
  evidenceHash: string;
  individual: (Pick<
    Witness,
    | "balanceCents"
    | "revenueCents"
    | "expenseCents"
    | "paidConfirmed"
    | "remainingPaid"
  > & { proposalId: string; ok: boolean })[];
  witness: Witness;
  alternatives: {
    target: "priceCents" | "freePlaces" | "expenseCents";
    value: number;
    balanceCents: number;
    decisionLabel: string;
  }[];
};
export type Review = {
  result: Preview;
  selection: Selection;
  approvalId?: string;
};
export type Session = { roomId: string; token: string };
export const money = (cents: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
export const balance = (n: number) =>
  (n > 0 ? "+" : n < 0 ? "−" : "") + money(Math.abs(n));
export function projectedBalance(cents: number) {
  if (cents === 0) return "Break even";
  return money(Math.abs(cents)) + (cents > 0 ? " to spare" : " short");
}
export const label: Record<Target, string> = {
  capacity: "Total places",
  freePlaces: "Free places",
  priceCents: "Paid ticket",
  expenseCents: "Planned cost",
  title: "Workshop title",
};
export function term(target: Target, value: string | number) {
  return target.endsWith("Cents") ? money(Number(value)) : String(value);
}
export function shortTitle(p: Proposal) {
  const op = p.ops[0];
  if (!op)
    return p.status === "clarification"
      ? "Clarification requested"
      : p.restoreHead !== undefined
        ? "Restore revision " + p.restoreHead
        : p.request;
  if (op.op === "addField") return "Add " + op.field.label.toLowerCase();
  if (p.ops.length > 1) return p.interpretation || p.request;
  switch (op.target) {
    case "freePlaces":
      return op.value + " free places";
    case "capacity":
      return op.value + " total places";
    case "expenseCents":
      return money(Number(op.value)) + " planned cost";
    case "priceCents":
      return money(Number(op.value)) + " paid ticket";
    default:
      return String(op.value);
  }
}
export function plan(spec: Spec, records: Registration[]) {
  return evaluatePlan(spec, summarize(records, 0));
}
