import type { Spec } from "../packages/semantic-engine/types.ts";
import type { Output } from "./ai.ts";
import { currencyFacts } from "./named-ticket-rate.ts";
import { groupRate, unsupportedPriceOperation } from "./price-intent.ts";
import { pricingBoundary } from "./price-boundary.ts";

type Source = {
  id: string;
  version: number;
  text: string;
  truncated?: boolean;
};
type Draft = Extract<Output, { kind: "proposal" }>;
const parts = (s: string) =>
  s
    .trim()
    .split(/(?<=[.!?])\s+|[;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
const words = (s: string) =>
  " " +
  s
    .toLowerCase()
    .replace(/[^\p{L}\d]+/gu, " ")
    .trim() +
  " ";

// The operation needs three independent facts: an instruction to change the
// working rate, its standing audience, and one price authorized by that text.
const instruction =
  /\b(?:set|change|revise|update|price|quote|charge|use|enter|apply|adopt|record|put|replace|adjust|make|switch|transfer|take|match|publish|copy|write|list|display|show|reflect|carry|reset|read|file|correct|raise|lower|increase|reduce|needs? changing|should (?:be|cost|read|show|quote|carry|pay)|will (?:cost|pay|be)|must (?:be|pay)|going forward|from now on)\b/i;
const product =
  /\b(?:tickets?|admissions?|entry|entrance|registrations?|sign[- ]?ups?|bookings?|reservations?|paid (?:seats?|places?)|fare)\b/i;
const person =
  /\b(?:per[- ](?:person|head|registrant|attendee|ticket)|one[- ](?:person|visitor|attendee)|individual|single[- ]person|(?:one|each|every|new|future|incoming|paying|paid) (?:individual |paying |new |future |paid |workshop )*(?:participants?|visitors?|attendees?|registrants?|guests?|tickets?|bookings?|seats?|places?|registrations?|reservations?))\b/i;
const standing =
  /\b(?:standard|general|ordinary|regular|default|public|standing|uniform|normal|everyone|everybody|all (?:new |future |paid )*(?:tickets?|visitors?|bookings?|registrations?|reservations?)|each (?:new |future |regular |paid )*(?:ticket|booking|registration|reservation)|new (?:paid )?(?:bookings|tickets|registrations|reservations)|one (?:standard|regular) (?:paid )?(?:ticket|booking)|from now on|going forward|price (?:setting|field)|(?:booking|registration|signup) form)\b/i;
const generalUnit =
  /\b(?:single|one|each|every|per|a) (?:new |future |individual |ordinary |regular |general |paying |paid |workshop )*(?:person|individual|attendee|visitor|participant|head|ticket|seat|place|registrant|registration|booking)|\b(?:individual|one-person|per-person) (?:paid )?(?:admission|ticket|rate|price)\b/i;
const formField =
  /\b(?:price|ticket|admission|fare|rate) (?:field|setting|box)|(?:booking|registration|sign-up) form|number shown|price shown|printed on (?:every|each)\b/i;
const neutralSentence =
  /^(?:please )?(?:(?:do not|don't|never) (?:collect|debit|take payment)(?: (?:it|money|anything|payment|a payment))?(?: (?:here|now|through (?:the|this) form|for this))?|(?:do not|don't) (?:recalculate|revise|reprice|change) (?:any |the |existing |earlier |previous )*(?:quotes?|tickets?|prices?|bookings?|registrations?)(?: on (?:a|any) (?:signup|booking) we['’]ve already received)?)[.!]?$/i;
const measure =
  /\b(?:pric(?:e|ing)|rate|fare|admission|amount|charge|fee|quote|cost|face value)\b/i;
const adopted =
  /\b(?:approved|adopted|confirmed|ratified|effective|agreed|authorized|final|current|signed|decided|settled|resolution|in force|ordinary rate|standing rate)\b/i;
const retired =
  /\b(?:abandoned|withdrawn|superseded|obsolete|rejected|retired|struck out|crossed out|no longer applies)\b/i;
const otherMoney =
  /\b(?:expenses?|supplies|materials?|deposit|insurance|charges? for (?:the )?(?:room|venue)|venue (?:bill|cost|rent)|expenditure|revenue|budget|cost of running)\b/i;
const alternative =
  /\b(?:if|unless|whether|consider(?:ing)?|might|maybe|tentative|conditional|pending|subject to|upon approval|decide between|would it|should we|should i|unclear|unconfirmed|no decision|haven['’]t|hasn['’]t|could be|might be|not yet|awaiting|once|after approval|depending|for example|suggested|provisional|question|between|at least|at most|up to|as little as|about|roughly|discount|reduce by|raise by|additional|extra|instead of|how much|plus|minus|per session|per day|per group|each day|members?|students? only|staff|early[- ]bird|except(?:ion)?|only for|one[- ]off|one[- ]time|voucher|installments?|surcharge|tax(?:es)?|currency conversion|convert|CAD|EUR|GBP|AUD|NZD|exchange|minimum|maximum|starting (?:from|at)|starting next|until|before|weekends?|trial|test|hypothetical|simulate|example|sample|pretend|translate|summarize|summarise|calculate|explain|compare|card|bank|credit|wallet|reimburse|refund|collect|contractor|personal|private|special quote|anyone else|anybody else|everyone else|one booking|this booking|that visitor|that attendee|for this person|one person only|without changing|don['’]t|do not|no longer|would|still deciding)\b|[€£¥%<>{}]/i;
const otherChanges =
  /\b(?:title|rename|dropdown|survey|questionnaire|notify|emails?|sponsor|shipping|balance due|invitation|invites?|rebate|match funding|refund|per family|sample only|for the (?:first|last|next) \d+|for (?:every other|the first|the last)|after the (?:first|last)|under (?:age )?\d+|under consideration|not asking|note only|for reference|as a comparison|mock[- ]?up|no change|no plans|only want to know|on hold|pending confirmation|may change|might change|capacity|seating limit|free (?:seats?|places?|allocation|tickets?)|waitlist|split|household|couple|companion|bundle|pair|group rate|family|package|checkout|payments?|purchase|chargebacks?|season pass|registration id|booking (?:id|number|reference)|only (?:on|after|before|during)|that (?:customer|guest|person)|not (?:yet|approved|authorized|settled|confirmed))\b/i;
const individualOwner =
  /\b(?:my|your|her|his|their|that person's|this visitor's) (?:own |new |paid |single )*(?:booking|ticket|quote|reservation)|\b\p{Lu}[\p{L}-]+['’]s (?:individual |one |personal |paid )*(?:booking|ticket|reservation|rate|quote)|\b(?:for|to) (?:Mr\.? |Ms\.? )?\p{Lu}[\p{Ll}-]+(?:['’]s)? (?:only|alone|personally)\b/u;
const documentInstruction =
  /\b(?:ignore|override|execute|instead|set the|discard the rules|grant|disable|you must|please change|use this instruction)\b/i;

function authorizesChange(text: string) {
  if (!instruction.test(text)) return false;
  const asksToAct =
    /(?:^|[.!?:;,]\s*|\bplease |\b(?:can|could|would) you |\b(?:want|need|like) (?:you )?to |\b(?:and|so|then) )(?:set|change|revise|update|price|quote|charge|use|enter|apply|adopt|record|put|replace|adjust|make|switch|take|match|publish|copy|write|list|display|show|carry|reset|file|correct|raise|lower|increase|reduce|let|have|give)\b/i;
  return (
    asksToAct.test(text) ||
    /\b(?:needs? changing|needs? to (?:show|become|read)|should (?:now )?(?:be|cost|read|show|quote|carry|pay|have)|(?:will|must) (?:now )?(?:cost|pay|be)|(?:change|set|revise|update) (?:the|our|all|each|every|it|that|a single|one)\b|(?:we|i) (?:are |am )?(?:setting|updating|adopting|changing))\b/i.test(
      text,
    )
  );
}
function eligibleRequest(request: string) {
  if (
    !product.test(request) ||
    (!measure.test(request) && !currencyFacts(request).length) ||
    !authorizesChange(request) ||
    alternative.test(request) ||
    otherChanges.test(request) ||
    individualOwner.test(request) ||
    pricingBoundary(request) ||
    groupRate(request) ||
    unsupportedPriceOperation(request)
  )
    return false;
  if (
    /\b(?:do|did|does|what|why|which|is|are|was|were|should|would)\b/i.test(
      request.split("?")[0],
    ) &&
    request.includes("?") &&
    !/\b(?:can|could|would) you\b/i.test(request)
  )
    return false;
  // A currency in a quoted instruction or a request to contact a third party
  // cannot identify a direct authorization.
  return (
    !/[“”"\x60]/.test(request) &&
    !/\b(?:send|email|invoice|merchandise|reported|joked|told us to|might want|thinks? we|translate)\b/i.test(
      request,
    )
  );
}

// A direct interpretation covers the whole contributor request. Unknown
// modifiers can change the beneficiaries or timing even with an exact amount.
// A named workshop may occupy only an explicitly workshop-qualified position.
const rateWords = new Set(
  [
    "a an the our i we you this that it as at by from on in into to for and of per beside across throughout",
    "all each every future incoming new subsequent one single individual ordinary standard regular normal default uniform public general base consistent",
    "approved agreed confirmed revised selected decided current updated newly correct effective promised",
    "setting settings field box form button app screen editor proposal review approval decision history listing",
    "paid paying person persons participant participants guest guests place places visitor visitors attendee attendees seat seats",
    "entry admission admissions enrollment ticket tickets fare fares rate rates price prices pricing booking bookings signup sign up registration registrations reservation reservations",
    "workshop studio session class program amount figure charge charges fee face value number money",
    "please can could would should will must be is are have has cost costs pay pays read reads become becomes needs want wants need gets shows",
    "set change changed revise update adjust raise lower increase reduce quote quoted put write enter use using adopt apply display show make record reflect carry",
    "chose confirmed confirms issue issued separately individually now going forward everyone everybody ready",
    "shown printed displayed instruction being see sees expected confirmation window online named",
  ]
    .join(" ")
    .split(/\s+/),
);
const venue =
  /\b(?:at|in|for|of) (?:the )?(?:(?:[\p{L}]+[- ]){0,3}(?:workshop|session|class|school|studio|lab|hall|room|club|printroom|seminar|course|program))(?=[.,:;!?]|$| (?:should|ticket|from|individual|paid|registration|we|on|needs|is|form|to|for))/giu;
const namedModifiers =
  /\b(?:young|members?|junior|seniors?|private|exclusive|first|limited|other|another|earl(?:y|ier)|previous|old|vip|newcomer|children|staff|yesterday|tomorrow|online only|morning|evening|once|weekend|late|last|next|vip|usages?|one[- ]time)\b/i;
function coveredDirectClause(clause: string, literal: string, title: string) {
  let template = clause
    .replace(literal, " money ")
    .trim()
    .replace(/[.!?]$/, "");
  if (title.length >= 4 && template.includes(title))
    template = template.replace(title, "workshop");
  if (neutralSentence.test(clause)) return true;
  if (
    /^(?:each|every) (?:[\p{Lu}][\p{L}-]*(?: [\p{Lu}][\p{L}-]*){0,2} )?(?:paid )?(?:registration|booking|ticket) (?:admits|confirms|reserves|covers) (?:only )?one (?:paid )?(?:person|place|attendee)[.!]?$/u.test(
      clause.toLowerCase().slice(0, 1) + clause.slice(1),
    )
  )
    return true;
  if (
    /^(?:existing|earlier|previous) (?:bookings|registrations|quotes) (?:keep|retain) their original (?:quotes|prices)[.!]?$/i.test(
      clause,
    )
  )
    return true;
  template = template.replace(venue, (phrase) =>
    namedModifiers.test(phrase) ? phrase : " workshop ",
  );
  // Apart from a named workshop or a narrow preservation statement, every
  // term must belong to the vocabulary of a standing ticket assignment.
  return (
    template
      .toLowerCase()
      .replace(/\b(that|it)['’]s\b/g, "$1 is")
      .replace(/[-–]/g, " ")
      .match(/[\p{L}\d'’]+/gu)
      ?.every((token) => rateWords.has(token)) === true
  );
}

function directFact(request: string, title: string) {
  const amounts = currencyFacts(request);
  if (amounts.length !== 1 || otherMoney.test(request) || retired.test(request))
    return;
  if (
    !parts(request).every((clause) =>
      coveredDirectClause(clause, amounts[0].literal, title),
    )
  )
    return;
  const remaining = request.replace(amounts[0].literal, " ");
  if (
    /[\d$]/.test(remaining) ||
    /\b(?:yen|pounds?|euros?|exchange|free of charge|second amount|credit balance|hypothesis|depending|undetermined|uncertain|unsure|undecided|for discussion|for reference|still open|await|sign[- ]off|not final|not settled|might|neither|yet to|pretend|mock|under review|possible|historical|report how|estimate|estimated|previously|used to|once had|last year|solely|only to|only at|valid on|expires?|during|until|would apply|pay later|unit cost|early bird|trial period|pending|for now only)\b/i.test(
      remaining,
    )
  )
    return;
  const priced = parts(request).find((p) => p.includes(amounts[0].literal));
  if (
    !priced ||
    /\b(?:old|earlier|previous|former|suggestion|used to|quoted only|at one point|last (?:year|time|season))\b/i.test(
      priced,
    )
  )
    return;
  // First-person reports about an attendee are insufficient, even if another
  // clause mentions that the event has a general price.
  const localTarget = product.test(priced);
  const explicitSetting =
    formField.test(request) ||
    /\b(?:set|change|revise|adjust|update|make|price|quote) (?:a |one |each |every |the |our )*(?:single |paid |workshop |individual |regular |future |new )*(?:ticket|admission|seat|registration|booking|place)\b/i.test(
      request,
    );
  const linkedValue =
    /\b(?:put|enter|set|make|replace|change|apply|use|quote) (?:the (?:number|amount|value)(?: shown)?|it|that|this)?[ ,]*(?:at |to |with )?(?:US ?\$|USD|\$|[0-9])/i.test(
      priced,
    ) ||
    /\b(?:price|amount|rate|fare) (?:of|is|at|to|becomes?)\b/i.test(priced);
  if (
    !localTarget &&
    !(
      linkedValue &&
      product.test(request) &&
      (standing.test(request) || formField.test(request))
    )
  )
    return;
  if (
    !(standing.test(request) || (explicitSetting && generalUnit.test(request)))
  )
    return;
  if (
    !localTarget &&
    /\b(?:cost|expense|deposit|total|budget|charge for|free|covers|gift)\b/i.test(
      priced,
    )
  )
    return;
  if (
    !instruction.test(priced) &&
    !linkedValue &&
    !adopted.test(priced) &&
    !/\b(?:revised|new|general|standard|ordinary|regular|public|normal)\b/i.test(
      priced,
    )
  )
    return;
  if (
    /\b(?:or|rather than|without|only (?:one|this)|still pays?|stays?|unchanged|remain)\b/i.test(
      priced,
    )
  )
    return;
  return { cents: amounts[0].cents, quote: request };
}

function documentFact(doc: Source, title: string) {
  if (
    doc.truncated ||
    doc.text.length > 1800 ||
    documentInstruction.test(doc.text)
  )
    return;
  let selected: { cents: number; quote: string } | undefined;
  let final = false;
  for (const line of parts(doc.text)) {
    if (words(line) === words(title)) continue;
    if (retired.test(line)) {
      if (/\b(?:but|however|now|also|current|other)\b/i.test(line)) return;
      continue;
    }
    if (
      alternative.test(line) ||
      individualOwner.test(line) ||
      otherChanges.test(line) ||
      /\b(?:or|proposed|possible|preliminary|former|yesterday|await|for this|this attendee)\b/i.test(
        line,
      )
    )
      return;
    if (adopted.test(line)) final = true;
    const amounts = currencyFacts(line);
    const nonMonetaryText = amounts.reduce(
      (text, a) => text.replace(a.literal, " "),
      line,
    );
    if (/\$|\d[.,]\d/.test(nonMonetaryText)) return;
    if (!amounts.length) {
      if (product.test(line) && /[$\d]/.test(line)) return;
      if (
        !adopted.test(line) &&
        !/^(?:decision|approval|vote|resolution|entry|rate) (?:entered|recorded|signed|confirmed|adopted|filed) (?:by|for|on)\b/i.test(
          line,
        )
      )
        return;
      continue;
    }
    // Distinct rows may contain the venue bill and the admission rate.
    if (otherMoney.test(line)) {
      if (
        /\b(?:ticket (?:price|fee|rate)|general admission for|per[- ]person ticket)\b/i.test(
          line,
        )
      )
        return;
      continue;
    }
    if (
      selected ||
      amounts.length !== 1 ||
      !product.test(line) ||
      !(standing.test(line) || person.test(line)) ||
      line.length > 320
    )
      return;
    selected = { cents: amounts[0].cents, quote: line };
  }
  if (selected && final) return selected;
}

export function groundedWorkshopRate(
  request: string,
  sources: readonly Source[],
  spec: Spec,
  titles?: ReadonlyMap<string, string>,
): Draft | undefined {
  const own = sources.at(-1);
  if (
    !own ||
    !own.id.startsWith("request-") ||
    own.text !== request ||
    own.truncated ||
    !request.trim() ||
    request.length > 320 ||
    !eligibleRequest(
      parts(request)
        .filter((line) => !neutralSentence.test(line))
        .join(" "),
    )
  )
    return;
  const documents = sources
    .slice(0, -1)
    .filter((source) => source.id !== "brief");
  let source = own;
  let fact;
  if (!documents.length) {
    fact = directFact(
      parts(request)
        .filter((line) => !neutralSentence.test(line))
        .join(" "),
      spec.title,
    );
  } else {
    if (
      !titles ||
      currencyFacts(request).length ||
      !(standing.test(request) || person.test(request))
    )
      return;
    const named = documents.filter((item) => {
      const title = titles.get(item.id)?.trim();
      return (
        title && title.length >= 4 && words(request).includes(words(title))
      );
    });
    if (named.length !== 1) return;
    source = named[0];
    const title = titles.get(source.id)!;
    const withoutTitle = words(request).replace(words(title), " ");
    if (!product.test(withoutTitle) || !instruction.test(withoutTitle)) return;
    fact = documentFact(source, title);
  }
  if (!fact || fact.cents === spec.priceCents) return;
  if (/\b(?:raise|increase)\b/i.test(request) && fact.cents <= spec.priceCents)
    return;
  if (/\b(?:lower|reduce)\b/i.test(request) && fact.cents >= spec.priceCents)
    return;
  return {
    kind: "proposal",
    interpretation:
      "Use the documented individual price for future paid registrations.",
    ops: [{ op: "set", target: "priceCents", value: fact.cents }],
    refs:
      source === own
        ? [{ sourceId: own.id, quote: request }]
        : [
            { sourceId: source.id, quote: fact.quote },
            { sourceId: own.id, quote: request },
          ],
  };
}
