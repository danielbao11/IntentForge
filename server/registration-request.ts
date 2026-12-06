import type { Output } from "./ai.ts";
import { citedMoney } from "./money-request.ts";

// A new optional field is the only form operation in the application schema.
// Work from the contributor's request. Text inside a quoted label or value
// is data, so e.g. a workshop title cannot introduce a second instruction.
export function requestsExistingControlEdit(request: string): boolean {
  const text = request.replace(
    /"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<!\w)'[^'\n]+'(?!\w)/g,
    "quoted value",
  );
  return text.split(/(?<=[.!?])\s+|[;\n]|\s+(?:and|then)\s+/i).some((part) => {
    const action =
      /^(?:(?:please|could you|can you)\s+)*(rename|relabel|retitle|delete|remove|hide|disable|replace|edit|change|modify|update|set)\s+(.+)/i.exec(
        part.trim(),
      );
    if (!action) return false;
    const [, verb, rest] = action;
    const [object] = rest.split(/\s+(?:to|as|with|into|if|unless)\s+/i);
    if (
      /^(?:the |our )?(?:workshop|event|session)(?:'s)?\s+(?:title|name)\b/i.test(
        object,
      )
    )
      return false;
    const control =
      /\b(?:fields?|inputs?|boxes|box|controls?|questions?|dropdowns?|menus?|selectors?)\b/i;
    if (!control.test(object)) return false;
    if (
      /\b(?:new|proposed|additional)\b/i.test(object) &&
      !/\b(?:existing|current|built[- ]in)\b/i.test(object)
    )
      return false;
    return (
      /^(?:rename|relabel|retitle|delete|remove|hide|disable|replace)$/i.test(
        verb,
      ) ||
      /\b(?:existing|built[- ]in|original|current|required|default)\b/i.test(
        object,
      ) ||
      /\b(?:label|caption|placeholder|choices|options|field type)\b/i.test(
        object,
      )
    );
  });
}

// Remove an explicit audience qualifier, then recognize the *whole*
// remaining absolute-price assignment. A delta, alternative, condition,
// request to change older records, or second directive cannot disappear.
const audience = String.raw`(?:new|future|subsequent|upcoming)\s+(?:paid\s+)?(?:tickets?|sign[- ]?ups?|registrations?|bookings?|reservations?|registrants?|attendees?)`;
const mentionsAudience = new RegExp(audience, "i");
const scope = new RegExp(
  String.raw`\b(?:for (?:all )?${audience}|going forward|from now on)\b`,
  "ig",
);
const absolutePrice =
  /^(?:(?:set|change|update|adjust|raise|lower|make)\s+(?:the\s+|our\s+)?(?:paid\s+)?(?:ticket\s+(?:price|rate)|admission\s+(?:price|fee)|registration\s+fee|price\s+per\s+ticket)\s+(?:to\s+|at\s+|=\s*)AMOUNT|(?:charge|quote)\s+AMOUNT|(?:price|sell)\s+(?:the\s+)?(?:paid\s+)?tickets?\s+at\s+AMOUNT)(?:\s+(?:each|apiece|per (?:paid )?ticket))?$/i;
const audiencePrice = new RegExp(
  String.raw`^(?:all )?${audience}\s+(?:(?:will|should|must)\s+(?:pay|cost|be priced at)|are priced at)\s+AMOUNT(?:\s+(?:each|apiece))?$`,
  "i",
);
const registrationStatus =
  /^(?:(?:our|the)\s+)?(?:(?:advance|early|general|online|standard|regular)[- ]+)?(?:registration|sign[- ]?ups?|bookings?|reservations?)(?: (?:window|period))? (?:(?:is|are|remain|remains|have|has) (?:already |now )?(?:open|closed|ended)|(?:opened|closed|ended))(?: (?:today|yesterday|last week))?$/i;
const preserveQuotes =
  /^(?:(?:please )?(?:keep|leave) (?:all |the )?(?:existing|confirmed|previous|original) (?:ticket )?(?:quotes?|bookings?|registrations?|reservations?) (?:unchanged|intact|as quoted)|(?:existing|confirmed) (?:bookings?|registrations?|reservations?) (?:retain|keep) their (?:original )?(?:ticket )?(?:quotes?|prices?))$/i;

export function scopedTicketPrice(
  request: string,
  proposal: Extract<Output, { kind: "proposal" }>,
  originalId: string | undefined,
): boolean | undefined {
  if (proposal.ops.length !== 1) return;
  const [op] = proposal.ops;
  if (op.op !== "set" || op.target !== "priceCents") return;
  if (![...request.matchAll(scope)].length && !mentionsAudience.test(request))
    return;
  const parts = request
    .trim()
    .split(/(?<=[.!?])\s+|[;\n]+/)
    .map((s) => s.trim().replace(/[.!]$/, ""))
    .filter((s) => s && !registrationStatus.test(s) && !preserveQuotes.test(s));
  if (parts.length !== 1) return false;
  const [sentence] = parts;
  const amounts = citedMoney(sentence, sentence);
  if (amounts.length !== 1 || amounts[0].cents !== op.value) return false;
  const { literal } = amounts[0];
  // Only the immutable original request can supply the newly supported
  // direct assignment. An unrelated document with the same price cannot.
  if (
    !proposal.refs.some(
      (ref) =>
        ref.sourceId === originalId &&
        citedMoney(request, ref.quote).some((m) => m.literal === literal),
    )
  )
    return false;
  const statement = sentence
    .replace(literal, "AMOUNT")
    .replace(/^please\s+/i, "");
  if (audiencePrice.test(statement)) return true;
  const subjects = [...statement.matchAll(scope)];
  if (subjects.length !== 1) return false;
  return absolutePrice.test(
    statement
      .replace(scope, "")
      .replace(/^[\s,]+|[\s,]+$/g, "")
      .replace(/^please\s+/i, "")
      .replace(/\s+/g, " "),
  );
}
