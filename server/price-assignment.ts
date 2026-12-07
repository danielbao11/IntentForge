// The analysis view is only for recognizing units, roles, and reference
// phrases. All evidence quotes and amounts come from the unchanged input.
export function priceLanguage(text: string) {
  return text
    .replace(/[’]/g, "'")
    .replace(/(paid|single|per)[-–](seat|place|person)\b/gi, "$1 $2")
    .replace(
      /\b(?:paid (?:workshop )?spot|single (?:paid )?(?:seat|place)|one (?:paid )?(?:seat|place))\b/gi,
      "paid seat",
    )
    .replace(
      /\b(?:for (?:one|each|every)|per|a) (?:workshop )?(?:participant|registrant|attendee|buyer|visitor|customer|person|head)\b/gi,
      "per person",
    )
    .replace(
      /\b(?:attend (?:the |this )?workshop|attendance for one|admit one(?: to the workshop)?|entry to the workshop|workshop door price)\b/gi,
      "workshop admission",
    )
    .replace(
      /\b(?:registration for one|one attendee|new customers?|buying a place|each new booking)\b/gi,
      "new registrant",
    )
    .replace(
      /\b(?:is changing|am changing|we're using|we are using|please implement|start selling|fill|offer|show|implement)\b/gi,
      "set",
    )
    .replace(
      /\b(?:the decision was|we agreed|from this point)\b/gi,
      "agreed price going forward",
    )
    .replace(/\bper workshop attendee\b/gi, "per person")
    .replace(/,\s*not (?:the|that) [^,;]+,\s*/gi, ", ");
}

const attachmentAside =
  /\b(?:has nothing to do with|goes to (?:purchasing|filing|accounts)|is (?:entirely |kept )?separate|is from before (?:the |our )?(?:vote|decision)|is obsolete|is superseded|came before (?:the|our) decision)\b/i;
const protectedQuote =
  /^if (?:anyone|someone|a registrant) asks (?:about|what) [^,;.!?]{0,80}(?:previous|prior|earlier|old|yesterday|existing)[^,;.!?]{0,50},\s*(?:keep|preserve|retain) (?:their|the|those) (?:original )?(?:quotes?|prices?)[.!]?$/i;

// Historical cost statements cannot themselves request an expense mutation.
export function historicalExpense(text: string) {
  return /^(?:the |our )?(?:(?:organizer|instructor|teacher|host|presenter|artist)(?:'s|’s) )?(?:travel|lodging|room hire|venue hire|equipment hire|transportation|accommodation|airfare|catering|materials) (?:was|had cost|already cost|came to) (?:USD\s*|\$)\s*[\d,.]+[.!]?$/i.test(
    text.trim(),
  );
}
export function contextAside(text: string) {
  return (
    attachmentAside.test(text) ||
    protectedQuote.test(text.trim()) ||
    historicalExpense(text) ||
    /^(?:nobody(?:'s| is)|no one (?:is|was)) asking to (?:change|alter|update) (?:the|our) (?:budget|expense|costs?|capacity)[.!]?$/i.test(
      text.trim(),
    )
  );
}
export function unrelatedLineItem(text: string) {
  return (
    /\b(?:printed program(?:me)?s?|display stands?|folding chairs?|take[- ]home (?:supplies|sketchpads?|books?|kits?)|staff (?:aprons?|uniforms?)|envelopes?|office supplies|purchased equipment|facilities (?:repair|note)|maintenance|equipment repair)\b/i.test(
      text,
    ) ||
    /\b(?:paid by (?:the )?(?:organizer|host)|goes to purchasing|private (?:pair|group) demonstration)\b/i.test(
      text,
    )
  );
}
export function wasDiscarded(text: string) {
  return (
    /\b(?:discussed|written|wrote|marked|printed)\b.{0,60}\b(?:in pencil|as (?:a |an )?(?:draft|estimate|alternative))\b/i.test(
      text,
    ) ||
    /^(?:we|they|the team) discussed (?:moving|changing|switching|raising|lowering) to \$[\d,.]+[.!]?$/i.test(
      text.trim(),
    )
  );
}

// Treat a quoted imperative as data only when the contributor explicitly
// requests that document's ticket price and the entire sentence is exactly
// a one-ticket price assignment. Additional instructions are ineligible.
export function rateInLetter(text: string, literal: string, request: string) {
  if (
    !/\b(?:implement|adopt|use|apply|set|copy)\b/i.test(request) ||
    !/\b(?:ticket|admission|paid seat)\b/i.test(request)
  )
    return false;
  return /^(?:please )?set (?:our |the )?(?:(?:flat|standard|new|paid|regular|workshop) )*(?:ticket|admission)(?: price| fee| rate)? (?:to|at) VALUE(?: (?:per|for each) (?:person|attendee|visitor|seat|registration))?[.!]?$/i.test(
    text.trim().replace(literal, "VALUE"),
  );
}

// A from/to assertion and a printed correction both have a direction. The
// endpoint still binds to the current accepted price before the new rate can
// become a draft. Position by itself never identifies a price.
export function changedAmount(
  clause: string,
  amounts: { literal: string; cents: number }[],
  current: number,
) {
  if (amounts.length !== 2) return;
  const [first, second] = amounts;
  const template = clause
    .replace(first.literal, "AMOUNT1")
    .replace(second.literal, "AMOUNT2");
  if (
    second.cents === current &&
    /\b(?:effective|corrected|new|final)\b[^;.!?]{0,70}\bAMOUNT1\b,?\s*(?:replacing|instead of|in place of) AMOUNT2[.!]?$/i.test(
      template,
    )
  )
    return first;
  if (first.cents !== current) return;
  if (
    /\b(?:take|remove|replace) (?:the |our )?(?:old|current|existing) AMOUNT1\b[^;.!?]{0,70}\b(?:use|with|show|display|enter|set) AMOUNT2\b/i.test(
      template,
    ) ||
    /\b(?:now|currently) (?:sees|shows|reads|displays) AMOUNT1\b[^;.!?]{0,60},\s*(?:show|use|display|enter|set) AMOUNT2\b/i.test(
      template,
    )
  )
    return second;
}

// Correcting a wrong model answer requires a complete document reading. A
// later sentence can qualify a rate in ways no keyword list can enumerate.
// Accept one complete, explicit one-person tariff row and an optional short
// heading that is named by the request or the source metadata.
export function standaloneRate(
  text: string,
  quote: string,
  literal: string,
  request: string,
  sourceId: string,
  title?: string,
) {
  const pieces = text
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (pieces.at(-1) !== quote || pieces.length > 2) return false;
  const key = (v: string) =>
    v
      .toLowerCase()
      .replace(/[’']s\b/g, "")
      .replace(/[^\p{L}\d]+/gu, " ")
      .trim();
  if (pieces.length === 2) {
    const heading = key(pieces[0]);
    if (
      !heading ||
      heading.length > 60 ||
      heading.split(" ").length > 7 ||
      /\b(?:must|need|limited|eligible|only|when|staff|members?|students?|private|senior|child|restricted|requires?|conditional)\b/i.test(
        heading,
      )
    )
      return false;
    const named = new Set(key(request).split(" "));
    if (
      ![sourceId, title ?? ""].some((v) => key(v) === heading) &&
      !heading.split(" ").every((w) => named.has(w))
    )
      return false;
  }
  const row = quote.trim().replace(literal, "VALUE").replace(/[.!]$/, "");
  const unit =
    "(?:person|visitor|guest|attendee|registrant|participant|seat|ticket|registration)";
  const admission =
    "(?:(?:standard|general|regular|single|workshop|new|paid|public|flat) )*(?:ticket|admission|registration|entry|seat|place)(?: price| fee| rate)?";
  const onePerson = new RegExp(
    "^" +
      admission +
      "(?: including (?:all )?(?:materials|supplies))?[, :] *(?:(?:is|costs|at|set at) )?VALUE(?: (?:per|for each|a) " +
      unit +
      "| each| apiece)?$",
    "i",
  );
  return (
    onePerson.test(row) ||
    /^admit (?:one|1)(?: (?:person|attendee|visitor))?(?: to (?:the|this) workshop)? (?:at|for) VALUE$/i.test(
      row,
    )
  );
}
