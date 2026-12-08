import {
  citedMoney,
  quotedPriceChoices,
} from "../packages/semantic-engine/quoted-usd.ts";
import { caps } from "../packages/semantic-engine/validation.ts";
import { requestedTicketUnit } from "../packages/semantic-engine/ticket-unit.ts";
import { pricingBoundary } from "./price-boundary.ts";
import { priceScopeClarification } from "./price-scope-review.ts";
import {
  groupRate,
  unsupportedPriceOperation,
  type TicketIntent,
} from "./price-intent.ts";

type Source = {
  id: string;
  text: string;
  version: number;
  truncated?: boolean;
};
type Evidence = Extract<TicketIntent, { evidence: unknown }>["evidence"];

// A second sentence may confirm adoption or preserve existing quotes. An
// unrelated instruction cannot silently become part of a single-field edit.
function confirmsRate(sentence: string) {
  const line = sentence.trim().replace(/[.!?]$/, "");
  return [
    /^(?:please )?(?:put|enter|record|show|display|reflect|apply) (?:it|this|that|the approved) (?:amount |price |rate |decision |figure )?(?:on|in|to) (?:our|the|this) (?:workshop |booking |registration |signup |ticket )?(?:form|price|rate|settings)$/i,
    /^(?:please )?(?:set|make|use|adopt|apply) (?:that|this|it|all newly issued single tickets)(?: (?:as )?(?:the|our) (?:new |final |approved |ticket )*(?:price|rate|price decision)(?: for (?:all |new |future )*(?:places|seats|tickets|attendees))?| accordingly| for (?:all|each|every) (?:new |future |paid )*(?:tickets?|registrations?|attendees?))$/i,
    /^(?:we (?:have )?(?:settled|approved|confirmed) (?:it|this|the amount)(?: today)?|(?:the |our )?(?:workshop director|organizer|coordinator|director) (?:already )?(?:signed off on|approved|confirmed) (?:the |this |that )?(?:exact |final )?(?:amount|price|rate)|my figure is final)$/i,
    /^(?:we (?:still )?want a single ticket category(?: at the [a-z -]{1,36})?|update the (?:standard |public |individual |paid )*(?:ticket|admission) (?:amount|price|rate)|(?:existing|earlier|previous) (?:bookings|tickets) (?:keep|retain) their original (?:quotes|prices))$/i,
  ].some((pattern) => pattern.test(line));
}

// Read the complete text following the amount. Matching a leading unit alone
// would also accept "per ticket on Wednesdays" or "per person under eighteen".
const oneSeat =
  "(?:ticket|admission|place|seat|visitor|person|entrant|registration|attendee|booking|registrant|participant)";
const traits =
  "(?:(?:one|each|every|all|a|an|the|standard|new|future|individual|newly issued|paid|paying|workshop|regular|public|single)[ -])*";
const scopedEnd = new RegExp(
  "^(?:(?:each|apiece)(?: (?:on|for) " +
    traits +
    oneSeat +
    "s?)?|(?:per|for|to|on|as) " +
    traits +
    oneSeat +
    "s?(?: (?:each|individually|going forward|from now on|under our (?:new |revised )?decision))?|(?:each )?individual quote|from now on|going forward|with the same (?:amount|price|rate) applying to (?:all|everyone|regulars and first-time attendees))$",
  "i",
);

function wholeScope(request: string, literal: string, quotedSentence: string) {
  const parts = request.trim().split(/(?<=[.!?])\s+|[;\r\n]+/);
  if (
    parts.some((line) => line.trim() !== quotedSentence && !confirmsRate(line))
  )
    return false;
  const start = quotedSentence.indexOf(literal);
  if (start < 0 || start !== quotedSentence.lastIndexOf(literal)) return false;
  const before = quotedSentence.slice(0, start);
  if (
    /^(?:for|on|during|before|after|when|between)\b/i.test(before.trim()) &&
    !/^(?:on (?:the|our) (?:booking|registration|workshop) form|for (?:all|each|every) (?:new |individual |paid )*(?:tickets?|registrations?|attendees?)|for (?:this|our) workshop)\b/i.test(
      before.trim(),
    )
  )
    return false;
  const tail = quotedSentence
    .slice(start + literal.length)
    .trim()
    .replace(/^[,:—–-]\s*/, "")
    .replace(/[.!?]$/, "")
    .trim();
  return !tail || scopedEnd.test(tail);
}

// An omitted citation is recoverable only when the provider and the existing
// source reader independently selected exactly the same field, amount and unit.
// Neither the provider's amount nor a dollar sign by itself authorizes an edit.
export function groundedPriceSelection(
  raw: unknown,
  request: string,
  sources: readonly Source[],
  current: number,
  reading: TicketIntent | undefined,
): Evidence | undefined {
  if (
    !raw ||
    typeof raw !== "object" ||
    Array.isArray(raw) ||
    !("edits" in raw) ||
    Object.keys(raw).length !== 1 ||
    !Array.isArray(raw.edits) ||
    raw.edits.length !== 1
  )
    return;
  const tuple = raw.edits[0];
  if (
    !Array.isArray(tuple) ||
    tuple.length !== 2 ||
    tuple[0] !== "priceCents" ||
    !Number.isSafeInteger(tuple[1])
  )
    return;
  const cents = tuple[1];
  if (
    cents < 0 ||
    cents === current ||
    cents > caps.priceCents ||
    !reading ||
    !("evidence" in reading) ||
    reading.evidence.cents !== cents
  )
    return;
  const original = sources.at(-1);
  if (
    !original ||
    original.text !== request ||
    original.truncated ||
    request.length > 320 ||
    original.id !== reading.evidence.sourceId ||
    sources
      .slice(0, -1)
      .some((s) => s.id !== "brief" || s.version !== 1 || s.truncated)
  )
    return;

  // Qualifying sentences can reverse the meaning of a price-bearing sentence.
  // Preserve the full original request and decline cases needing another decision.
  const unsettled =
    /\b(?:if|unless|until|whether|maybe|perhaps|might|would consider|could be|depends?|depending|subject to|pending|hypothetical|suppose|assuming|provided that|unsure|undecided|proposal only|suggestion|instead of|except|between|or|at least|at most|up to|roughly|approximately|percent|more than|less than|do not|don't|should we|should i|how much|can we afford|estimate|trial|test|translat(?:e|ion)|transcrib(?:e|ed)|quoted example|suggested|conditional|undecided|rejected|draft|hypothetically)\b/i;
  const anotherOperation =
    /\b(?:add|change|set|update|remove|rename|enable|adjust|raise|lower)\b[^.!?;]{0,38}\b(?:free (?:places|seats|tickets)|capacity|expense|budget|dropdown|title|limit|waitlist)\b/i;
  const audienceOrProduct =
    /\b(?:household|bundle|duo|family|pair|team ticket|shared pass|per group|per kit|member[s']*|students? only|staff|employees?|volunteers?|invitees?|scholarship|early[- ]bird|installments?|deposits?|suggested donation|coupons?|discounts?|tax(?:es)?|per day|each day|per session|sample|mockup|foreign currency|CAD|AUD|NZD|EUR|GBP)\b/i;
  // A quote requested for one identified booking is not the workshop's
  // standing price. "One ticket per attendee" still describes a unit.
  const specifiedBooking =
    /\b(?:this|that|my|your|their|(?:the|our) (?:very )?(?:next|first|last|one|particular|sole)) (?:one |particular |new |paid |individual |single )*(?:ticket|seat|attendee|person|guest|reservation|registrant|registration|booking|participant)\b/i;
  const namedRecipient =
    /\b(?:for|to) (?:Mr\.? |Ms\.? |Dr\.? )?\p{Lu}[\p{Ll}\p{M}-]+\b|\b\p{Lu}[\p{L}-]+['’]s (?:new |paid |personal )*(?:price|quote|fare|ticket|admission|seat|booking|reservation|registration)\b/u;
  const pastOrQuoted =
    /\b(?:they said|was told|were told|we declined|we rejected|old instructions|historical example|someone suggested|the other workshop|other event|for illustration|before (?:i|we) decide)\b/i;
  if (
    unsettled.test(request) ||
    anotherOperation.test(request) ||
    audienceOrProduct.test(request) ||
    pastOrQuoted.test(request) ||
    specifiedBooking.test(request) ||
    namedRecipient.test(
      /\b(?:all|each|every) (?:newly issued|new|future) (?:individual |paid |single )*(?:tickets?|bookings?|registrations?)\b/i.test(
        request,
      )
        ? request.replace(/^today['’]s (?=price\b)/i, "")
        : request,
    ) ||
    /[“”"<>€£¥]/.test(request) ||
    pricingBoundary(request) ||
    unsupportedPriceOperation(request) ||
    groupRate(request) ||
    requestedTicketUnit(request)
  )
    return;
  const sentences = request.trim().split(/(?<=[.!?])\s+|[;\r\n]+/);
  if (
    sentences.length > 2 ||
    /\b(?:keep|keeping|leave|leaving|retain) (?:the |our )?(?:current|accepted|existing) (?:public |ticket )?(?:price|rate|quote)\b/i.test(
      request,
    )
  )
    return;
  const quotes = quotedPriceChoices(request);
  if (
    quotes.length !== 1 ||
    quotes[0].cents !== cents ||
    !wholeScope(request, quotes[0].literal, quotes[0].quote) ||
    !citedMoney(request, reading.evidence.quote).some(
      (m) => m.literal === quotes[0].literal && m.cents === cents,
    )
  )
    return;
  const originalRef = { sourceId: original.id, quote: request };
  if (priceScopeClarification(request, cents, [originalRef], sources)) return;
  return { cents, literal: quotes[0].literal, ...originalRef };
}
