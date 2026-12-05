import type { Op } from "../packages/semantic-engine/types.ts";

type Target = "priceCents" | "expenseCents";
const marker = /(?:\$|\bUSD\b)\s*[+−-]?[.\d]|\d\s*(?:USD|dollars?)\b/i;
const dollars = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?`;
const money = String.raw`(?:\$\s*${dollars}|USD\s+${dollars}|${dollars}\s+(?:dollars?|USD))`;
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

function parseCents(amount: string): bigint {
  const numeric = amount.replace(/[^0-9.]/g, "");
  const [whole, fraction = ""] = numeric.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

// Only a complete money token from a supplied source may be copied into a
// production interpretation. Never turn a guessed or truncated literal into an edit.
export function copiedCents(
  value: string,
  sourceTexts: string[],
): number | undefined {
  if (value.length > 24 || !new RegExp(`^\\$${dollars}$`).test(value)) return;
  const tokens = new RegExp(`(?<![-−\\w$])\\$${dollars}(?!\\w|[.,]\\d)`, "g");
  if (
    !sourceTexts.some((s) =>
      [...s.matchAll(tokens)].some(([literal]) => literal === value),
    )
  )
    return;
  const cents = parseCents(value);
  return cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : undefined;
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
