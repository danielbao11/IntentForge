// This reader recognizes an affirmative edit to one workshop scalar. The
// contributor supplies the operation; a uniquely named document can supply
// its value. No model-selected number or bare reference can authorize a draft.
import type { Output } from "./ai.ts";
import type { NumericTarget, Spec } from "../packages/semantic-engine/types.ts";
import { caps } from "../packages/semantic-engine/validation.ts";
import { currencyFacts } from "./named-ticket-rate.ts";
import { issuedCapacityDecision } from "./issued-capacity.ts";

type Source = {
  id: string;
  text: string;
  version: number;
  truncated?: boolean;
};
type Proposal = Extract<Output, { kind: "proposal" }>;
type Role = {
  target: NumericTarget;
  topic: RegExp;
  scope: RegExp;
  name: string;
};
const admission =
  /\b(?:paid (?:place|seat|visitor|booking|registration)|admission|ticket|entry (?:price|rate|fee)|registration (?:price|rate|fee)|paid attendee)s?\b/i;
const expense =
  /\b(?:cost|costs|expenses?|budget|expenditures?|spend|outlay|grand total|operating[- ]cost)\b/i;
const capacity =
  /\b(?:capacity|headcount|occupancy|registration (?:maximum|ceiling|limit)|attendance (?:cap|maximum|limit)|people overall|people in total)\b/i;
const allocation =
  /\b(?:free|complimentary|sponsored|no[- ]cost|no[- ]charge)\b/i;
const targets: Role[] = [
  {
    target: "priceCents",
    topic: admission,
    scope:
      /\b(?:standard|standing|regular|uniform|ordinary|public|single[- ](?:place|person|ticket)|general admission|per[- ](?:person|paid attendee|paying participant|attendee|ticket)|one[- ]person|all (?:new |future |ordinary |paid )*(?:tickets|bookings|registrations)|(?:each|every) (?:new |future |individual |paying |paid )*(?:ticket|person|registration|visitor|attendee|participant))\b/i,
    name: "standard ticket price",
  },
  {
    target: "expenseCents",
    topic: expense,
    scope:
      /\b(?:full|total|entire|whole|overall|combined|complete|grand total|consolidated|workshop[- ]wide)\b/i,
    name: "total planned workshop expense",
  },
  {
    target: "capacity",
    topic: capacity,
    scope:
      /\b(?:capacity|maximum|headcount|overall|total|ceiling|limit|workshop[- ]wide)\b/i,
    name: "overall workshop capacity",
  },
  {
    target: "freePlaces",
    topic: allocation,
    scope:
      /\b(?:free|complimentary|sponsored) (?:ticket |place |seat )?(?:allocation|allowance|quota|allotment)|\b(?:overall|total|workshop[- ]wide|number of|across (?:the|this) workshop)\b/i,
    name: "complimentary place allocation",
  },
];
const rejected =
  /[?€£¥%]|\b(?:unless|if|whether|until|subject to|pending|assuming|suppose|might|maybe|could|potential|tentative|unapproved|suggestion|provisional|uncertain|undecided|possible|perhaps|after approval|awaiting|waiting|alternative|option|either|or|hypothetical|example|draft|withdrawn|old|historical|archived|previous|rejected|cancelled|revoked|instead|would|only|except|exclusive|not|never|do not|don't|mustn't|cannot|rather than|plus another|both versions|also|another request|second change|refund|discount(?:ed)?|voucher|deposit|balance due|rebate|surcharge|tax|bonus|donation|CAD|AUD|EUR|GBP|approximate|about|roughly|between|minimum|at least|more than|less than|plus|minus|each day|per day|per session|percentage|half|double|supplement|tier|per group|group ticket|household|couple|family|private|personal|certificate|invoice|translation|translate|survey|poster|flyer|handbook|website|sponsor pays|contingent|calendar|booking id|receipt|season|summer|winter|spring|autumn|weekend|weekday|friday|monday|tuesday|wednesday|thursday|saturday|sunday|duration)\b/i;
// Price/quantity deltas and destination or time qualifiers do not describe
// an unconditional absolute setting for this room.
const qualifiedSetting =
  /(?:^|\s)[−-]\s*\d|\b(?:negative|relative|cheaper|additional|extra|more|less|difference|up by|down by|increase by|reduce by|by (?:USD|\$|\d)|(?:other|another|following|previous) (?:room|workshop|event|session)|external|internal worksheet|spreadsheet|email|invoice|brochure|catalog(?:ue)?|mockup|age(?:d)?|older than|younger than|before|during|whenever|enquiry|inquir(?:y|ies)|under consideration|test case|toy|simulation|forecast scenario|estimate only|afternoon|morning shift|evening session|at night|until further approval)\b/i;
const fractionalWritten =
  /\b(?:point|and (?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -]?(?:\w+ )?(?:cents?|hundredths?))\b/i;
const secondaryAction =
  /\b(?:delete|remove|reimburse|send|transfer|collect|debit|credit|withdraw|bill|refund|publish|advertise|email|translate|split|reserve a specific|reissue|rewrite|charge (?:a |the )?(?:card|account)|fundrais\w*|print|draft a reply|explain|compare|simulate|display an example|show me|keep|retain|preserve|unchanged|leave|stays?|remain(?:s)?|copyedit|recode)\b/i;
const directive =
  /^(?:(?:could|can|would) you |please |i (?:want|need|am asking) (?:you )?to |(?:the app|the form|this workshop|our workshop) should )?(?:set|enter|adopt|record|amend|revise|correct|apply|configure|use|update|store|save|change|make|charge|allow|cap|limit|offer|reserve|put|implement|replace)\b/i;
const decision =
  /\b(?:approved|authorized|agreed|signed|adopted|confirmed|issued|reconciled|final|revised|should be|will be|is|are|becomes?|apiece|per person)\b/i;
const pointer =
  /^(?:please )?(?:apply|set|enter|save|store|record|update|use|adopt|change|implement|replace|configure) (?:it|this|that|the|their|our|its)(?: (?:as|to|in|at|for|the|our|this|that|aspects?|specified|specific|new|approved|final|fixed|current|signed|total|figure|amount|number|value|decision|setting|workshop|form|registration|planning|projection|system|here|accordingly|now|exactly|record|maximum|capacity|headcount|limit|cost|expense|price|rate|fare|count|allocation|allowance|places))*$/i;
const limitedAudience =
  /\b(?:for|to|on|during|before|after|from|when|under) (?:my|your|his|her|their|this particular|one particular|a particular|that one|the next|the first|the last|staff|members?|employees?|volunteers?|students?|children|guests?|sponsors?|vendors?|teachers?|bookings? (?:made|placed|before|after)|those|anyone who|people who)\b|\b(?:member|employee|student|staff|volunteer)[- ](?:price|ticket|rate|fare|session)|\b(?:next|last|first|existing|previously issued|already paid) (?:booking|reservation|ticket)\b/i;
const assignment =
  /\b(?:add|revise|replace|update|set|change|edit)\b[^.;!?]{0,50}\b(?:title|dropdown|menu|waitlist|question|survey|venue|label)\b/i;
const sentence = (s: string) =>
  s
    .trim()
    .split(/(?<=[.!?])\s+|[;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
const words = (s: string) =>
  s.replace(/[–—]/g, " - ").replace(/[’]/g, "'").replace(/[.!]$/, "").trim();
const numeric = /(?<![\w.])\d+(?!\w|\.\d)/g;

function typedValue(text: string, role: Role) {
  const monetary =
    role.target === "priceCents" || role.target === "expenseCents";
  const facts = currencyFacts(text);
  if (monetary) {
    if (!facts.length || new Set(facts.map((f) => f.cents)).size !== 1) return;
    let rest = text;
    for (const f of [...facts].reverse())
      rest =
        rest.slice(0, f.offset) +
        " @ " +
        rest.slice(f.offset + f.literal.length);
    if (
      /\d|[$€£%]|\b(?:USD|cents?|dollars?|thousand|hundred|halves)\b/i.test(
        rest,
      )
    )
      return;
    return { n: facts[0].cents, marked: rest };
  }
  if (facts.length || /[$€£%]/.test(text)) return;
  const values = [...text.matchAll(numeric)].map((m) => Number(m[0]));
  if (!values.length || new Set(values).size !== 1 || /\d[.,\-–—]\d/.test(text))
    return;
  return { n: values[0], marked: text.replace(numeric, " @ ") };
}
const subordinate =
  /\b(?:per|for (?:a|each|every|one|all|the) (?:single|paid|paying)?\s*(?:person|ticket|registration|place|seat|participant|attendee|booking|visitor))\b/i;
const component =
  /\b(?:rent(?:al)?|materials?|equipment|vendor|deposit|insurance|catering|kit|invoice|refund|component|shipping|supplies|lunch|labor|itemized|item|part of|portion)\b/i;

function wrongUnit(role: Role, s: string) {
  if (assignment.test(s) || limitedAudience.test(s)) return true;
  if (role.target === "priceCents")
    return (
      expense.test(s) ||
      component.test(s) ||
      allocation.test(s) ||
      /\b(?:ticket holder|reservation for|on behalf of|for me|my admission|early bird|name on|practice|trial|when|during|without|except)\b/i.test(
        s,
      ) ||
      /\b(?:for|to) \p{Lu}[\p{Ll}-]+(?:['’]s)?\b/u.test(s) ||
      /\b[\p{Lu}][\p{L}-]+['’]s (?:own |new |paid )?(?:ticket|price|fee|registration|booking)\b/u.test(
        s,
      )
    );
  if (role.target === "expenseCents")
    return admission.test(s) || subordinate.test(s) || component.test(s);
  if (role.target === "capacity")
    return (
      allocation.test(s) ||
      expense.test(s) ||
      admission.test(s) ||
      /\b(?:stations?|tables?|maps?|zones?|arrangements?|groups?|sections?|per (?:class|room|hour))\b/i.test(
        s,
      )
    );
  return (
    capacity.test(s) ||
    expense.test(s) ||
    /\b(?:amount|dollars|budget|reimburse|percent|half|free trial|free drinks?|free supplies)\b/i.test(
      s,
    )
  );
}

// A quantifier modifies its object. "Per paying participant" can denote the
// registration unit; "per table", "for a visitor named Alex", or "for April"
// cannot. Unknown beneficiaries and periods leave the ordinary reader in charge.
function unsupportedQualifier(text: string, role: Role) {
  if (
    /\b(?:who|whose|provided|whenever|while|without|apart from|excluding|regardless of whether|aged|named|on behalf of|permitted to buy|district|resident|membership|before|after)\b/i.test(
      text,
    )
  )
    return true;
  for (const found of text.matchAll(/\b(?:for|per)\s+/gi)) {
    const phrase = text
      .slice(found.index + found[0].length)
      .split(/[,;.!?]/, 1)[0]
      .trim();
    if (
      /^(?:(?:the|our|this|that|the whole|the entire|this entire|the current|the upcoming) )?(?:workshop|session|event|registration form|workshop forecast|planning projection)\b/i.test(
        phrase,
      )
    )
      continue;
    if (
      role.target !== "priceCents" &&
      /^(?:(?:the )?(?:[\p{Lu}][\p{L}-]+ ){0,3}(?:Hall|House|Library|Studio|Schoolhouse|Campus|Center|Centre|School|Theatre|Pavilion)(?: [\p{Lu}][\p{L}-]+){0,2})(?:$| (?:(?:workshop|session|event|room)\b))/u.test(
        phrase,
      )
    )
      continue;
    if (role.target === "priceCents") {
      const unit =
        /^(?:(?:one|a|an|each|every|all|future|new|newly issued|newly booked|flat|standard|regular|ordinary|general|individual|single|paid|paying|public) )*(?:admission|persons?|people|visitors?|registrations?|attendees?|tickets?|places?|participants?|bookings?|seats?)\b/i.exec(
          phrase,
        );
      const tail = unit && phrase.slice(unit[0].length).trim();
      if (
        unit &&
        (tail === "" ||
          /^(?:for |per |as (?:the|our|a) (?:standard|public|regular|ordinary|workshop)|from now on$|going forward$|(?:at|on|in) (?:this|our|the) (?:workshop|registration form)\b|(?:is|are|will be) (?:USD |\$|\d))/i.test(
            tail!,
          ))
      )
        continue;
    }
    if (
      /^(?:(?:US ?)?\$|USD |\d)/i.test(phrase) &&
      !/\b(?:hours?|days?|weeks?|months?|years?|classes?|groups?|families|teams?|nights?|sessions?)\b/i.test(
        phrase,
      )
    )
      continue;
    return true;
  }
  return false;
}

function applies(request: string, role: Role) {
  return sentence(request).some(
    (part) =>
      (directive.test(words(part)) ||
        /^(?:i|we) (?:am |are )?(?:asking for|want|need) (?:one |a |the |our )?(?:new |flat |public |regular |revised |standard |total |final |overall )*(?:ticket price|workshop expense|expense total|headcount|capacity|free allocation)\b/i.test(
          part,
        )) &&
      (role.topic.test(part) ||
        pointer.test(words(part)) ||
        /\b(?:this|that|the approved|the final|the new|its) (?:figure|value|amount|number|decision|total|rate|capacity)\b/i.test(
          part,
        )),
  );
}
const factLink = {
  priceCents:
    /\b(?:ticket|rate|fee|quote|fare|price|admission|registration)s?\b[^@]{0,40}@|@\s*(?:[,;:]?\s*(?:as |for |on |a |the |per |to |is |each |every |our |new |future |paid |standard |individual |ordinary |regular |public |one[- ]|single[- ]|general |workshop )*(?:fare|price|ticket|admission|registration|visitor|person|participant|attendee|entry|place|seat|booking|quote|rate)\b)/i,
  expenseCents:
    /\b(?:cost|expense|budget|spend|expenditure|outlay|grand total)s?\b[^@]{0,40}@|@\s*(?:(?:as|is|for|represents|covers) )?(?:(?:the|our|its|current|total|entire|combined|complete|whole|full|final|planned|operating|workshop|session|approved) )+(?:cost|expense|budget|spend|expenditure|total|outlay)\b/i,
  capacity:
    /\b(?:capacity|headcount|maximum|limit|ceiling|occupancy|total)\b[^@]{0,40}@|@\s*(?:(?:total|workshop) )?(?:seats|people|attendees|participants|registrations|places)\b/i,
  freePlaces:
    /\b(?:allocation|allotment|quota|complimentary|free|sponsored)\b[^@]{0,45}@|@\s*(?:of (?:our|the) )?(?:(?:sponsored|free|complimentary|workshop) )+(?:places|bookings|tickets|seats|registrations|attendees)\b|@\s+as (?:our |the )?(?:overall |total |workshop )?(?:free|complimentary) (?:ticket |place )?(?:allocation|allowance|quota|allotment)\b/i,
};

// The value-bearing line must itself connect the amount to this field. A
// separately approved workshop expense cannot justify a price found on a receipt.
function prove(
  original: string,
  factText: string,
  role: Role,
  delegated: boolean,
  spec: Spec,
) {
  const all = original + " " + (delegated ? factText : "");
  if (
    !role.topic.test(original) ||
    !role.scope.test(all) ||
    wrongUnit(role, all) ||
    unsupportedQualifier(all, role) ||
    !applies(original, role)
  )
    return;
  const value = typedValue(factText, role);
  if (
    !value ||
    !Number.isSafeInteger(value.n) ||
    value.n < 0 ||
    value.n > caps[role.target] ||
    value.n === spec[role.target]
  )
    return;
  const assignedCapacity =
    role.target === "capacity" ? issuedCapacityDecision(original) : undefined;
  if (
    role.target === "capacity" &&
    (value.n < 1 ||
      (assignedCapacity !== undefined && assignedCapacity.final !== value.n))
  )
    return;
  if (/\b(?:and|but|however|whereas)\b/i.test(value.marked)) return;
  const evidence = sentence(value.marked);
  const lines = sentence(factText);
  if (evidence.length !== lines.length) return;
  let supported = false;
  for (const part of evidence) {
    const line = words(part);
    if (line.includes("@")) {
      // A scoped label in another sentence cannot turn a component price into
      // a total. A direct anaphoric assignment must explicitly bind that value.
      const linkedScope =
        role.scope.test(line) ||
        evidence.some(
          (other) =>
            other !== part &&
            role.scope.test(other) &&
            role.topic.test(other) &&
            /\b(?:that|this|the same|matching|it as|it to|to match|to that)\b/i.test(
              other,
            ) &&
            directive.test(words(other)),
        );
      if (!linkedScope) return;
      if (
        role.target === "expenseCents" &&
        /\b(?:cost|expense|budget|outlay) of (?!@|(?:this|our|the entire|the whole|the current|the) (?:workshop|event|session)\b)[a-z]/i.test(
          line,
        )
      )
        return;
      if (
        !factLink[role.target].test(line) ||
        !(role.topic.test(line) || role.scope.test(line)) ||
        (!directive.test(line) &&
          !decision.test(line) &&
          !role.scope.test(line))
      )
        return;
      supported = true;
    } else if (
      !(
        role.topic.test(line) ||
        role.scope.test(line) ||
        pointer.test(line) ||
        /^(?:(?:the )?(?:board|organizer|committee|treasurer|host|room|venue) )?(?:approved|confirmed|signed|ratified|issued|settled|authorized) (?:it|this|the decision|the amount|the rate|the total)(?: today)?$/i.test(
          line,
        )
      )
    )
      return;
  }
  if (
    !supported ||
    (!role.scope.test(factText) &&
      !sentence(original).some((l) => role.topic.test(l) && role.scope.test(l)))
  )
    return;
  return value.n;
}

export function reviewedSetting(
  request: string,
  sources: readonly Source[],
  spec: Spec,
  titles?: ReadonlyMap<string, string>,
): Proposal | undefined {
  const source = sources.at(-1);
  if (
    !source?.id.startsWith("request-") ||
    source.text !== request ||
    source.truncated ||
    request.length > 320
  )
    return;
  const docs = sources.slice(0, -1).filter((s) => s.id !== "brief");
  if (docs.length > 1 || docs.some((s) => s.truncated)) return;
  const doc = docs[0],
    title = doc && titles?.get(doc.id);
  if (
    doc &&
    (!title ||
      !request.toLowerCase().includes(title.toLowerCase()) ||
      !/\b(?:from|in|on|using|use|follow|adopt|according to|based on|under|implement)\b/i.test(
        request,
      ))
  )
    return;
  if (doc && /\d|\$/.test(request)) return;
  let factText = doc?.text ?? request;
  if (doc && title && factText.startsWith(title + "."))
    factText = factText.slice(title.length + 1).trim();
  if (
    !factText ||
    factText.length > 320 ||
    /\b(?:guest|attendee|member|child|student|staff|colleague|friend|registrant|visitor|customer)['’]s\b|\b(?:booked|made|purchased|issued|living|registered|bought|arriving) (?:in|at|under|before|after|during|on behalf of)\b/i.test(
      request + " " + factText,
    ) ||
    qualifiedSetting.test(request + " " + factText) ||
    fractionalWritten.test(factText) ||
    rejected.test(request + " " + factText) ||
    secondaryAction.test(request + " " + factText)
  )
    return;
  // A document can describe a fact. It cannot supply the contributor's decision.
  if (doc && sentence(factText).some((s) => directive.test(words(s)))) return;
  const assertions = targets.flatMap((role) => {
    const n = prove(request, factText, role, Boolean(doc), spec);
    return n === undefined ? [] : [{ role, n }];
  });
  if (assertions.length !== 1) return;
  const { role, n } = assertions[0];
  return {
    kind: "proposal",
    interpretation: "Use the cited " + role.name + ".",
    ops: [{ op: "set", target: role.target, value: n }],
    refs: [
      { sourceId: doc?.id ?? source.id, quote: factText },
      ...(doc ? [{ sourceId: source.id, quote: request }] : []),
    ],
  };
}

// A discarded scalar may be kept in the request as context. Only remove a
// complete, explicitly historical sentence with one value in the same field.
// The active instruction must still pass the independent field/scope proof.
export function corroboratedReplacement(
  raw: unknown,
  request: string,
  sources: readonly Source[],
  spec: Spec,
) {
  if (
    !raw ||
    typeof raw !== "object" ||
    !("edits" in raw) ||
    Object.keys(raw).length !== 1 ||
    !Array.isArray(raw.edits) ||
    raw.edits.length !== 1
  )
    return;
  const pair = raw.edits[0];
  if (
    !Array.isArray(pair) ||
    pair.length !== 2 ||
    !["expenseCents", "priceCents"].includes(pair[0]) ||
    !Number.isSafeInteger(pair[1])
  )
    return;
  const original = sources.at(-1);
  if (
    !original?.id.startsWith("request-") ||
    original.text !== request ||
    original.truncated ||
    request.length > 320 ||
    sources.slice(0, -1).some((s) => s.id !== "brief")
  )
    return;
  const [historical, ...rest] = sentence(request);
  if (!historical || !rest.length) return;
  const [old, ...others] = currencyFacts(historical);
  if (!old || others.length || old.cents === pair[1]) return;
  const clause = words(historical.replace(old.literal, "@"));
  const subject =
    pair[0] === "priceCents"
      ? "(?:ticket (?:price|rate)|admission (?:price|rate|amount)|standard (?:fare|price)|workshop fare)"
      : "(?:workshop (?:cost|expense)|total (?:cost|expense|budget)|planned expense)";
  const qualifier =
    "(?:old|previous|former|abandoned|withdrawn|obsolete|superseded)";
  const past = new RegExp(
    "^(?:(?:the|our) " +
      qualifier +
      " " +
      subject +
      " (?:was|had been) @|(?:we|i|the organizer) (?:struck (?:out|through)|discarded|withdrew|retired) (?:the|our) " +
      qualifier +
      " " +
      subject +
      " of @)$",
    "i",
  );
  if (!past.test(clause)) return;
  const start = request.indexOf(rest[0], historical.length);
  if (start < 0) return;
  const operative = request.slice(start);
  const proof = reviewedSetting(
    operative,
    [...sources.slice(0, -1), { ...original, text: operative }],
    spec,
  );
  const change = proof?.ops[0];
  if (
    !proof ||
    change?.op !== "set" ||
    change.target !== pair[0] ||
    change.value !== pair[1]
  )
    return;
  const fact = currencyFacts(operative).find((f) => f.cents === pair[1]);
  if (!fact) return;
  return {
    proposal: {
      ...proof,
      refs: [
        { sourceId: original.id, quote: operative },
        { sourceId: original.id, quote: historical },
      ],
    },
    evidence: {
      sourceId: original.id,
      quote: operative,
      cents: fact.cents,
      literal: fact.literal,
    },
  };
}
