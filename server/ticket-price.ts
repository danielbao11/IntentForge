import { citedMoney } from "./money-request.ts";

type Source = { id: string; text: string; truncated?: boolean };
type PriceEvidence = {
  cents: number;
  literal: string;
  sourceId: string;
  quote: string;
};
export type PriceReading = { evidence: PriceEvidence } | { question: string };

// Price is a setting for a single future paid place. Parse its assignment
// separately from the audience, unit, and historical or administrative notes.
// Each production consumes a whole clause. Unknown instructions cannot be
// silently dropped when extracting the one operative price.
const whole = (pattern: string) => new RegExp("^(?:" + pattern + ")$", "i");
const place = String.raw`(?:tickets?|admissions?|seats?|places?|registrations?|sign[- ]?ups?|bookings?|reservations?|attendees?|participants?|registrants?|entr(?:y|ies)|enrollments?|people|person)`;
const upcoming = String.raw`(?:(?:any|each|all|the|every|a) )?(?:new|future|next|subsequent|upcoming|incoming|remaining|later) (?:paid )?${place}`;
const timing = String.raw`(?:from (?:now|today|here) on(?:ward)?|going forward|moving forward|starting (?:now|today)|effective (?:now|immediately|today)|henceforth)`;
const qualifier = new RegExp(
  String.raw`\b(?:for (?:all )?(?:paid )?${place} (?:sold|booked|purchased|made|created|issued) ${timing}|(?:for|on|to|with|of|at) ${upcoming}|\b${timing})\b`,
  "gi",
);
const setting = String.raw`(?:(?:the|our|a|an|new|final|standard|regular|general|paid|public|base|workshop|event|unit|individual|single|listed|approved|official|published|updated|posted|current|full|per-person|individual) )*(?:(?:ticket|admission|registration|entry|booking|seat) (?:price|rate|quote|fee|charge|cost)(?: per (?:person|ticket))?|(?:price|rate|fee|cost) (?:for|of|per) (?:a |each |the )?(?:paid )?${place}|(?:price|rate|fee|fare)|tickets?|admission|paid seats?|entry|registrations?)`;
const unit = String.raw`(?: ?(?:each|apiece|(?:per|a|for (?:a|one|each)) (?:single |paid )?${place}))?`;
const declaration = whole(
  String.raw`(?:${setting}|${upcoming})\s*(?:will (?:cost|pay|be(?: priced at)?)|should (?:cost|pay|be(?: priced at)?)|must (?:pay|be)|(?:is|are)(?: (?:now|set at|priced at))?|costs?|pays?|=|:|—|–)\s*VALUE${unit}`,
);
const assignment = [
  declaration,
  whole(
    String.raw`(?:set|change|update|revise|adjust|make|price|list|sell|offer|put|move|raise|lower|increase|reduce|decrease|switch) ${setting} (?:to|at|as|for|=) VALUE${unit}`,
  ),
  whole(
    String.raw`(?:charge|quote|use|adopt|apply|publish|list|make) (?:(?:${upcoming}|(?:a|the|our) (?:price|rate|fee) of) )?VALUE(?: (?:as|for) ${setting})?${unit}`,
  ),

  whole(
    String.raw`(?:price|sell|offer|list|quote) (?:${upcoming}|(?:the |each )?(?:paid )?${place}) (?:at|for) VALUE${unit}`,
  ),
  whole(
    String.raw`(?:use|apply|adopt|quote|try) (?:a |an )?VALUE (?:${setting})${unit}`,
  ),
];
const moneyContext =
  /\b(?:ticket|seat|admission|registration|booking|price|fee|signup|sign-up|rate|registrant|participant|attendee)s?\b/i;
const uncertainty =
  /\b(?:if|unless|maybe|might|or|perhaps|depending|except|example|hypothetical|cancelled|canceled|withdrawn|obsolete|superseded|tentative|provisional|discount|member|early[- ]bird|members?|only after|subject to|provided|pending|deposit|installment|surcharge|tax|minimum|maximum|refund|plus|minus|add|subtract|between|around|approximately|by)\b|[%€£¥]|\b(?:CAD|EUR|GBP|AUD|NZD)\b/i;
const history = whole(
  String.raw`(?:we (?:once|previously|formerly) (?:discussed|charged|quoted|considered|used)|(?:the |our )?(?:old|previous|earlier|former|last) (?:paid )?(?:ticket |admission )?(?:price|rate|fee|quote) (?:was|stood at)|(?:previously|formerly) (?:we )?(?:charged|quoted)) VALUE(?: (?:per ticket|each))?`,
);
const protectedRecord = whole(
  String.raw`(?:(?:keep|leave|preserve) (?:all |the )?(?:existing|earlier|old|original|confirmed|previous|past|current) (?:ticket )?(?:quotes?|prices?|bookings?|reservations?|registrations?)(?: (?:unchanged|intact|untouched|alone|as quoted|as originally quoted))?|(?:(?:bookings?|registrations?|reservations?) already (?:made|taken|confirmed)|(?:already[- ]booked|confirmed|previous|existing|past) (?:bookings?|registrations?|attendees?|reservations?)) (?:retain|keep) their (?:original |existing )?(?:prices?|quotes?))`,
);
const background = whole(
  String.raw`(?:(?:the |our )?(?:(?:advance|early|general|online|standard|regular) )?(?:registration|sign[- ]?ups?|bookings?|reservations?|enrollment) (?:is |are |has |have )?(?:already |now )?(?:open|closed|opened|ended)|(?:the |our )?(?:invoice|budget|expense|cost)(?: is| was) (?:under control|settled|paid|covered|unchanged|VALUE))`,
);

const neutralPrefix = /^(?:please|could you|can you|let['’]s)\s+/i;
function words(text: string) {
  return text
    .trim()
    .replace(/[.!]$/, "")
    .replace(neutralPrefix, "")
    .replace(/\s+/g, " ");
}

function clauses(text: string) {
  return text
    .split(/(?<=[.!?])\s+|[;\n]+|,?\s+but\s+/i)
    .map(words)
    .filter(Boolean);
}

function template(text: string) {
  let marked = text;
  for (const { literal } of citedMoney(text, text))
    marked = marked.replaceAll(literal, "VALUE");
  return marked;
}

function inactive(text: string) {
  const marked = template(text);
  return (
    history.test(marked) ||
    protectedRecord.test(marked) ||
    background.test(marked)
  );
}

function withoutAudience(text: string) {
  return text
    .replace(qualifier, " ")
    .replace(/^[,\s]+|[,\s]+$/g, "")
    .replace(neutralPrefix, "")
    .replace(/\s+/g, " ");
}
function assigns(text: string) {
  if (uncertainty.test(text) || !moneyContext.test(text)) return false;
  return assignment.some((p) => p.test(withoutAudience(text)));
}

const documentName = String.raw`(?:rate[- ]?card|price list|rate sheet|price sheet|pricing (?:sheet|memo|notice|policy|schedule)|tariff|flyer|poster|brief|sheet|memo|notice|schedule|document|source|card|list|bulletin|announcement|guide|policy|table|note|plan)`;
const genericDocument = whole(documentName);
const priceLabel = String.raw`(?:(?:the|our|its|approved|published|listed|posted|updated|new|current|final|per-person|standard|paid|official|applicable|specified|stated|quoted) )*(?:(?:(?:ticket|admission|entry|registration) )?(?:amount|figure|rate|price|fee|quote)|value)`;
const pointer = new RegExp(
  String.raw`\b(?:${priceLabel}\s+)?(?:(?:shown|printed|listed|specified|stated|quoted|given|recorded|published|posted|documented|found|set out)\s+)?(?:on|in|from|according to|per)\s+(?:(?:the|our|that|attached|current|updated|new|approved)\s+)*([\w -]{1,64})$`,
  "i",
);
const sourceInstruction = whole(
  String.raw`(?:use|apply|adopt|match|copy|take|follow) VALUE(?: (?:as|for) ${setting})?`,
);
function sourceName(sentence: string) {
  const text = withoutAudience(sentence).replace(
    new RegExp(String.raw` (?:as|for) ${setting}$`, "i"),
    "",
  );
  const m = pointer.exec(text);
  if (
    !m ||
    uncertainty.test(sentence) ||
    /\b(?:and|then|but|without|only|except|instead)\b/i.test(m[1])
  )
    return;
  const name = m[1].trim();
  const marked = text.slice(0, m.index) + "VALUE";
  if (
    !assigns(marked) &&
    !(sourceInstruction.test(marked) && moneyContext.test(sentence))
  )
    return;
  return name;
}

function normalizedName(text: string) {
  return text
    .toLowerCase()
    .replace(/[-_]/g, " ")
    .replace(/[^a-z\d ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function lookupDocument(
  name: string,
  documents: readonly Source[],
  titles: ReadonlyMap<string, string>,
) {
  const label = normalizedName(name);
  const named = documents.filter(
    (s) =>
      [s.id, titles.get(s.id) ?? ""].some((n) => normalizedName(n) === label) ||
      (" " + normalizedName(s.text) + " ").includes(" " + label + " "),
  );
  if (named.length) return named.length === 1 ? named[0] : undefined;
  // “The rate card” can refer to a single selected attachment whose storage
  // ID is opaque. A specifically named or competing document needs resolution.
  const attachments = documents.filter(
    (s) => s.id !== "brief" && !s.id.startsWith("request-"),
  );
  return genericDocument.test(name) && attachments.length === 1
    ? attachments[0]
    : undefined;
}
const unrelatedCost = whole(
  String.raw`(?:(?:the|our|planned|projected|total|workshop|venue|material|materials|room|food|shipping|staff) )*(?:costs?|expenses?|budget|rental)(?: (?:estimate|total|cost))?\s*(?:is|was|are|=|:)\s*VALUE`,
);
const withdrawn =
  /\b(?:ignore|cancel(?:led)?|withdraw(?:n)?|supersed(?:e|ed)|retract(?:ed)?|disregard|instead|replaced|expired|except|conditional|overridden|override|revoked|restricted|pending|provided|only|subject to)\b/i;
function sourceFact(source: Source): PriceEvidence | undefined {
  if (source.truncated) return;
  const candidates: PriceEvidence[] = [];
  for (const quote of source.text
    .split(/(?<=[.!?])\s+|[\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    for (const sentence of clauses(quote)) {
      const marked = template(sentence);
      if (inactive(sentence) || unrelatedCost.test(marked)) continue;
      if (withdrawn.test(sentence) || uncertainty.test(sentence)) return;
      const money = citedMoney(source.text, sentence);
      if (!money.length) {
        if (
          /\b(?:not|never|uncertain|changed|unknown|undecided|unconfirmed)\b/i.test(
            sentence,
          )
        )
          return;
        continue;
      }
      // The whole sentence must describe the ticket setting. "The approved
      // room rental is $90" or "The rate is not $90" cannot supply a price.
      if (money.length !== 1 || !declaration.test(withoutAudience(marked)))
        return;
      candidates.push({ ...money[0], sourceId: source.id, quote });
    }
  }
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function readTicketPrice(
  request: string,
  sources: readonly Source[],
  currentPriceCents: number,
  titles: ReadonlyMap<string, string> = new Map(),
): PriceReading | undefined {
  const original = sources.at(-1);
  if (!original || original.truncated || original.text !== request) return;
  const active = clauses(request).filter((part) => !inactive(part));
  // A copied rate from a conditional or compound document instruction must
  // not fall through to the older literal-only decoder.
  const refersToRate =
    /\b(?:ticket price|admission fee|price|rate)\b/i.test(request) &&
    new RegExp(String.raw`\b${documentName}\b`, "i").test(request) &&
    /\b(?:from|according to|using|on|in|per|match|copy)\b/i.test(request);
  const unclear =
    refersToRate && !citedMoney(request, request).length
      ? {
          question:
            "Which single approved ticket rate and source apply to future paid bookings?",
        }
      : undefined;
  if (active.length !== 1) return unclear;
  const [sentence] = active;
  const name = sourceName(sentence);
  if (name) {
    const document = lookupDocument(name, sources.slice(0, -1), titles);
    const evidence = document && sourceFact(document);
    return evidence
      ? { evidence }
      : {
          question:
            "Which source gives the final price for a single paid ticket? Please identify one current rate.",
        };
  }
  const money = citedMoney(request, sentence);
  let selected = money[0],
    directive = sentence;
  if (money.length === 2) {
    const [before, after] = money;
    const transition = "from " + before.literal + " to " + after.literal;
    const at = sentence.toLowerCase().indexOf(transition.toLowerCase());
    if (at < 0) return;
    directive =
      sentence.slice(0, at) +
      "to " +
      sentence.slice(at + transition.length - after.literal.length);
    if (before.cents !== currentPriceCents)
      return {
        question:
          "The starting price in your request differs from the current ticket price. Which new rate should apply?",
      };
    selected = after;
  }
  if (
    !selected ||
    money.length > 2 ||
    !assigns(directive.replace(selected.literal, "VALUE"))
  )
    return unclear;
  const quote = sourceSentence(request, sentence);
  return quote
    ? { evidence: { ...selected, sourceId: original.id, quote } }
    : undefined;
}

function sourceSentence(request: string, instruction: string) {
  return request
    .split(/(?<=[.!?])\s+|[\r\n]+/)
    .map((s) => s.trim())
    .find((s) => clauses(s).includes(instruction));
}
