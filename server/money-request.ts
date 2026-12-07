import type { Op } from "../packages/semantic-engine/types.ts";

import {
  citedMoney,
  dollars,
  money,
  parseCents,
} from "../packages/semantic-engine/quoted-usd.ts";
export { citedMoney } from "../packages/semantic-engine/quoted-usd.ts";

type Target = "priceCents" | "expenseCents";
const marker = /(?:\$|\bUSD\b)\s*[+−-]?[.\d]|\d\s*(?:USD|dollars?)\b/i;
const subject = String.raw`(?:(?:planned|updated|total|new|workshop|paid)\s+)*(?:(?:workshop\s+)?(?:expenses?|costs?)|(?:paid\s+)?tickets?(?:\s+prices?)?|(?:ticket\s+)?prices?)`;
const prefix = String.raw`^(?:(?:please|also|and|then|can\s+(?:we|you))\s+)*(?:(?:set|update|change|revise|make|raise|lower|increase|decrease|adjust|price)\s+)?(?:the\s+|our\s+)?`;
const assignment = new RegExp(
  prefix +
    `(?<target>${subject})` +
    String.raw`\s*(?:(?:should\s+be|will\s+be|to|at|as|is|are|=|:)\s*)?` +
    `(?<amount>${money})` +
    String.raw`(?:\s+(?:per\s+ticket|each|please))?\s*$`,
  "i",
);
const perTicket = new RegExp(
  String.raw`^(?:please\s+)?charge\s+` +
    `(?<amount>${money})` +
    String.raw`\s+(?:per|a|for\s+(?:each|a))\s+(?:paid\s+)?ticket$`,
  "i",
);

// String-valued operations can copy an exact dollar literal from a citation.
export function copiedCents(
  value: string,
  sourceTexts: string[],
  quote?: string,
): number | undefined {
  if (value.length > 24 || !new RegExp(`^\\$${dollars}$`).test(value)) return;
  for (const text of sourceTexts) {
    const match = citedMoney(text, quote ?? text).find(
      (m) => m.literal === value,
    );
    if (match) return match.cents;
  }
}

// This guard only binds directly stated USD amounts to existing workshop
// settings. Unrecognized monetary wording cannot authorize a monetary change.
// The provider still handles natural language and citations.
export function checkRequestedMoney(
  request: string,
  ops: Op[],
): string | undefined {
  if (!marker.test(request)) return;
  const edits = ops.filter(
    (op) =>
      op.op === "set" &&
      (op.target === "priceCents" || op.target === "expenseCents"),
  );
  const required = new Map<Target, bigint>();
  let unclear = false;
  // Split independent directives, keeping decimal points and thousands separators.
  const clauses = request.split(/[.!?](?=\s|$)|[;\n]|,\s+|\s+(?:and|then)\s+/i);
  for (const piece of clauses) {
    const clause = piece.trim();
    if (!marker.test(clause)) continue;
    const field = assignment.exec(clause)?.groups;
    const byTicket = field ? undefined : perTicket.exec(clause)?.groups;
    const amount = field?.amount ?? byTicket?.amount;
    if (!amount) {
      unclear = true;
      continue;
    }
    const target =
      field && /cost|expense/i.test(field.target)
        ? "expenseCents"
        : "priceCents";
    const cents = parseCents(amount);
    if (required.has(target) && required.get(target) !== cents) unclear = true;
    required.set(target, cents);
  }
  if (unclear && (edits.length || required.size))
    return "Please specify one final dollar amount for each ticket price or planned expense you want to change.";
  if (!required.size) return;
  for (const [target, cents] of required) {
    if (
      !edits.some(
        (op) =>
          op.op === "set" &&
          op.target === target &&
          typeof op.value === "number" &&
          BigInt(op.value) === cents,
      )
    )
      return (
        "The interpreted operation did not match the requested " +
        (target === "priceCents" ? "ticket price" : "planned expense") +
        ". Please confirm the target and dollar amount."
      );
  }
  if (edits.length !== required.size)
    return "Please confirm each monetary change. The interpretation included an additional price or expense edit.";
}
