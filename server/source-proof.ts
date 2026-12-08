// The contributor owns the change. An explicitly delegated source may supply its value.
// A clause must bind a complete typed value to a standing workshop field. Words
// outside the supported subject, relation and unit leave the existing reader in charge.
import type {
  NumericTarget,
  Op,
  Spec,
} from "../packages/semantic-engine/types.ts";
import { caps } from "../packages/semantic-engine/validation.ts";
import { humanPriceChoices } from "../packages/semantic-engine/human-price.ts";
import type { Output } from "./ai.ts";
import { countValue } from "./passage-interpretation.ts";
import type { proofSource } from "./proof-source.ts";

type Proposal = Extract<Output, { kind: "proposal" }>;
type Slot = { literal: string; value: number; kind: "money" | "count" };

const words = (text: string) =>
  text
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/[-‐‑]/g, " ")
    .replace(/[.,;!]$/, "")
    .replace(/\s+/g, " ")
    .trim();
const fieldNames: Record<NumericTarget, string> = {
  expenseCents: "total planned expense",
  capacity: "workshop capacity",
  freePlaces: "free-place allocation",
  priceCents: "standing ticket price",
};
const roles: Record<NumericTarget, RegExp> = {
  expenseCents: /\b(?:budget|costs?|expenses?|expenditure|outlay)\b/i,
  capacity:
    /\b(?:capacity|attendance|headcount|occupancy|maximum|cap|limit|ceiling|registrations? in total)\b/i,
  freePlaces: /\b(?:free|complimentary|no[- ]charge|fee waivers?)\b/i,
  priceCents:
    /\b(?:admission|price|ticket|fare|rate|charged?|fee|paid (?:seat|place|booking|registration))s?\b/i,
};
// Neighboring source text may explain a decision. It cannot qualify it, request
// another edit, attribute the following text to a draft, or contain a competing value.
function background(line: string) {
  if (
    !/^(?:the|this|that|a|an|we|our|my|i|some|several|one|two|three|both|after|since|when|people|visitors|organizers|volunteers|participants|sponsors|staff)\b/i.test(
      line,
    )
  )
    return false;
  if (
    /[?$€£¥%\d:“”"]|\b(?:if|only|except|unless|whether|pending|conditional|hypothetical|fictional|example|sample|scenario|translat\w*|quotation|quote|draft|propos\w*|suggest\w*|retract\w*|withdraw\w*|denied|tentative|preliminary|unsure|discussing|said|says|claimed|before deciding|for discussion|for review|do not|did not|not yet|never|might|could|would|may|should|must|question|pretend|imagine|test case|rehears\w*|possibly|permission|illustration|template|counterexample|experiment|exercise|practice|role[- ]?play|imaginary|game|simulat\w*|print(?:ed|ing)?|label for|verbatim|following (?:words|sentence|phrase|instruction)|joke|not to be|on behalf of|under consideration|for (?:staff|students|members|volunteers)|(?:for|on) (?:the )?(?:next|first|last|only|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|please|set|change|update|apply|charge|approve|require|add|remove|delete|write|enter|increase|reduce|record|reserve|allocate|pay|send|remember)\b/i.test(
      line,
    )
  )
    return false;
  return /\b(?:[a-z]+ed|moved|went|ran|met|built|brought|saw|made|grew|found|became|took|had|was|were|has|have|keeps|hosts|maintains|manages|tracks|uses|shares)\b/i.test(
    line,
  );
}
const command =
  /^(?:please )?(set|enter|record|adopt|make|revise|update|change|put aside|put|reserve|allocate|hold|offer|cap|limit|fix|charge|use|budget)\s+(.+)$/;
const ratifier =
  /^(?:(?:the|our) (?:room |workshop |finance |registration )?(?:organizer|coordinator|committee|board|chair|treasurer|team|supervisor|lead|host|owner)|we) (?:formally |explicitly |now )?(?:approved|authorized|confirmed|adopted|fixed|signed|agreed on)\s+(.+)$/;
const standingUnit =
  /\b(?:(?:each|every|per) (?:new |future |regular |ordinary |paid |paying |single |individual |separately booked )*(?:person|participant|attendee|registration|booking|ticket|visitor|guest|seat|place)|(?:standard|standing|regular|ordinary|public|new|future|going forward|from now on))\b/;
const broadCost =
  /\b(?:total|entire|full|overall|complete|combined|all in|whole|planned|operating)\b/;
const broadCount =
  /\b(?:capacity|headcount|occupancy|overall|total|entire|whole|maximum|registration (?:limit|cap|ceiling)|attendance (?:cap|limit))\b/;
const freeUnit =
  /\b(?:free|complimentary|no charge)\s+(?:workshop )?(?:admissions?|registrations?|tickets?|places?|seats?)\b|\b(?:places?|seats?|tickets?|registrations?)\s+(?:as )?(?:free|complimentary)\b/;
const freeAllocation =
  /\b(?:reserve|allocate|put aside|allocation|quota|allotment|pool|allowance|workshop)\b/;
const workshop = /\b(?:workshop|event|class|registration form|workshop plan)\b/;
const people =
  /\b(?:people|participants?|attendees?|bookings?|registrations?|capacity|headcount|occupancy|attendance)\b/;
const subjectWords = new Set(
  [
    "a an the this our its of on at in across to as for from is are should be now new",
    "future current going forward per each every all one paid paying separately booked",
    "individual single standard standing regular ordinary public workshop workshop's",
    "class event entire full overall total complete combined whole planned expected",
    "estimated estimate running operating revised final approved agreed confirmed",
    "authorized signed booking bookings seat seats place places admission admissions",
    "ticket tickets registration registrations fee fees price rate fare cost costs budget",
    "expense expenses forecast expenditure outlay cap capacity attendance maximum limit",
    "ceiling occupancy headcount free complimentary allocation allotment quota allowance",
    "pool number people list general that settled application charge both including and",
    "enrollment formal participants participant attendees attendee guest guests visitor",
    "person altogether exactly form plan projection",
  ]
    .join(" ")
    .split(" "),
);
const normalizedSubject = (phrase: string) =>
  phrase.split(/\s+/).every((word) => subjectWords.has(word));
// The portable passage reader already understands 0–99 in words. Compose one
// hundreds group without accepting a truncated suffix of a larger amount.
const hundreds =
  /\b([a-z]+) hundred(?: (?:and )?([a-z]+(?:[- ][a-z]+)?))? (?:us )?dollars?(?: and ([a-z]+(?:[- ][a-z]+)?) (?:us )?cents?)?\b/gi;
function wholeHundreds(text: string): Slot | undefined {
  const matches = [...text.matchAll(hundreds)];
  if (matches.length !== 1) return;
  const [m] = matches;
  const h = countValue(m[1]),
    d = m[2] ? countValue(m[2]) : 0,
    c = m[3] ? countValue(m[3]) : 0;
  if (
    h === undefined ||
    h < 1 ||
    h > 9 ||
    d === undefined ||
    c === undefined ||
    /(?:thousand|million|point|minus|plus|negative|half of|quarter of)\s+$/i.test(
      text.slice(0, m.index),
    ) ||
    /^\s*(?:[+−/-]|(?:and|plus|minus|point)\b)/i.test(
      text.slice(m.index + m[0].length),
    )
  )
    return;
  return { kind: "money", value: (100 * h + d) * 100 + c, literal: m[0] };
}
const number = /(?<![\w.,€$£¥+-])\d{1,5}(?![\w.]|,\d)/g;
function slot(text: string): Slot | undefined {
  if (/\bhundred\b/i.test(text)) return wholeHundreds(text);
  const amounts = humanPriceChoices(text);
  if (amounts.length === 1) {
    const { literal, cents } = amounts[0];
    if (text.indexOf(literal) !== text.lastIndexOf(literal)) return;
    return { literal, value: cents, kind: "money" };
  }
  if (amounts.length || /[$€£¥%]|\b(?:dollars?|cents?|USD)\b/i.test(text))
    return;
  const matches = [...text.replace(/[.!?]$/, "").matchAll(number)];
  if (matches.length === 1)
    return {
      literal: matches[0][0],
      value: Number(matches[0][0]),
      kind: "count",
    };
}

// A relation anchors the value. The field phrase must be fully understood on
// both sides of the number; a beneficiary, another entity or a second field
// cannot disappear during extraction.
function assignment(sourceLine: string, fact: Slot): NumericTarget | undefined {
  let line = words(sourceLine.replace(fact.literal, " @ ")).replace(
    /^(?:for|in) (?:this|our|the) (?:workshop|workshop plan|registration form), /,
    "",
  );
  // Quantities and scope are proved by the main clause. These trailing phrases
  // may reaffirm a whole-event total or name an explicitly included cost item.
  line = line.replace(
    /, (?:the (?:total|amount) for (?:this|the) (?:event|workshop)(?: alone)?|with (?:the )?(?:venue|materials|staffing|supplies|setup|transport) included)$/,
    "",
  );
  line = line.replace(/, including (?:both|all expenses), /, " ");
  line = line.replace(
    /^((?:please )?)update (?:this|our|the) workshop to (offer|reserve|allocate) /,
    "$1$2 ",
  );
  const imperative = command.exec(line);
  const awarded = ratifier.exec(line);
  const body = imperative?.[2] ?? awarded?.[1] ?? line;
  let phrase: string;
  const forward =
    /^(.+?) (?:to|at|of|is|are|is now|are now|now stands at|stands at|should be|will be|now costs|costs) @(?: (.+))?$/.exec(
      body,
    );
  const reversed = /^(?:exactly )?@ (.+)$/.exec(body);
  if (forward) {
    if (
      !imperative &&
      !awarded &&
      !/\b(?:approved|agreed|confirmed|authorized|signed|final|revised|now)\b/.test(
        line,
      )
    )
      return;
    phrase = [forward[1], forward[2]].filter(Boolean).join(" ");
  } else if (reversed && (imperative || awarded)) phrase = reversed[1];
  else return;
  phrase = phrase.replace(
    /^(?:the|our) (?:room |workshop |finance |registration )?(?:organizer|coordinator|committee|board|chair|treasurer|team|supervisor|lead|host|owner)'s /,
    "",
  );
  if (!normalizedSubject(phrase)) return;
  // Aggregate settings cannot carry a per-person beneficiary, even when every word is a domain word.
  const beneficiary =
    /\b(?:for|of|on) (?:one|a|an|the|our) (?:new |future |paid |single )*(?:attendee|person|participant|guest|visitor|ticket|registration|booking|seat)\b/.test(
      phrase,
    );
  if (
    beneficiary &&
    !/^(?:for )?a paid seat on (?:all )?(?:new|future) (?:workshop )?(?:bookings|registrations)$/.test(
      phrase,
    )
  )
    return;
  const verb = imperative?.[1];
  const restrictTarget =
    verb === "cap" || verb === "limit"
      ? "capacity"
      : ["reserve", "hold", "allocate", "put aside"].includes(verb ?? "")
        ? "freePlaces"
        : undefined;
  const matched = (Object.keys(roles) as NumericTarget[]).filter((target) => {
    if (restrictTarget && target !== restrictTarget) return false;
    const perTicket =
      target === "priceCents" &&
      /\bpaid\b/.test(phrase) &&
      /\b(?:seat|registration|booking|attendee)\b/.test(phrase);
    if (
      !roles[target].test(phrase) &&
      !perTicket &&
      !(restrictTarget === "capacity" && people.test(phrase))
    )
      return false;
    if (target === "expenseCents")
      return (
        fact.kind === "money" && broadCost.test(phrase) && workshop.test(phrase)
      );
    if (target === "priceCents")
      return (
        fact.kind === "money" &&
        standingUnit.test(phrase) &&
        !roles.expenseCents.test(phrase)
      );
    if (target === "freePlaces")
      return (
        fact.kind === "count" &&
        freeUnit.test(phrase) &&
        (freeAllocation.test(line) || restrictTarget === "freePlaces")
      );
    return (
      fact.kind === "count" &&
      broadCount.test(phrase) &&
      people.test(phrase) &&
      (!roles.freePlaces.test(phrase) ||
        /including (?:both )?(?:free and paid|paid and free) (?:places|participants|attendees|people)$/.test(
          phrase,
        ))
    );
  });
  if (matched.length !== 1) return;
  const target = matched[0];
  if (
    target === "priceCents" &&
    !/\b(?:admission|ticket|paid (?:seat|place|registration|booking|attendee)|fee per attendee|ordinary paid list)\b/.test(
      phrase,
    )
  )
    return;
  if (
    target === "freePlaces" &&
    /\b(?:capacity|limit|expense|price|budget|cost)\b/.test(phrase)
  )
    return;
  if (
    target === "capacity" &&
    /\b(?:budget|cost|expense|fare|price|per (?:ticket|person|seat|participant))\b/.test(
      phrase,
    )
  )
    return;
  if (
    target === "expenseCents" &&
    /\b(?:per|each|ticket|seat|attendee|registration fee)\b/.test(phrase)
  )
    return;
  return target;
}
const quotedTitle = /“([^”\r\n]{1,90})”|"([^"\r\n]{1,90})"/g;
const titleGrammar = new Set(
  "a an the this our open upcoming workshop workshop's registration booking class event public name title titled called heading formal display displayed form full approved exact as for on in to under should be listed is now give new that heads its here".split(
    " ",
  ),
);
function namedTitle(line: string) {
  const mentioned = [...line.matchAll(quotedTitle)];
  if (mentioned.length !== 1) return;
  const term = mentioned[0][1] ?? mentioned[0][2];
  if (!term.trim() || term !== term.trim() || !/\p{L}/u.test(term)) return;
  const shape = words(line.replace(mentioned[0][0], " @ "));
  const active =
    /^(?:please )?(?:rename|retitle|change|set|give|record|call|name|use|adopt|list) (.+)$/.exec(
      shape,
    );
  const body = active?.[1] ?? shape;
  if (
    !/\b(?:workshop|class|registration form|booking form)\b/.test(body) ||
    (!/^(?:rename|retitle|name|call)\b/.test(shape) &&
      !/\b(?:name|title|heading|called|titled)\b/.test(body))
  )
    return;
  if (!active && !/\b(?:is now|approved|should be|is to be)\b/.test(body))
    return;
  if (!body.split(" ").every((word) => word === "@" || titleGrammar.has(word)))
    return;
  // Only a direct assignment or an unambiguous name/target pair. Two separately
  // described entities, e.g. a venue name and an application title, do not qualify.
  if (/^@/.test(body) && !/^@ (?:as|for|is now) /.test(body)) return;
  if (
    !/(?: @|^@ )(?:$| (?:in|on|as|for) )/.test(body + " ") &&
    !body.endsWith("@") &&
    !/^@ (?:as|for|is now) /.test(body)
  )
    return;
  return term;
}

const delegatedAction =
  /^(?:please )?(?:apply|use|adopt|implement|update|set|enter|carry|follow|take|reflect|match)\b/i;
const delegationTerms = new Set(
  [
    "according recorded stated specified signed authorized current decision value figure",
    "from under with using source document note record memo report here shown use apply",
    "for the revise as basis update change reflect implement carry across adopt this",
    "setting on approved in instruction amount our copy take follow match entry listed",
    "public heading name rate cost attendance total limit maximum seated original into",
    "workshop class room and form register should now",
  ]
    .join(" ")
    .split(" "),
);
function delegates(
  request: string,
  title: string,
  target: NumericTarget | "title",
) {
  const question = request.replace(/^(?:could|would|can) you (.+)\?$/i, "$1");
  const first = question.toLowerCase().indexOf(title.toLowerCase());
  if (
    first < 0 ||
    question.toLowerCase().indexOf(title.toLowerCase(), first + title.length) >=
      0
  )
    return false;
  // A name and an amount may appear in requests for third-party work. Require
  // the *complete* request to delegate one supported setting, so a new unknown
  // destination or condition fails closed without a list of every outside task.
  const clean = words(
    question.slice(0, first) +
      " document " +
      question.slice(first + title.length),
  );
  if (
    !delegatedAction.test(clean) ||
    !clean
      .split(" ")
      .every((w) => subjectWords.has(w) || delegationTerms.has(w))
  )
    return false;
  const topic =
    target === "title" ? /\b(?:name|title|heading)\b/i : roles[target];
  if (!topic.test(clean)) return false;
  // “Use the ticket price as the budget” selects another field as destination.
  if (
    Object.entries(roles).some(
      ([other, pattern]) => other !== target && pattern.test(clean),
    )
  )
    return false;
  return !/\b(?:and|for (?:one|a|the|our) (?:person|visitor|guest|booking|attendee))\b/.test(
    clean,
  );
}
export function sourceBoundScalar(
  scope: NonNullable<ReturnType<typeof proofSource>>,
  spec: Spec,
): Proposal | undefined {
  const { source, title, instructions } = scope;
  const direct = source.id.startsWith("request-");
  let parts = scope.parts;
  if (!direct && title && words(parts[0]) === words(title))
    parts = parts.slice(1);
  if (
    !parts.length ||
    parts.length > 3 ||
    !parts.slice(0, -1).every(background)
  )
    return;
  const quote = parts.at(-1)!.trim();
  if (quote.includes("?") || quote.length > 240) return;
  const name = namedTitle(quote);
  if (
    name &&
    name !== spec.title &&
    (direct || (title && delegates(instructions, title, "title")))
  )
    return {
      kind: "proposal",
      interpretation: "Use the workshop name from the cited decision.",
      ops: [{ op: "set", target: "title", value: name }],
      refs: [{ sourceId: source.id, quote }],
    };
  const fact = slot(quote);
  if (!fact) return;
  const target = assignment(quote, fact);
  if (
    !target ||
    (!direct && (!title || !delegates(instructions, title, target)))
  )
    return;
  if (
    fact.value === spec[target] ||
    fact.value > caps[target] ||
    (target === "capacity" &&
      (fact.value < 1 || fact.value < spec.freePlaces)) ||
    (target === "freePlaces" && fact.value > spec.capacity)
  )
    return;
  const op: Op = { op: "set", target, value: fact.value };
  return {
    kind: "proposal",
    interpretation:
      "Update the " + fieldNames[target] + " using the quoted decision.",
    ops: [op],
    refs: [{ sourceId: source.id, quote }],
  };
}
