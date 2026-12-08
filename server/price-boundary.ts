import {
  citedMoney,
  money as fare,
} from "../packages/semantic-engine/quoted-usd.ts";

// These decisions can only stop a proposed edit. Sources and current prices
// supply evidence for edits; neither can ask the workshop to bill an attendee.
type Boundary = { outside: string } | { question: string };
const finance =
  "The workshop sets one USD quote for future paid places. It cannot bill cards, sell add-ons, or redeem checkout promotions.";
const existing =
  "A price change applies to future paid registrations. An existing registration keeps the quote recorded when it was submitted.";
const bundles =
  "The workshop reserves one place per registration. It cannot price bundles or award tickets according to the contents of a purchase.";
const currency =
  "Ticket quotes use USD. The workshop cannot sell tickets in a different currency or settle the proceeds.";
const question =
  "Which final USD price should one future paid registration use, and has the organizer settled on it?";

const leadVerb =
  /^(?:please\s+)?(?:(?:can|could|would) you\s+(?:please\s+)?|(?:i|we)(?: would like| want| need) (?:you )?to\s+|we should\s+)?([a-z]+)\b\s*(.*)$/;
const money =
  /[$£€¥]\s*\d|\b\d+(?:\.\d+)?\s+(?:dollars?|euros?|pounds?|yen)\b|\b(?:usd|gbp|eur|jpy)\s*\d/;
const denomination = String.raw`(?:gbp|eur|jpy|cad|aud|nzd|chf|sterling|euros?|yen|swiss francs|canadian dollars|australian dollars|(?:british )?pounds)`;
const foreign = new RegExp(
  String.raw`(?:[£€¥]|(?:ca|au|nz)\$)\s*\d|\b${denomination}\s*\d|\d\s*${denomination}\b|\b(?:in|using) ${denomination}\b`,
);
const pricing =
  /\b(?:tickets?|admissions?|paid (?:seats?|places?)|entry fees?|registration fees?|class|workshop|ticket (?:price|rate))\b/;
const priceWord =
  /\b(?:prices?|pricing|fees?|rates?|admissions?|tickets?|paid (?:places?|seats?))\b/;

function unsupported(verb: string, terms: string): string | undefined {
  if (
    /^(?:the |our )?(?:workshop |event )?(?:title|name|capacity|headcount|dropdown|form field)\b/.test(
      terms,
    )
  )
    return;
  const requestedTerms = terms.split(
    /\b(?:from|according to|as printed on|based on)\b/,
  )[0];
  if (foreign.test(requestedTerms)) {
    if (
      verb === "settle" &&
      /\b(?:proceeds|payment|balance|account)\b/.test(terms)
    )
      return currency;
    if (
      /^(?:offer|sell|set|price|list|quote|charge)$/.test(verb) &&
      pricing.test(terms) &&
      !/\b(?:usd|us dollars?)\b|(?<![a-z])\$\s*\d/.test(terms)
    )
      return currency;
  }
  if (
    /^(?:backdate|reprice|replace|rewrite|recalculate|change|update|overwrite)$/.test(
      verb,
    ) &&
    /\b(?:quotes?|quoted (?:price|amount)|receipts?|bookings?|registrations?)\b/.test(
      terms,
    ) &&
    /\b(?:retroactively|retroactive|already (?:sent|issued|booked|registered)|(?:previously|earlier) (?:issued|sent)|(?:past|existing|prior|old) (?:quotes?|bookings?|receipts?|registrations?)|on file)\b/.test(
      terms,
    )
  )
    return existing;
  if (
    /^(?:charge|debit|bill|invoice|collect)$/.test(verb) &&
    /^(?:(?:the|their|our|all|each|every|attendees?'|registrants?'|customers?'|participants?')\s+)*(?:(?:credit|debit|payment|saved|stored)\s+)*cards?\b|\b(?:on|from|against|to) (?:their |the |a )?(?:credit|debit|payment|saved|stored) cards?\b|\b(?:already registered|existing registrants?)\b.{0,32}\b(?:again|another|extra|more)\b/.test(
      terms,
    )
  )
    return finance;
  if (
    /^(?:charge|bill|collect|sell|offer|add)$/.test(verb) &&
    /\b(?:add[- ]on|insurance|surcharge|premium)\b/.test(terms) &&
    /\b(?:separately|in addition|on top|additional (?:fee|charge)|extra (?:fee|charge))\b/.test(
      terms,
    )
  )
    return finance;
  if (
    /^(?:redeem|apply|use|honou?r|give|grant)$/.test(verb) &&
    /\b(?:codes?|coupons?|vouchers?)\b/.test(terms) &&
    /\b(?:discount|rebate|waive|off at checkout)\b/.test(terms)
  )
    return finance;
  if (
    /^(?:give|award|grant|offer|include)$/.test(verb) &&
    /\bfree (?:admissions?|entr(?:y|ies)|tickets?|places?|seats?)\b/.test(
      terms,
    ) &&
    /\b(?:for every|for each|with every|when (?:they|someone|you) buy)\b/.test(
      terms,
    ) &&
    /\b(?:paid|paying|bought|purchased|purchase)\b/.test(terms)
  )
    return bundles;
  if (
    /^(?:combine|bundle|package|offer|sell)$/.test(verb) &&
    /\b(?:both|two|three|multiple|several|\d+) (?:different |separate )?(?:workshops|classes|events)\b/.test(
      terms,
    ) &&
    /\b(?:package|bundle|checkout|together|one (?:price|pass|ticket))\b/.test(
      terms,
    )
  )
    return bundles;
}

export function pricingBoundary(request: string): Boundary | undefined {
  const clauses = request
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/["“][^"”]+["”]/g, (quoted) =>
      /[a-z]/.test(quoted) ? "quoted text" : quoted,
    )
    .trim()
    .split(
      /(?<=[.!?])\s+|[;\n]+|,?\s+(?:and(?: then)?|but|then)\s+(?=(?:please |do not |don't |use |charge |debit |settle |set |offer |sell |give |apply |add |replace |leave |wait |keep |preserve ))/,
    )
    .map((clause) => clause.trim());
  let pending = false;
  for (const clause of clauses) {
    const instruction = clause
      .replace(
        /^(?:actually,|instead,|for now,|going forward,|from now on,|yes,|okay,)\s*/,
        "",
      )
      .split(
        /\b(?:without|rather than|instead of|while (?:keeping|leaving)|for comparison)\b/,
      )[0];
    const match = leadVerb.exec(instruction);
    if (match) {
      const [, verb, terms] = match;
      const why = unsupported(verb, terms);
      if (why) return { outside: why };
      if (
        /^(?:set|enter|post|publish|change|update|price|quote|offer|sell|list|adopt|make|use)$/.test(
          verb,
        ) &&
        priceWord.test(terms)
      ) {
        if (
          /\b(?:later|once|when|after|until)\b/.test(terms) &&
          /\b(?:send|sign(?:ed)?|confirm(?:ed)?|receive|approve[ds]?|decide[ds]?)\b/.test(
            terms,
          )
        )
          pending = true;
        else if (
          (money.test(terms) ||
            /\b(?:from|on|according to) (?:our|the)\b/.test(terms)) &&
          !/\b(?:if|might|maybe|example|tentative)\b/.test(terms)
        )
          pending = false;
      }
    }
    if (
      /^(?:would|could|might|is|wouldn't)\b/.test(clause) &&
      money.test(clause) &&
      priceWord.test(clause) &&
      /\b(?:too (?:high|low|much|expensive)|too little|reasonable|seem (?:right|fair)|make sense)\b/.test(
        clause,
      )
    )
      pending = true;
  }
  if (pending) return { question };
}

// A group can attend at an ordinary per-person rate. The unsupported operation
// is selling one admission or quoting one combined price for several people.
const individualRate =
  /\b(?:per (?:person|attendee|participant|seat|head|ticket)|(?:each|every) (?:person|coworker|attendee|participant|team member|paid seat) (?:pays?|owes?|gets|is charged)|(?:dollars?|ticket|pass|admission|place|seat|\d+(?:\.\d{1,2})?) (?:each|apiece)|for each (?:person|coworker|attendee|participant|member|paid seat))\b/i;
const sharedTicket =
  /\b(?:shared|joint) (?:paid )?(?:admission|entry|pass|ticket)\b/i;
const explicitGroupCharge =
  /\b(?:for|covers?|covering|admits?) (?:the |our |their |an? )?(?:whole|entire) (?:team|group|party|family|crew|household)\b|\bper (?:team|group|party|family|household)\b|\b(?:team|family|group|party|household) (?:pass|package|total|ticket)\b/i;
const oneAdmission =
  /\b(?:one|single) (?:paid )?(?:ticket|pass|admission|entry|price|fee)\b/i;
const severalPeople =
  /\b(?:(?:two|three|four|five|six|seven|eight|nine|ten|[2-9]|[1-9]\d+) (?:people|attendees|participants|coworkers|colleagues|members|adults|children)|(?:all|both) (?:of (?:us|them)|attendees|coworkers|participants)|(?:a|our|the) (?:team|party|crew|family|household|group) of)\b/i;

function groupClauses(text: string, maskQuotes = true) {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/["“][^"”]*[a-z][^"”]*["”]/g, (phrase) =>
      maskQuotes ? "quoted wording" : phrase,
    )
    .split(
      /(?<=[.!?])\s+|[;\n]+|,?\s+(?:but|and then|then|versus|whereas)\s+|(?:,\s+|\s+(?:and|or|while)\s+)(?=(?:(?:a|the|one|an) )?(?:individual |single |per |family |group |party |\$\d|usd ))|\s+and\s+(?=(?:sell|set|charge|offer|give|keep)\b)/,
    )
    .map(
      (clause) =>
        clause
          .trim()
          .split(
            /\b(?:without|instead of|rather than|not (?:a|the|per|for)|while (?:keeping|leaving))\b/,
          )[0],
    );
}
function describesGroupPrice(clause: string) {
  if (/^(?:please )?(?:no |never |do not |don't )/.test(clause)) return false;
  if (sharedTicket.test(clause)) return true;
  if (individualRate.test(clause)) return false;
  return (
    explicitGroupCharge.test(clause) ||
    (oneAdmission.test(clause) && severalPeople.test(clause))
  );
}
export function asksForSharedAdmission(request: string) {
  return groupClauses(request).some((clause) => {
    const action = leadVerb.exec(clause);
    if (
      !action ||
      !/^(?:sell|charge|price|offer|quote|make|give|set|add|use|create|issue|allow|admit)$/.test(
        action[1],
      )
    )
      return false;
    if (
      /^(?:(?:a|an|the|our|workshop|event|new|optional|total|planned) )*(?:title|name|capacity|headcount|cost|expense|budget|description|question|dropdown|(?:form|registration) field)\b/.test(
        action[2],
      )
    )
      return false;
    return (
      (/\b(?:tickets?|admissions?|entry|passes|pass|pricing|fees?|rate|price)\b/.test(
        action[2],
      ) ||
        money.test(action[2])) &&
      describesGroupPrice(action[2])
    );
  });
}

// Bind the group scope to the actual quoted number, so that a paragraph can
// still quote a separate individual rate for the same event.
export function citesGroupAmount(text: string, quote: string, cents: number) {
  const cited = quote.toLowerCase().replace(/[’‘]/g, "'");
  return groupClauses(text, false).some(
    (clause) =>
      (clause.includes(cited) || cited.includes(clause)) &&
      describesGroupPrice(clause) &&
      citedMoney(clause, clause).some((token) => token.cents === cents),
  );
}

// A workshop has one USD rate per future paid registration. These checks
// identify a request for a different transaction; they cannot supply a price.
const cohort = String.raw`(?:adults?|child(?:ren)?|kids?|students?|seniors?|members?|non[- ]?members?|guests?|residents?|non[- ]?residents?|everyone else)`;
function recordTieredFares(terms: string, byCohort: Map<string, number>) {
  const after = new RegExp(
    String.raw`\b(${cohort})(?:'s|')?\s+(?:(?:tickets?|admissions?|rates?|prices?|fees?)\s+)?(?:(?:will |should )?(?:pay|pays|costs?|is|are)\s+)?(?:(?:at|to|for)\s+)?(${fare})(?![\w.,]\d)`,
    "gi",
  );
  const before = new RegExp(
    String.raw`(${fare})\s+(?:for|to|from)\s+(?:all |each )?(${cohort})\b`,
    "gi",
  );
  for (const [pattern, amountFirst] of [
    [after, false],
    [before, true],
  ] as const) {
    for (const match of terms.matchAll(pattern)) {
      const literal = match[amountFirst ? 1 : 2];
      const amount = citedMoney(terms, match[0]).find(
        (token) => token.literal === literal,
      );
      if (amount) {
        const group = match[amountFirst ? 2 : 1]
          .replace(/[- ]/g, "")
          .replace(/children|kids?/, "child")
          .replace(/s$/, "");
        byCohort.set(group, amount.cents);
      }
    }
  }
}
export function explicitCheckoutRefusal(
  request: string,
  recognizeCardCollection = true,
  recognizeAccountDebit = false,
): string | undefined {
  // Quoted material, rejected alternatives, past statements and display
  // labels cannot independently request a checkout behavior.
  const clauses = request
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/["“][^"”]*[a-z][^"”]*["”]/g, "quoted wording")
    .split(
      /(?<=[.!?])\s+|[;\n]+|,?\s+(?:but|and then|then)\s+|\s+and\s+(?=(?:store|save|record|charge|let|allow|add|offer|send|give|donate|transfer|remit|do not|don't|never)\b)/,
    );
  const rates = new Map<string, number>();
  let rounding = false,
    remit = false;
  for (const phrase of clauses) {
    const active = phrase
      .trim()
      .replace(
        /^(?:on|at|for) (?:the same|this|our|the) (?:workshop|event|class)[, ]+/,
        "",
      )
      .split(
        /\b(?:without|rather than|instead of|do not|don't|never|not(?! only)|based on|according to|as an? (?:example|reference)|while (?:keeping|leaving))\b/,
      )[0];
    if (
      recognizeAccountDebit &&
      /^(?:(?:at|in|for|on) [a-z' -]{0,45}(?:hall|studio|desk|workshop|session|class|form|checkout),? )?(?:(?:please|can you|could you|we need to|we want to) )*(?:charge|debit|bill|take payment from) (?:(?:my|their|the|that|this|our) |(?:(?:an?|the|each|every|our) )?(?:registrant|customer|attendee|participant|guest|student|buyer)s?'s )?(?:bank account|checking account|payment card|credit card|debit card)\b/.test(
        active,
      )
    )
      return "Charging a bank account or payment card requires a payment service. The workshop can quote ticket prices.";
    if (
      recognizeCardCollection &&
      /^(?:(?:please|can you|could you|we need to|we want to) )*(?:(?:start|begin) (?:collecting|accepting|taking|processing)|collect|accept|take|process) (?:credit |debit |credit and debit )?card payments?(?= (?:on|in|through|from|at|for|and|using|during)\b|[.!?,;]|$)/.test(
        active,
      )
    ) {
      return "The workshop can quote tickets and record registrations. Collecting card payments requires a payment service.";
    }
    const action = leadVerb.exec(active);
    if (!action) continue;
    const [, verb, object] = action;
    if (
      /^(?:(?:the|a|an|our|new|workshop|optional|form) )*(?:title|name|description|label|dropdown|question|field|note)\b/.test(
        object,
      )
    )
      continue;
    if (
      foreign.test(object) &&
      !/\bpounds? of\b/.test(object) &&
      ((/^(?:take|collect|charge|withdraw|accept)$/.test(verb) &&
        /\b(?:from|per|for) (?:each |every |an? |the )?(?:participants?|attendees?|registrants?|tickets?|bookings?)\b(?!['’])/.test(
          object,
        )) ||
        (/^(?:store|record|save|denominate)$/.test(verb) &&
          /^(?:(?:the|our|ticket|admission|registration|paid) )*(?:price|rate|fee|amount|charges?|proceeds)\b.{0,32}\b(?:in|using)\b/.test(
            object,
          )))
    )
      return currency;
    if (/^(?:charge|offer|price|set|bill|quote|sell)$/.test(verb))
      recordTieredFares(object, rates);
    if (
      /^(?:let|allow|enable|offer|sell|add|include|charge)$/.test(verb) &&
      !/\b(?:indicate|report|survey|question|dropdown|already paid|preference|bring(?:ing)? their own)\b/.test(
        object,
      ) &&
      !/\bwithout (?:collecting|charging|processing|taking|billing)\b/.test(
        phrase,
      ) &&
      /\b(?:check ?out|purchase|booking|registration)\b/.test(object) &&
      /\b(?:rentals?|add[- ]ons?|equipment hire|equipment insurance|lunch|meals?|merchandise)\b/.test(
        object,
      ) &&
      (/\b(?:buy|purchase|pay for)\b/.test(object) ||
        (/\bpaid\b/.test(object) &&
          /\b(?:separate|optional|additional|choose|select)\b/.test(object)))
    )
      return "The workshop can record a form answer. Selling a separate item with a ticket requires a checkout feature it does not have.";
    if (
      verb === "round" &&
      /\b(?:ticket|charge|payment|fare|price|purchase|booking)s?\b/.test(
        object,
      ) &&
      /\b(?:up|nearest|next whole)\b/.test(object)
    )
      rounding = true;
    if (
      /^(?:send|transfer|remit|give|donate|contribute)$/.test(verb) &&
      /\b(?:difference|spare change|change|round[- ]?up|remainder|extra|excess)\b/.test(
        object,
      ) &&
      (/\b(?:to|towards?) \b.{0,32}\b(?:charit\w*|fund|nonprofit|non-profit|foundation|cause)\b/.test(
        object,
      ) ||
        (/^(?:donate|contribute)$/.test(verb) && /\bto [a-z]/.test(object)))
    )
      remit = true;
  }
  if (new Set(rates.values()).size > 1)
    return "This workshop has one paid ticket price. It cannot charge different rates based on who registers.";
  if (rounding && remit)
    return "The workshop can change its quoted ticket price. Rounding individual payments and sending the difference to charity requires a payment and transfer system.";
}
