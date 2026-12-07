import { citedMoney } from "./money-request.ts";
import { readTicketPrice, type PriceReading } from "./ticket-price.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Clause = { text: string; quote: string };
type Amount = { literal: string; cents: number };
type Evidence = Amount & {
  sourceId: string;
  quote: string;
  startingCents?: number;
};
export type TicketIntent = PriceReading | { outside: string };

// Price has only one executable meaning: the absolute USD rate for a future
// paid place. The model nominates a passage and value. Determine which amounts
// can play that role from the actual request and selected document, independent
// of the model's answer. Keep immutable passage text for the final cross-check.
const ticket =
  /\b(?:tickets?|admissions?|paid (?:seats?|places?|bookings?|registration|attendees?)|(?:registration|entry|seat|booking) (?:rates?|fees?|prices?))\b/i;
const rate =
  /\b(?:prices?|rates?|fees?|fares?|charg(?:e|ing)|quot(?:e|ing)|pay|costs?)\b/i;
const population =
  /\b(?:registrants?|attendees?|registers?|participants?|registration|reservations?|bookings?|sign[- ]?ups?|enrollment|paid seats?|tickets?|admissions?|paid places?)\b/i;
const priceTheme = (s: string) =>
  ticket.test(s) || (population.test(s) && rate.test(s));
const assignment =
  /\b(?:set|make|quote|charge|use|adopt|apply|try|pick|list|bring|put|update|change|switch|adjust|move|price|sell|offer|should|will|must|going forward|from now|final|chosen|approved|agreed|costs?|pays?|is|are|at|reads?|priced)\b|[:=]/i;
const objective =
  /\b(?:ticket|seat|price|paid|admission|registrant|booking|reservation|participant|cost per|entry fee|registration fee|rate)\b/i;
const uncertainty =
  /\b(?:if|unless|perhaps|maybe|might|would|could be|depending|perhaps|potentially|speculative|pending|subject to|provided that|hypothetical|example|cancel(?:led|ed)?|withdrawn|retracted|not yet|undecided|not sure|unconfirmed|no longer|instead of|less than|more than|at least|at most|up to|between|roughly|approximately|around|haven['’]t (?:chosen|decided|picked|specified)|or)\b/i;
const delta =
  /\b(?:increase|raise|lower|reduce|decrease|adjust|change|cut|bump|add|subtract|discount|drop|take)\b[^.!?;]{0,70}\b(?:by|of|off)\s*(?:\$|USD\b|\d)|\b(?:plus|minus|extra|additional|surcharge|difference)\s+(?:\$|USD\b|\d)|(?:\$[\d.,]+|\d+ dollars?)\s+(?:more|less|off|extra|higher|lower)\b/i;
const protectedQuotes =
  /\b(?:keep|leave|preserv\w*|retain\w*|remain\w*|stay\w*|stand|unchanged|untouched|intact|as issued|as quoted|grandfather\w*)\b/i;
const oldBookings =
  /\b(?:existing|stored|earlier|historic\w*|already|old|prior|previous\w*|confirmed|booked|on file|issued|original)\b/i;
const historical =
  /\b(?:previous(?:ly)?|prior|formerly|former|earlier|last|old|obsolete|draft|archived|once|used to|was|were|had been|discussed|rejected|superseded)\b/i;
const expense =
  /\b(?:spent|spending|expenses?|supplies|room rental|venue rental|materials?|workbooks?|refreshments?|invoices?|budget|postage|printing|catering|guest lecture)\b/i;
const activeEdit =
  /\b(?:set|raise|add|adjust|lower|update|reduce|increase|change|replace|reserve|introduce|switch|apply|rename|remove|cancel|send|delete|approve|reprice|reset|make|email|charge)\b/i;
const multipleSettings =
  /\b(?:and|also|then|plus)\s+(?:also\s+)?(?:set|change|update|delete|rename|raise|replace|increase|reserve|add|charge|debit|approve|reduce|lower|make|send)\b/i;
const currency = /[%€£¥]|\b(?:CAD|EUR|GBP|AUD|NZD|euros?|pounds?|yen)\b/i;
const pricingDocument =
  /\b(?:attach\w*|source|brief|memo|worksheet|document|invoice|letter|minutes|tariff|sheet|table|guide|flyer|poster|list|chart|catalog(?:ue)?|sign|card|policy|schedule|circular|publication|notice|announcement|bulletin|invitation|email|handbill|brochure|board|handout|leaflet|program|minutes|instructions|booklet)\b/i;
const refer =
  /\b(?:from|on|using|follow|in|per|adopt|match|according|printed|approved|signed|copy|apply|use|take|recorded|source|attached)\b/i;
const clarify = (detail?: string): TicketIntent => ({
  question:
    detail ??
    "Which single final rate should apply to one future paid ticket? Please clarify its scope or source.",
});
function parts(text: string): Clause[] {
  return text.split(/(?<=[.!?])\s+|[\r\n]+/).flatMap((s) => {
    const quote = s.trim();
    return quote
      .split(
        /;|,?\s+but\s+|,\s+(?=(?:going forward|now |instead |(?:the |our )?(?:old|previous|earlier|new|future|final|approved|current) (?:price|rate|fee|ticket)|(?:please )?(?:set|use|charge|quote)\b))/i,
      )
      .map((text) => ({ text: text.trim(), quote }))
      .filter((c) => c.text);
  });
}
function past(clause: string) {
  if (uncertainty.test(clause) || multipleSettings.test(clause)) return false;
  return (
    (oldBookings.test(clause) && protectedQuotes.test(clause)) ||
    (historical.test(clause) &&
      !/\b(?:going forward|new price|final price|now use|from now|now charge|now set|instead charge)\b/i.test(
        clause,
      ) &&
      !/\b(?:will|should|could|must)\b/i.test(clause))
  );
}
export function historicalSpending(text: string) {
  return (
    /^(?:we|the (?:team|workshop|organizers?)) (?:already |previously )?(?:spent|paid)\s+(?:\$|USD\b|\d)/i.test(
      text.trim(),
    ) &&
    !multipleSettings.test(text) &&
    !/[;\n]/.test(text)
  );
}
// Interpret grammar on a separate view. Evidence always refers to the original
// passage, including the money token and any surrounding qualifications.
function priceWording(text: string) {
  return text
    .replace(
      /\b(?:I|we) (?:would like|'?d like|want) to (?=(?:set|charge|offer|quote|make|change|use|apply|price|list|sell|adopt)\b)/gi,
      "please ",
    )
    .replace(
      /\b(?:people|anyone|everyone|those) (?:joining|signing up|enrolling|registering|booking) (?:after (?:today|now|this (?:one|change))|from (?:today|now)(?: on)?)\b/gi,
      "future registrants",
    )
    .replace(/\bpaid entry\b/gi, "paid admission")
    .replace(/\b(?:enrolling|enrolment|enrollments?)\b/gi, "registration");
}

// A venue line item describes an input to the budget. Omit an unrequested
// model expense edit only on an entire, explicitly attributed one-amount fact.
export function backgroundCost(text: string) {
  const amounts = citedMoney(text, text);
  if (amounts.length !== 1) return false;
  const form = text.trim().replace(amounts[0].literal, "VALUE");
  return /^(?:(?:the|our) )?(?:hall|venue|room|studio|supplies|materials|equipment|catering)(?: rental| hire)? (?:will cost|costs?|is priced at|is quoted at) VALUE[.!]?$/i.test(
    form,
  );
}
function isIncludedCost(text: string, amount: Amount) {
  const after = text.slice(
    text.indexOf(amount.literal) + amount.literal.length,
  );
  return (
    /^[ ,]*(?:(?:per (?:seat|person|attendee)|each|apiece)[ ,]+)?(?:including|inclusive of|with) (?:all )?(?:materials|supplies|workbooks)(?: included)?[.!]?$/i.test(
      after,
    ) && !expense.test(text.slice(0, text.indexOf(amount.literal)))
  );
}
// A second source can corroborate the verified starting price of a from/to
// change. It can never supply the destination value or replace its citation.
export function confirmsStartingPrice(
  p: { sourceId: string; quote: string },
  cents: unknown,
) {
  if (p.sourceId !== "brief" || typeof cents !== "number") return false;
  const [amount, ...others] = citedMoney(p.quote, p.quote);
  return (
    amount?.cents === cents &&
    !others.length &&
    /^(?:the |our )?(?:current|accepted|existing) (?:paid )?(?:ticket|admission)(?: (?:price|rate|fee))? (?:costs|is|stands at) VALUE[.!]?$/i.test(
      p.quote.replace(amount.literal, "VALUE"),
    )
  );
}
function requestsChange(text: string) {
  // Direct questions and observations have a monetary subject, but convey no
  // authorization to propose that amount. A polite imperative is a request.
  if (
    /[?]/.test(text) &&
    !/^(?:please\b|(?:can|could|will|would) (?:we|you) (?:please )?(?:set|make|update|change|raise|lower|switch|use|quote|charge|adopt|price|bring|apply|list)\b)/i.test(
      text.trim(),
    )
  )
    return false;
  if (
    /\b(?:I (?:saw|noticed|read|heard|wonder|recall)|was advertised|advertised at|is that (?:right|accurate|current)|for (?:discussion|reference) only)\b/i.test(
      text,
    ) &&
    !/\b(?:please (?:set|change|apply)|now set|going forward[, ]+use)\b/i.test(
      text,
    )
  )
    return false;
  return (
    /(?:^|[.,;:]\s*|\b(?:please|you|we|should|me to|going forward|from now on|now)\s+)(?:set|make|quote|charge|use|adopt|apply|list|bring|put|update|change|switch|adjust|move|price|sell|offer|pick|raise|lower|try|copy|match|take|start|follow)\b/i.test(
      text,
    ) ||
    /\b(?:should|must|will pay|we(?:'ve| have) (?:actually )?(?:approved|chosen|decided)|new|future|next|going forward|starting|from (?:now|today)|henceforth)\b/i.test(
      text,
    )
  );
}
export function unsupportedPriceOperation(text: string) {
  const financial =
    /\b(?:refund\w*|reimburse\w*|debit\w*|subscription|subscriptions|installments?|deposits?|coupon\w*|promo(?:tional)? codes?|discount codes?|payment cards?|credit cards?|auction|bids?|bidding|automati(?:c|cally)|recurr(?:ing|ence)|sliding scale|pay.what.you.want)\b/i;
  const billing =
    /\b(?:collect|process|save|saving|charg(?:e|ing))\b.{0,45}\b(?:cards?|credit cards?|payment(?:s| details)?)\b/i;
  const tiered =
    /\b(?:students?|members?|children|seniors?|vip|early[- ]birds?)\b.{0,75}\b(?:everyone else|others|non[- ]?members|adults?|regular|standard)\b|\b(?:first|next) (?:\d+|one|two|three|four|five|ten)\b.{0,80}\b(?:after|remaining|rest|then|others?)\b/i;
  for (const { text: c } of parts(text)) {
    if (
      (!protectedQuotes.test(c) || multipleSettings.test(c)) &&
      (financial.test(c) || billing.test(c) || tiered.test(c)) &&
      !/\b(?:do not|don't|without|no)\s+(?:refund|charge|debit|collect|discount|deposit|subscription)/i.test(
        c,
      )
    )
      return true;
    if (
      oldBookings.test(c) &&
      !protectedQuotes.test(c) &&
      ((/^(?:please )?(?:change|modify|update|set)\b/i.test(c) &&
        /\b(?:stored|already[- ]booked|confirmed|already paid|on file)\b/i.test(
          c,
        ) &&
        /\b(?:quot\w*|bookings?|reservations?|registrations?)\b/i.test(c)) ||
        /\b(?:rewrite|overwrite|reprice|retroactiv\w*|convert|recalculate|bill|debit|correct)\b/i.test(
          c,
        ))
    )
      return true;
  }
  return false;
}
// A group price cannot be applied as the absolute per-registration rate. This
// unit can be stated in a separate sentence or in the cited rate sheet.
export function groupRate(text: string) {
  return /\b(?:per|for (?:a|each|one)|a|each) (?:pair|couple|family|group|bundle|package)\b|\b(?:pair|family|group|bundle|package) (?:rate|price|ticket|fee)s?\b|\b(?:price|rate|fee|admission|ticket|charge|amount|total)\b[^.!?;]{0,65}\bfor (?:both|two|three|four|five|six|ten|[2-9]\d*|[1-9]\d+) (?:people|persons?|attendees?|guests?|seats?|tickets?|registrations?|participants?|adults?|children)\b|\b(?:two|three|four|\d+)[ -]for[ -](?:one|two|\d+)\b/i.test(
    text,
  );
}
function candidates(
  source: Source,
  document: boolean,
  expanded: boolean,
  current: number,
) {
  const found: Evidence[] = [];
  let blocked = false;
  for (const { quote, text: original } of parts(source.text)) {
    const text = expanded ? priceWording(original) : original;
    if (past(text)) continue;
    if (expanded && document && groupRate(text)) {
      blocked = true;
      continue;
    }
    if (
      expanded &&
      document &&
      /^(?:an?|the) (?:early|earlier|original|previous) (?:edition|circular|notice|schedule|flyer|publication|card|sheet|draft) (?:listed|quoted|stated|showed) [^.!?]*\$\d+(?:\.\d{1,2})?[.!]?$/i.test(
        text,
      )
    )
      continue;
    if (
      /["“‘][^"”’]*?(?:\$|USD\b|dollars?\b)[^"”’]*["”’]/i.test(text) ||
      /\b(?:avoid|refrain|postpone|refrained|disallow|defer|don’t|shouldn't|shouldn’t|won’t|won't|mustn't|mustn’t|tentative|unapproved|proposal only|not approved)\b/i.test(
        text,
      ) ||
      uncertainty.test(text) ||
      currency.test(text) ||
      delta.test(text) ||
      multipleSettings.test(text) ||
      (/\b(?:not|never|don['’]t)\b/i.test(text) &&
        !/[,;] not the \w+/i.test(text))
    ) {
      blocked = true;
      continue;
    }
    const amounts = citedMoney(source.text, original);
    let selected = amounts.length === 1 ? amounts[0] : undefined;
    let startingCents: number | undefined;
    if (
      expanded &&
      !document &&
      amounts.length === 2 &&
      priceTheme(text) &&
      /\b(?:change|raise|lower|move|switch|update|adjust|reduce|increase|drop)\b/i.test(
        text,
      )
    ) {
      const [before, after] = amounts;
      if (
        before.cents === current &&
        text
          .toLowerCase()
          .includes(
            ("from " + before.literal + " to " + after.literal).toLowerCase(),
          )
      ) {
        selected = after;
        startingCents = before.cents;
      }
    }
    if (
      amounts.length &&
      ticket.test(text) &&
      expense.test(text) &&
      !historicalSpending(text) &&
      !(expanded && selected && isIncludedCost(text, selected))
    ) {
      // The cost of materials for a ticket is not its selling price.
      blocked = true;
      continue;
    }
    const ancillary =
      /\b(?:optional|separate|sold separately)\b/i.test(text) &&
      !/\b(?:fees?|rates?|ticket|admission|registration|booking|payment|charge)\b/i.test(
        text,
      );
    if (
      historicalSpending(text) ||
      (expanded && backgroundCost(original)) ||
      (expanded &&
        document &&
        selected &&
        /^(?:[\w -]{1,48}:\s*)?(?:venue|hall|studio|room) (?:rental|hire)(?: cost| fee)?\s*:?\s*VALUE[.!]?$/i.test(
          text.replace(selected.literal, "VALUE"),
        )) ||
      ((ancillary || expense.test(text)) &&
        !ticket.test(text) &&
        !activeEdit.test(text))
    )
      continue;
    if (!amounts.length) {
      if (
        /\b(?:obsolete|ignore|subject to|conditional|revoked|depends|disregard|cancel|unconfirmed|pending|only after|contingent|exclusively|subject to|eligibility|minimum|maximum)\b/i.test(
          text,
        )
      )
        blocked = true;
      if (
        !document &&
        !/^for (?:anyone|everyone|people) (?:signing up|booking|registering) after this (?:change|revision)\b/i.test(
          text,
        ) &&
        activeEdit.test(text) &&
        !priceTheme(text) &&
        !/\b(?:set|use|put|apply) (?:that|this|it)\b/i.test(text) &&
        !protectedQuotes.test(text) &&
        !(
          expanded &&
          /^(?:please )?(?:update|reflect (?:this|that) (?:on|in)) (?:the |our )?(?:registration|booking|signup|sign-up) (?:form|page)(?: accordingly| to match)?[.!]?$/i.test(
            text,
          )
        )
      )
        blocked = true;
      continue;
    }
    const mentionsPrice =
      priceTheme(text) || (document && /\b(?:price|rate|fee)\b/i.test(text));
    if (
      !selected ||
      !mentionsPrice ||
      (!assignment.test(text) &&
        !(document && rate.test(text)) &&
        !(
          expanded &&
          document &&
          /^\s*(?:(?:standard|paid|regular|workshop|public|general) )*(?:ticket|admission|registration)s?\s*[:—–-]?\s*VALUE(?: (?:each|apiece|per (?:seat|person|ticket|attendee)))?[.!]?$/i.test(
            text.replace(selected.literal, "VALUE"),
          )
        ))
    ) {
      blocked = true;
      continue;
    }
    if (
      /\b(?:student|vip|members?[- ]only|holders?|discounted|invitation[- ]only|exclusive|wholesale|bulk|early[- ]bird|corporate|donor|under[- ]\d+|child(?:ren)?|coupon|promotional|different (?:event|workshop)|other (?:event|workshop))\b/i.test(
        text,
      )
    ) {
      blocked = true;
      continue;
    }
    if (
      document &&
      /(?:^|:\s*)(?:please )?(?:set|change|override|replace|use|charge|approve|edit|make|ignore|adopt)\b/i.test(
        text,
      )
    ) {
      blocked = true;
      continue;
    }
    if (
      /\b(?:raise|increase|decrease|lower|reduce|drop)\b/i.test(text) &&
      !/\bto\s+(?:\$|USD|\d)/i.test(text)
    ) {
      blocked = true;
      continue;
    }
    if (
      /\b(?:email|contact|consider|discuss|asked about|mentioned|suggested|estimate|owe|borro\w*|credit|revenue|shortfall|surplus|target revenue|profit)\b/i.test(
        text,
      ) &&
      !/\b(?:approved email|email excerpt)\b/i.test(text)
    ) {
      blocked = true;
      continue;
    }
    if (
      !document &&
      /\b(?:cancel|pay me|to me|my card|my account|cash transfer)\b/i.test(text)
    ) {
      blocked = true;
      continue;
    }
    found.push({
      ...selected,
      sourceId: source.id,
      quote,
      ...(startingCents === undefined ? {} : { startingCents }),
    });
  }
  return { found, blocked };
}
const key = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^a-z\d]+/g, " ")
    .trim();
function chooseDocument(
  request: string,
  sources: readonly Source[],
  titles: ReadonlyMap<string, string>,
  expanded: boolean,
) {
  const docs = sources.filter(
    (s) =>
      !s.id.startsWith("request-") &&
      (s.id !== "brief" || /\bbrief\b/i.test(request)),
  );
  const contextOnly = (text: string) =>
    /\b(?:for (?:background|context|filing|reference)(?: only)?|as (?:background|context)|background only)\b/i.test(
      text,
    );
  const clauses = parts(request);
  const current = clauses
    .filter((c) => !(expanded && contextOnly(c.text)))
    .map((c) =>
      expanded
        ? c.text.replace(
            /,\s*not (?:the )?(?:last season['’]s|last year['’]s|old|previous|archived|obsolete)(?: [\w-]+)?[.!]?$/i,
            "",
          )
        : c.text,
    )
    .filter((text) => !past(text))
    .filter(
      (text) =>
        !(
          expanded &&
          /^(?:the |our )?(?:[\w-]+ ){0,3}(?:invoice|receipt|bill|estimate) (?:is (?:only )?(?:about|for)|covers|describes|lists) (?:the )?(?:supplies|materials|rental|catering|equipment)(?: only)?[.!]?$/i.test(
            text,
          )
        ),
    )
    .join(" ");
  if (
    expanded &&
    (!current ||
      /\b(?:missing|unavailable|unattached|not (?:yet )?(?:attached|provided|shared|available|uploaded)|haven['’]t (?:yet )?(?:attached|shared|uploaded))\b/i.test(
        current,
      ))
  )
    return;
  // An attachment offered only as background cannot stand in for a missing
  // source, even when its amount exactly matches the model's chosen price.
  const background = expanded && clauses.some((c) => contextOnly(c.text));
  const ref = " " + key(current.split(/,?\s+not the\s+/i)[0]) + " ";
  const matches = docs.filter((s) => {
    const names = [s.id, titles.get(s.id) ?? "", s.text.split(/[:.]/, 1)[0]];
    return names.some(
      (v) => key(v).length >= 3 && ref.includes(" " + key(v) + " "),
    );
  });
  if (matches.length) return matches.length === 1 ? matches[0] : undefined;
  if (expanded) {
    // An organizer may say "the handout" when the selected attachment is
    // titled "Workshop handout". Match the document type in immutable room
    // metadata, without using the model's nominated amount to pick a file.
    const types = [
      ...ref.matchAll(
        /\b(?:the|our|that|this) (?:attached |workshop )?(\w+)\b/g,
      ),
    ]
      .map((match) => match[1])
      .filter((word) => pricingDocument.test(word));
    const byType = docs.filter((doc) =>
      types.some((word) =>
        (" " + key(titles.get(doc.id) ?? "") + " ").includes(" " + word + " "),
      ),
    );
    if (byType.length) return byType.length === 1 ? byType[0] : undefined;
  }
  if (docs.length !== 1 || background) return;
  const [one] = docs;
  const match =
    /\b(?:from|in|on|using|match|follow) (?:the |our )?([\w-]+) (notice|card|sheet|guide|list|memo|brochure)\b/i.exec(
      request,
    );
  if (
    match &&
    !/^(?:rate|pricing|price|approved|attached|published|signed|listed|printed|current|updated|final|public)$/i.test(
      match[1],
    ) &&
    !(
      " " +
      key([one.id, titles.get(one.id), one.text].join(" ")) +
      " "
    ).includes(" " + key(match[1]) + " ")
  )
    return;
  return one;
}

export function reviewPriceIntent(
  request: string,
  sources: readonly Source[],
  current: number,
  titles: ReadonlyMap<string, string> = new Map(),
  expanded = false,
): TicketIntent | undefined {
  const original = sources.at(-1);
  const wording = expanded ? priceWording(request) : request;
  if (
    !original ||
    original.text !== request ||
    original.truncated ||
    !(
      priceTheme(wording) ||
      (population.test(wording) && citedMoney(request, request).length)
    )
  )
    return;
  // A price in a form label or event name is literal text. Other operations
  // continue to use their appropriate validator.
  if (
    /^\s*(?:please )?(?:rename|retitle|label|relabel|call|name|add (?:an? |the )?(?:optional |new )?(?:dropdown|field)|set (?:the )?(?:title|workshop title|capacity|expense|free (?:seats|places)))\b/i.test(
      request,
    )
  )
    return;
  if (
    unsupportedPriceOperation(request) ||
    (expanded && parts(request).some((c) => !past(c.text) && groupRate(c.text)))
  )
    return {
      outside:
        "This workshop supports one future paid ticket rate. Stored quotes, payment transactions, subscriptions and multiple pricing tiers require a different operation.",
    };
  if (!requestsChange(wording))
    return clarify(
      "Is this a question about the current rate, or a request to change the price of future paid tickets?",
    );
  if (
    /[,;]|\b(?:also|and|then)\b/i.test(request) &&
    /(?:,|;|\b(?:also|and|then))\s*(?:please )?(?:set|make|raise|increase|change|edit|update|revise|lower|reduce|add|remove|reserve|rename)\b[^.!?;]{0,40}\b(?:capacity|expense|budget|free seats?|free places?|dropdown|title|fields?|waitlist)\b/i.test(
      request,
    )
  )
    return clarify(
      "Which changes should be reviewed together? The request includes a setting in addition to ticket price.",
    );
  const previous = readTicketPrice(request, sources, current, titles);
  const direct = candidates(original, false, expanded, current);
  const potentialDoc =
    pricingDocument.test(request) ||
    sources
      .slice(0, -1)
      .some(
        (s) =>
          s.id !== "brief" &&
          (" " + key(request) + " ").includes(" " + key(s.id) + " "),
      );
  const lookup = potentialDoc && refer.test(request) && !direct.found.length;
  if (lookup) {
    if (
      direct.blocked &&
      parts(request).some(
        (c) =>
          !past(c.text) &&
          (uncertainty.test(c.text) ||
            delta.test(c.text) ||
            multipleSettings.test(c.text)),
      )
    )
      return clarify();
    const doc = chooseDocument(request, sources.slice(0, -1), titles, expanded);
    if (!doc || doc.truncated)
      return clarify(
        "Which selected document gives the applicable rate for a future paid ticket?",
      );
    const facts = candidates(doc, true, expanded, current);
    return facts.found.length === 1 && !facts.blocked
      ? { evidence: facts.found[0] }
      : clarify(
          "Which passage states the single final ticket rate? The selected document leaves its value or applicability unresolved.",
        );
  }
  if (direct.found.length === 1 && !direct.blocked)
    return { evidence: direct.found[0] };
  if (
    previous &&
    "evidence" in previous &&
    !parts(request).some(
      (c) =>
        !past(c.text) &&
        (uncertainty.test(c.text) ||
          delta.test(c.text) ||
          multipleSettings.test(c.text)),
    )
  )
    return previous;
  if (previous && "question" in previous) return previous;
  if (!objective.test(request)) return;
  // Keep established word-valued price and general mixed-target validation.
  if (
    !citedMoney(request, request).length &&
    /\b[a-z-]+ dollars?\b/i.test(request) &&
    !uncertainty.test(request)
  )
    return;
  const amounts = citedMoney(request, request);
  const observed =
    direct.found[0] ?? (amounts.length === 1 ? amounts[0] : undefined);
  return clarify(
    observed
      ? "I read " +
          observed.literal +
          ". Is that the final rate for one future paid ticket, and which conditions apply?"
      : undefined,
  );
}
