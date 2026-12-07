import { citedMoney } from "./quoted-usd.ts";

// A household can book separate seats at one rate each. The unit changes only
// when the amount or entitlement covers the people collectively.
export type NonIndividualUnit = "group" | "unclear";
const personal =
  /\b(?:per (?:person|attendee|guest|member|participant|seat|ticket|head)|(?:for |to |from |charge )?(?:each|every) (?:individual|person|attendee|team member|participant|seat)|(?:ticket|seat|dollars?|\d+) (?:apiece|each)|individually priced)\b/;
const groupPrice =
  /\b(?:per (?:household|family|team|group|party|crew|couple|pair)|(?:household|family|team|group|party|crew)(?: wide)? (?:price|fare|rate|total|package|pass|ticket)|(?:whole|entire) (?:household|family|team|group|party|crew) (?:entry|admission|ticket|pass)|for (?:the |our |their )?(?:whole|entire) (?:household|family|team|group|party|crew)|for (?:two|three|four|five|six|seven|eight|nine|ten|[2-9]|[1-9]\d+) (?:people|persons|participants|guests|attendees|seats) together)\b/;
const sharesTicket =
  /\b(?:shared|joint) (?:paid )?(?:admission|entry|pass|ticket)\b(?! (?:price|rate|details|information|link|url|notice|sheet))|\bshar(?:e|es|ing)\s+(?:(?:the|a|an|one|single|same|paid|workshop)\s+){1,4}(?:ticket|admission|pass|entry)\b(?!\s+(?:price|rate|details|information|link|url|notice|sheet))|\b(?:one|the same|single|joint|shared) (?:paid )?(?:admission|ticket|pass|booking)\s+(?:shared|for (?:the )?(?:entire|whole)|covering|admitting)\b/;
const multipleOnOne =
  /\b(?:cover(?:ing|s)?|admit(?:ting|s)?|for)\s+(?:both|all|two|three|four|five|six|seven|eight|nine|ten|[2-9]|[1-9]\d+)\b.{0,50}\b(?:on|with|under|using)\s+(?:a |the )?(?:one|same|single|shared) (?:booking|registration|admission|ticket|pass)\b/;
// A ticket admitting its holder and a companion grants two entitlements,
// even if its author never uses the words "shared" or "group".
const holderAndGuest =
  /^(?:(?:please )?(?:sell|issue|offer|use|create|give) )?(?:(?:a|an|one|the|each|our|every) )?(?:(?:buddy|companion|paid|workshop|event|single|general|admission|\$[\d,.]+|usd [\d,.]+) ){0,4}(?:ticket|pass|booking|admission|registration) (?:(?:that|which|should|must|will|to) )?(?:admits?|covers?|includes?|is valid for) (?:both )?(?:(?:the|its|an?|each|one) )?(?:bearer|(?:ticket ?)?holder|purchaser|registrant|attendee) (?:and|plus|along with) (?:(?:an?|one|their|his|her|the|additional|invited|accompanying|named) ){0,3}(?:guest|companion|friend|partner|child)(?: together| at entry| on (?:one|the same) (?:ticket|pass|booking))?[.!]?$/;
function segments(text: string) {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[-‐‑–—]/g, " ")
    .split(
      /(?<=[.!?])\s+|[;\n]+|\s+(?:but|whereas|instead,)\s+|(?:,\s*|\s+and\s+)(?=(?:(?:an?|one|the) )?(?:individual|family|household|single|per person)\b)/,
    )
    .map((s) => s.trim())
    .filter(Boolean);
}
// A price invariant across attendee affiliations can still apply per person.
// Retain the complete original wording for citations and human confirmation.
export function withoutUniformAudience(text: string) {
  return text.replace(
    /,?\s+(?:regardless of )?whether (?:the |an? |each )?(?:attendee|participant|person|registrant|guest) (?:is (?:a member of|on|part of) (?:a |the )?(?:team|group)|attends with (?:a |their )?(?:team|group)) or (?:works|attends|registers|comes|signs up) (?:solo|alone|individually)[.!]?$/i,
    "",
  );
}

function unit(
  text: string,
  recognizeAudience: boolean,
): NonIndividualUnit | undefined {
  if (recognizeAudience) text = withoutUniformAudience(text);
  if (
    /^(?:please )?(?:do not|don't|no|never|ignore|omit|instead of|rather than)\b/.test(
      text,
    )
  )
    return;
  const scope = text.split(
    /\b(?:rather than|instead of|without|do not|don't|not (?:a|as|per|the|for))\b/,
  )[0];
  const sharing = sharesTicket.test(scope) || multipleOnOne.test(scope);
  const collective = groupPrice.test(scope) || sharing;
  const alternative = /\b(?:or|whether|unsure|unclear)\b/.test(scope);
  if (
    alternative &&
    /\b(?:person|individual|attendee|seat|per head)\b/.test(scope) &&
    /\b(?:household|family|team|crew|group|party)\b/.test(scope)
  )
    return "unclear";
  if (!collective) return;
  if (
    personal.test(scope) &&
    /\b(?:or|either|unsure|unclear|whether)\b/.test(scope)
  )
    return "unclear";
  if (
    /\b(?:not sure|undecided|uncertain|unconfirmed|not clear|might)\b/.test(
      scope,
    )
  )
    return "unclear";
  return sharing || !personal.test(scope) ? "group" : undefined;
}
export function requestedTicketUnit(
  request: string,
  recognizeAudience = true,
  recognizeGuestEntitlement = true,
): NonIndividualUnit | undefined {
  const wording = request.replace(
    /["“][^"”]*[a-z][^"”]*["”]/gi,
    "quoted wording",
  );
  const clauses = segments(wording);
  for (const clause of clauses) {
    if (recognizeGuestEntitlement && holderAndGuest.test(clause))
      return "group";
    if (
      /^(?:please )?(?:change|set|make|rename|add|update)\s+(?:(?:the|our|event|workshop|new|an?|optional)\s+)*(?:title|name|question|field|dropdown|capacity|expense|budget|cost)\b/.test(
        clause,
      )
    )
      continue;
    if (
      !/^(?:(?:please|can you|could you|i want to|we want to|we need to) )*(?:sell|offer|charge|price|quote|give|let|allow|set|make|use|issue|create|admit|i want|we want|we need|i'd like|we'd like|should we|could the|could this|is this|is the|is \$|would \$)\b/.test(
        clause,
      )
    )
      continue;
    const invalid = unit(clause, recognizeAudience);
    if (invalid) return invalid;
  }
}
export function citedTicketUnit(
  text: string,
  quote: string,
  cents: number,
  recognizeAudience = true,
  recognizeGuestEntitlement = true,
): NonIndividualUnit | undefined {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/[-‐‑–—]/g, " ");
  const cited = norm(quote);
  for (const clause of segments(text)) {
    if (!(clause.includes(cited) || cited.includes(clause))) continue;
    if (!citedMoney(clause, clause).some((token) => token.cents === cents))
      continue;
    if (recognizeGuestEntitlement && holderAndGuest.test(clause))
      return "group";
    const invalid = unit(clause, recognizeAudience);
    if (invalid) return invalid;
  }
}
