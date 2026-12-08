import type {
  NumericTarget,
  Op,
  Spec,
} from "../packages/semantic-engine/types.ts";
import { caps } from "../packages/semantic-engine/validation.ts";
import { citedMoney } from "../packages/semantic-engine/quoted-usd.ts";
import { citedTicketUnit } from "../packages/semantic-engine/ticket-unit.ts";
import { countValue } from "./passage-interpretation.ts";
import { numericRequest } from "./grounded-choices.ts";
import type { Output } from "./ai.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Edit = Extract<Op, { op: "set" }>;
type Proposal = Extract<Output, { kind: "proposal" }>;
const full = (body: string) => new RegExp("^(?:" + body + ")$", "i");
const label: Record<NumericTarget | "title", string> = {
  priceCents: "Future paid ticket",
  expenseCents: "Planned workshop expense",
  capacity: "Total capacity",
  freePlaces: "Free places",
  title: "Workshop title",
};
const seat = "(?:seat|place|ticket|spot)";
const attendee =
  "(?:attendee|registrant|participant|person|learner|visitor|guest|registration|booking|seat|ticket|place)";
const person = `(?:(?:per|a|for (?:one|each|every)) (?:new |paid |individual )?${attendee}|each|apiece)`;
const fare = `(?:(?:new|future|individual|single|standard|paid|workshop|per-person) )*(?:(?:ticket|admission|registration|entry|booking|paid (?:seat|place)) (?:rate|price|fee|quote)|ticket|paid (?:registration|booking|admission|seat|place)s?|admission fee)`;
const cost =
  "(?:(?:total|planned|approved|final|updated|workshop|event) )*(?:expense|cost|expenditure)s?(?: (?:total|estimate|for (?:this|the) workshop))?";
const money = "AMOUNT";
const change =
  "(?:set|change|update|revise|adjust|raise|lower|make|move|price|switch|bring)";
const det = "(?:(?:the|our|an?|one|each|every|all) )?";
const paid = `(?:${change} ${det}${fare} (?:to|at|as|for) ${money}|(?:use|apply|adopt|quote|charge) ${money} (?:as |for )?${det}${fare}|(?:charge|quote) ${money}(?= ${person}$)|(?:set |quote )?${det}${fare} (?:should (?:be|cost)|will (?:be|cost)|must (?:be|cost)|is now|now costs) ${money})`;
const individualPrice = full(`(?:${paid})(?: ${person})?`);
const expense = full(
  `(?:${change} ${det}${cost} (?:to|at|as) AMOUNT|(?:use|record|enter|budget) AMOUNT (?:as|for) ${det}${cost})`,
);
// Numeric spellings are checked by the same count decoder used for model passages.
const countToken = "(\\d{1,5}|[a-z]+(?:[ -][a-z]+)?)";
const free = full(
  `(?:reserve|allocate|set aside|hold|offer|provide) ${countToken} (?:free|no-charge|complimentary) ${seat}s?(?: (?:in total|for (?:the|this) workshop))?`,
);
const capacity = full(
  `(?:cap|limit) (?:the |our |total )?(?:workshop(?: attendance)?|attendance|registration|capacity|event) (?:at|to) ${countToken}(?: (?:total )?(?:attendees|people|seats|places|participants))?`,
);
const limit = full(
  `(?:${change} ${det}(?:(?:total|workshop|event) )*(?:capacity|attendance limit|seat limit) (?:to|at) ${countToken})(?: (?:total )?(?:attendees|people|seats|places|participants))?`,
);
const title = full(
  '(?:rename (?:the |our )?(?:workshop|event) to|(?:change|set|update) (?:the |our )?(?:workshop |event )?(?:name|title) to) (?:"([^"<>\\r\\n]{1,120})"|“([^“”<>\\r\\n]{1,120})”)',
);
const ticketSubject =
  "(?:the |our )?(?:ticket (?:price|rate|quote)|paid (?:seat|ticket|booking|reservation|registration) (?:price|rate|quote)|admission (?:fee|price))";
const futureSeat =
  "(?:each|every|all) (?:new|future) paid (?:booking|ticket|registration|reservation|attendee|place|seat)s?";
const ticketScope = full(
  `(?:(?:i(?:['’]m| am)|we(?:['’]re| are)) (?:editing|updating|changing|setting) (?:${ticketSubject}(?: for ${futureSeat})?|(?:the )?(?:amount|rate|price|quote) (?:printed|shown|quoted|displayed) (?:on|for|to) ${futureSeat})|(?:please )?(?:change|update|set|revise) ${ticketSubject} for ${futureSeat})(?:, not (?:the |our )?(?:budget|workshop expense))?`,
);
const amountAssignment = full(
  `(?:use|quote|set it to|make it|enter|apply) AMOUNT(?: (?:for|as) (?:the )?(?:new |future )?(?:ticket rate|ticket price))?`,
);
const priceTransition = full(
  `(?:change|update|revise|set|move|raise|increase|lower|reduce) ${ticketSubject} from OLD to NEW(?: ${person})?`,
);
const scopedAudience =
  /^(?:for (?:all |each |every |the )?(?:new|future|next) (?:paid )?(?:tickets?|bookings?|registrations?|attendees?|registrants?)|from now on|going forward)[,:]? /i;
const trailingAudience =
  /,? (?:for (?:all |each |every )?(?:new|future) (?:paid )?(?:tickets?|bookings?|registrations?|attendees?|registrants?)|from now on|going forward)$/i;
const keepsQuotes = full(
  "(?:(?:please )?(?:keep|leave|preserve) (?:all )?(?:the |our )?(?:existing|earlier|previous|old|confirmed|original) (?:ticket )?(?:quotes|prices|bookings|registrations) (?:as quoted|unchanged|untouched|intact)|(?:earlier|previous|existing|confirmed) (?:bookings|registrations|attendees) (?:keep|retain) their original (?:quotes|prices))",
);
const stripEnd = (s: string) => s.trim().replace(/[.!]$/, "");
const polite = (s: string) =>
  s.replace(/^(?:(?:could|can|would) you (?:please )?|please )/i, "");
function numberEdit(target: NumericTarget, value: number): Edit | undefined {
  if (
    !Number.isSafeInteger(value) ||
    value < (target === "capacity" ? 1 : 0) ||
    value > caps[target]
  )
    return;
  return { op: "set", target, value };
}
function direct(line: string, spec: Spec): Edit | undefined {
  const phrase = polite(stripEnd(line));
  const t =
    title.exec(phrase) ??
    full(
      '(?:use|apply) (?:"([^"<>\\r\\n]{1,120})"|“([^“”<>\\r\\n]{1,120})”) as (?:the |our )?(?:new )?workshop (?:title|name)',
    ).exec(phrase);
  if (t) {
    const value = t[1] ?? t[2];
    if (
      value === value.trim() &&
      /\p{L}/u.test(value) &&
      !/[\p{Cc}]/u.test(value)
    )
      return { op: "set", target: "title", value };
    return;
  }
  const known = numericRequest(phrase);
  if (
    known &&
    !known.sourceId &&
    known.values.length === 1 &&
    !/\bor\b/i.test(phrase)
  )
    return numberEdit(known.target, known.values[0]);
  const count =
    free.exec(phrase) ??
    full(
      `(?:set aside|reserve|allocate) ${countToken} of (?:the|our) (?:workshop )?(?:places|seats) for attendees who do not pay`,
    ).exec(phrase) ??
    full(
      `(?:set|update|change|increase|reduce) (?:the |our )?(?:number of free (?:places|seats)|free[- ]place allocation) to ${countToken}`,
    ).exec(phrase);
  if (count) return numberEdit("freePlaces", countValue(count[1]) ?? NaN);
  const cap =
    capacity.exec(phrase) ??
    limit.exec(phrase) ??
    full(
      `(?:set|change|update) (?:the |our )?(?:total|maximum) number of (?:workshop )?(?:attendees|seats|places) to ${countToken}(?: for (?:the |our )?(?:new )?(?:session|workshop))?`,
    ).exec(phrase);
  if (cap) return numberEdit("capacity", countValue(cap[1]) ?? NaN);
  const ticketNoun =
    /\b(?:tickets?|admissions?|paid (?:seats?|places?|bookings?|registrations?)|registration fee|entry fee)\b/i;
  const amounts = citedMoney(line, line);
  if (amounts.length === 2) {
    const [old, next] = amounts;
    if (
      old.cents === spec.priceCents &&
      priceTransition.test(
        phrase.replace(old.literal, "OLD").replace(next.literal, "NEW"),
      ) &&
      !citedTicketUnit(line, line, next.cents)
    )
      return numberEdit("priceCents", next.cents);
    return;
  }
  if (amounts.length !== 1) return;
  const [{ literal, cents }] = amounts;
  const marked = phrase.replace(literal, money);
  if (expense.test(marked)) return numberEdit("expenseCents", cents);
  const normalized = marked
    .replace(scopedAudience, "")
    .replace(trailingAudience, "");
  if (
    ticketNoun.test(phrase) &&
    individualPrice.test(normalized) &&
    !citedTicketUnit(line, line, cents)
  )
    return numberEdit("priceCents", cents);
}
// Only this complete two-clause form can borrow its target from another
// sentence. Cite both clauses so the amount and its authorized use travel together.
function adjacentTicket(scope: string, assignment: string): Edit | undefined {
  if (!ticketScope.test(stripEnd(scope))) return;
  const amounts = citedMoney(assignment, assignment);
  if (amounts.length !== 1) return;
  const [{ literal, cents }] = amounts;
  if (
    amountAssignment.test(
      polite(stripEnd(assignment)).replace(literal, "AMOUNT"),
    )
  )
    return numberEdit("priceCents", cents);
}
const countReference = {
  capacity: {
    fact: full(
      `(?:we can accommodate|the workshop can accommodate|the room can hold) ${countToken} (?:attendees|people|participants)(?: (?:in total|at once|in all))?`,
    ),
    command: full(
      "(?:set|change|update) (?:the |our )?(?:total |workshop )?capacity to (?:that|this) (?:number|total|limit)",
    ),
  },
  freePlaces: {
    fact: full(
      `(?:(?:our |the )?(?:outreach chair|organizer|team|workshop) (?:agreed on|settled on|can offer)|we (?:agreed on|can offer)) ${countToken} (?:free|complimentary) (?:places|seats)`,
    ),
    command: full(
      "(?:use|apply) (?:that|this) (?:number|count) for (?:the |our )?(?:free[- ]place|complimentary) allocation(?: and leave total capacity (?:alone|unchanged))?",
    ),
  },
};
const rateFact = full(
  "(?:new (?:paid )?admissions?,? one (?:person|attendee) per (?:booking|ticket)|(?:the |our )?(?:approved|final|new) (?:individual|per-person|single[- ]person) (?:ticket (?:price|rate)|registration fee))\\s*(?:is|:|=)\\s*AMOUNT",
);
const rateInstruction = full(
  "(?:set|update|change|apply|use) (?:that |this |the |our )?(?:ticket (?:price|rate)|admission fee)(?: on (?:the|our) (?:form|registration form))?(?: to (?:that|this) (?:amount|rate))?",
);
function citedAssignment(first: string, last: string): Edit | undefined {
  const direction = polite(stripEnd(last).replace(/\?$/, ""));
  for (const target of ["capacity", "freePlaces"] as const) {
    const rule = countReference[target];
    const match = rule.fact.exec(stripEnd(first));
    if (match && rule.command.test(direction))
      return numberEdit(target, countValue(match[1]) ?? NaN);
  }
  if (!rateInstruction.test(direction)) return;
  const amounts = citedMoney(first, first);
  if (amounts.length !== 1) return;
  const [{ literal, cents }] = amounts;
  if (rateFact.test(stripEnd(first).replace(literal, "AMOUNT")))
    return numberEdit("priceCents", cents);
}
function useContext(op: Edit, other: string, spec: Spec): boolean {
  const text = stripEnd(other);
  if (keepsQuotes.test(text)) return true;
  if (op.target === "capacity")
    return /^(?:this (?:includes|counts) (?:people holding free places|people with free tickets|(?:the )?(?:free|sponsored) places)|free bookings (?:still )?count toward the total)$/i.test(
      text,
    );
  if (op.target === "freePlaces") {
    const was = full(
      `(?:the |our )?(?:old|previous) allocation was ${countToken}`,
    ).exec(text);
    if (was) return countValue(was[1]) === spec.freePlaces;
    const capacity = full(
      `(?:we (?:are keeping|still have)|keep the workshop at) (?:the original )?${countToken} (?:total (?:seats|places)|seats in all)`,
    ).exec(text);
    return Boolean(capacity && countValue(capacity[1]) === spec.capacity);
  }
  return false;
}
// Closed, ordered field specifications provide their own ID and option texts.
// Unrecognized additions, conditional options, and missing properties stay on
// the native interpretation path. Never invent an ID or silently omit a choice.
function requestedField(
  request: string,
  sourceId: string,
  parts: string[],
  spec: Spec,
): Proposal | undefined {
  if (
    parts.length !== 2 ||
    !full(
      "(?:add|create) (?:a |an )?(?:new )?optional (?:dropdown|select field)(?: to (?:the )?(?:registration|registration form))?",
    ).test(polite(stripEnd(parts[0])))
  )
    return;
  const field =
    /^(?:use |with )?(?:field )?id ([A-Za-z][A-Za-z0-9_-]{0,47}), label ([A-Za-z][A-Za-z -]{0,49}), (?:and )?(?:the )?(?:options|choices) (.+) in that order$/i.exec(
      stripEnd(parts[1]),
    );
  if (!field || spec.fields.some((f) => f.id === field[1])) return;
  const [, id, label, list] = field;
  const options = list.split(/,\s*(?:and )?/);
  if (
    !options.every((option) =>
      /^[A-Z][a-zA-Z-]*(?: [a-zA-Z-]+)?$/.test(option),
    ) ||
    /\b(?:unless|if|instead|except|after|before|only|when|maybe|pending|and|or|then)\b/i.test(
      label + " " + options.join(" "),
    )
  )
    return;
  return {
    kind: "proposal",
    interpretation: `Add the optional ${label} dropdown.`,
    ops: [
      {
        op: "addField",
        field: { id, label, kind: "select", required: false, options },
      },
    ],
    refs: [{ sourceId, quote: request }],
  };
}
export function explicitDirective(
  request: string,
  sources: readonly Source[],
  spec: Spec,
): Proposal | undefined {
  const original = sources.at(-1);
  if (
    !original?.id.startsWith("request-") ||
    original.truncated ||
    original.text !== request ||
    sources.slice(0, -1).some((source) => source.id !== "brief") ||
    request.length > 320
  )
    return;
  const parts = request
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((s) => s.trim());
  if (!parts.length || parts.length > 2) return;
  const field = requestedField(request, original.id, parts, spec);
  if (field) return field;
  let quote = request.trim(),
    op: Edit | undefined;
  if (parts.length === 1) op = direct(quote, spec);
  else {
    const [first, last] = parts;
    op = adjacentTicket(first, last) ?? citedAssignment(first, last);
    if (!op)
      for (const [action, context] of [
        [first, last],
        [last, first],
      ]) {
        const edit = direct(action, spec);
        if (edit && useContext(edit, context, spec)) {
          op = edit;
          quote = action;
          break;
        }
      }
  }
  if (!op || op.value === spec[op.target]) return;
  if (op.target !== "title") {
    const delta = op.value - spec[op.target];
    if (
      (/\b(?:raise|increase)\b/i.test(quote) && delta <= 0) ||
      (/\b(?:lower|reduce|decrease)\b/i.test(quote) && delta >= 0)
    )
      return;
  }
  return {
    kind: "proposal",
    interpretation:
      label[op.target] +
      " → " +
      (op.target === "priceCents" || op.target === "expenseCents"
        ? new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD",
          }).format(Number(op.value) / 100)
        : op.value) +
      ".",
    ops: [op],
    refs: [{ sourceId: original.id, quote }],
  };
}
