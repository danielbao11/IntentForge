import type { Op } from "../packages/semantic-engine/types.ts";
import { citedMoney } from "../packages/semantic-engine/quoted-usd.ts";
import { countValue } from "./passage-interpretation.ts";

type Source = { id: string; text: string };
type Reference = { sourceId: string; quote: string };
type Field = "priceCents" | "capacity";
const priceQuestion =
  "What approved price should apply to all future individual paid tickets, including people outside this request?";
const capacityQuestion =
  "What overall capacity has been approved for this workshop now?";
const split = (text: string) =>
  text
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
const normalize = (line: string) => line.toLowerCase().replaceAll("’", "'");
const capacityWords =
  /\b(?:capacity|headcount|seat(?:ing)? limit|attendance (?:limit|cap)|total (?:places|seats)|overall (?:limit|maximum))\b/i;
const old =
  /\b(?:previous(?:ly)?|former(?:ly)?|historical|once|obsolete|withdrawn|past|old|last (?:year|term|season))\b/i;
const counted = String.raw`(?:[0-9]{1,5}|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)`;
const token = new RegExp(
  String.raw`(?<![\w$.,])\b${counted}\b(?![.,]\d)`,
  "gi",
);
const assignment = new RegExp(
  String.raw`\b(?:set|change|increase|reduce|raise|lower|fix|cap|update|move|limit|enter)\b[^.!?;:]{0,58}\b(?:capacity|headcount|seat limit|attendance(?: limit| cap)?|total (?:seats|places))\b[^.!?;:]{0,28}?\b(?:to|at) (${counted})\b|\b(?:approved|final|confirmed|adopted) (?:total |workshop )*(?:capacity|headcount|seat limit)\s*(?:is |of |at |: ?|= ?)(${counted})\b`,
  "i",
);
function finalCapacity(text: string) {
  const m = assignment.exec(text);
  return m && countValue(m[1] ?? m[2]);
}
function contains(
  source: string,
  clause: string,
  target: Field,
  value: number,
) {
  if (target === "priceCents")
    return citedMoney(source, clause).some((m) => m.cents === value);
  return [...clause.matchAll(token)].some((m) => countValue(m[0]) === value);
}

// These constructions attach the amount to an identifiable booking or to a
// limited audience. Being the owner of a price decision ("the organizer's
// price") does not make the organizer the beneficiary.
const booking =
  "(?:booking|registration|ticket|reservation|place|seat|admission|fare|quote)";
const personalBooking = new RegExp(
  String.raw`\b(?:for|on|of|to) (?:(?:my|your|her|his|their|this person's|one person's|[\p{L}][\p{L}'-]*'s) (?:(?:new|paid|individual|single|personal|private) )*${booking}|(?:the |our )?(?:next|first|last|sole|particular|specific) (?:(?:paid|individual|single|available) )*${booking})\b|\b${booking} (?:number|no\.?|#)\s*\d+\b`,
  "iu",
);
const preservesPublic =
  /\b(?:(?:keep|keeping|leave|leaving|retain|retaining|preserve|preserving) (?:the |our )?(?:normal|standard|public|standing|general|usual|current|accepted) (?:public |workshop |ticket |admission )?(?:price|rate|fare)|(?:the |our )?(?:normal|standard|public|standing|general|usual) (?:public |ticket |admission )?(?:price|rate|fare) (?:stays? (?:the same|as (?:it|they) (?:is|are))|unchanged|remains? (?:unchanged|the same))|(?:all |everyone |everybody )?else (?:pays?|will pay) (?:the )?(?:normal|regular|usual|standard) (?:price|rate|fare))\b/i;
const audienceRestriction =
  /\b(?:only for|just for|exclusive(?:ly)? (?:to|for)|only applies? to|for the sole benefit of)\b|\b(?:staff|volunteer|member|employee|tutor|sponsor|family|companion|student|guest)[- ]only\b/i;

// A named person's quote and a standing price are different operations, even
// when both use the ordinary admission unit and quote the exact USD amount.
const privateDeal =
  /\b(?:one[- ]off|one[- ]time|personal|individual|private|special|single[- ]booking) (?:exception|concession|deal|discount|quotation|quote|offer)\b|\b(?:one[- ]off|private|personal|special) [^.!?;]{0,46}?\b(?:booking|quote|admission|ticket) (?:to|for) [\p{L}][\p{L}'’-]*\b/iu;
const boundedRecipient =
  /\b(?:for|to) (?:this|that|a particular|a specific) (?:attendee|visitor|registrant|person|booking|guest|reservation|ticket[- ]holder)\b|\b[\p{L}][\p{L}'’-]*['’]s (?:individual|personal|private) [\p{L} '-]{0,62}?(?:booking|ticket|reservation|registration)\b/iu;
const othersUnchanged =
  /\b(?:every other (?:new )?(?:person|registration|registrant|visitor|attendee|booking)|all other (?:new )?(?:people|registrants|visitors|attendees|bookings)|(?:everyone|anyone|everybody) else) (?:still |continues? to )?(?:pays?|gets?|keeps?|sees?) (?:the |their )?(?:old |existing |current |standard |regular |unchanged |usual )+(?:amount|rate|price|quote|fare)\b|\bwithout (?:changing|affecting) (?:what|how much) (?:anyone|everyone|everybody) else (?:pays|sees|is charged)\b/i;
const publicAssignment =
  /\b(?:set|charge|update|adopt|apply|enter|use|change|make|replace|raise|lower|increase|reduce)\b[^.!?;]{0,120}\b(?:every|each|all|standard|public|standing|regular)\b/i;
function individualTerms(line: string, rest: readonly string[]) {
  const exceptional = privateDeal.test(line.replace(/(\d)\.(?=\d)/g, "$1"));
  if (
    !exceptional &&
    /\b(?:this|that) (?:visitor|person|attendee|registrant|booking) (?:and|as well as) (?:everyone else|every(?: other)? (?:future|new) (?:visitor|booking|registrant|attendee)|all(?: other)? (?:future|new) (?:bookings|registrations))\b/i.test(
      line,
    )
  )
    return false;
  const specific = exceptional || boundedRecipient.test(line);
  const qualifiers = rest.join(" ");
  return (
    specific &&
    (boundedRecipient.test(line) ||
      boundedRecipient.test(qualifiers) ||
      othersUnchanged.test(qualifiers) ||
      othersUnchanged.test(line))
  );
}
export function individualRateRequest(request: string) {
  const parts = split(request);
  // A report about a single receipt is evidence, not necessarily a request
  // to edit that person's quote. Retain the native clarification when the
  // contributor asks whether it was an example of the public rate.
  if (
    !parts.some((p) =>
      /^(?:please )?(?:quote|charge|enter|implement|honou?r|give|apply|set|offer|use|adjust|make|create)\b/i.test(
        p,
      ),
    ) ||
    /\b(?:whether|unclear|if|unless|ask before|not sure|might|may|investigate|verify whether)\b|\?/i.test(
      request,
    )
  )
    return false;
  const prices = parts.filter((p) => citedMoney(request, p).length > 0);
  if (
    prices.length !== 1 ||
    parts.some((p) => publicAssignment.test(p) && !othersUnchanged.test(p))
  )
    return false;
  const line = prices[0],
    following = parts.slice(parts.indexOf(line) + 1);
  return (
    individualTerms(line, following) &&
    !/\b(?:earlier|example|previous(?:ly)?|last year|hypothetical|for reference|used to)\b/i.test(
      line,
    )
  );
}
const withdraw =
  /\b(?:voted|decided|agreed|resolved|chose) to (?:keep|retain|leave|stick with) (?:the |our )?(?:current|existing|usual|standing|old|accepted) (?:public |ticket |admission )?(?:rate|price|fare)\b|\b(?:was|is|has been) (?:explicitly )?(?:withdrawn|rescinded|rejected|cancelled)\b|\b(?:we|the organizer|the committee|the board) (?:have |has )?(?:now |since |then )?(?:withdrawn|revoked|rescinded|rejected|cancelled) (?:that|the|our|this|its) (?:plan|approval|rate|price|change|decision|proposal)\b/i;
const contingency =
  /\b(?:if|unless|provided (?:that|we)|contingent (?:on|upon)|conditional on|subject to|in the event that|assuming|awaiting|pending)\b|\b(?:only )?(?:after|once|when|until) (?:the |our |we |they |it )?(?:[\w'-]+ ){0,7}(?:votes?|grants?|signs? (?:off|the (?:consent|agreement|permit|letter))|clears?|approves?|arrives?|comes through|is approved|is (?:signed|granted|cleared|issued|confirmed))\b/i;

const requirement =
  "(?:permit|exemption|waiver|licen[cs]e|grant|funding|inspection|consent|vote|approval|clearance|agreement)";
const requirementHead = new RegExp("\\b" + requirement + "\\b", "gi");
const unsettled =
  /\b(?:not|no|never|still|may|might|pending|if|unless|once|should|waiting|awaiting|before|deferred|rescinded|revoked)\b/i;

// Keep the named object of the contingency: a grant for equipment and a
// noise exemption are separate decisions. A coordinating conjunction starts
// a new assertion; approval elsewhere in the same sentence is insufficient.
function requiredObjects(clause: string) {
  const conditional = clause.slice(clause.search(contingency));
  const heads = [...conditional.matchAll(requirementHead)];
  return heads.map((match) => {
    const prefix = conditional.slice(0, match.index);
    const modifiers =
      /\b(?:the|our|a|an|that|this) ((?:[a-z-]+ ){0,3})$/i
        .exec(prefix)?.[1]
        .trim()
        .toLowerCase() ?? "";
    return { head: match[0].toLowerCase(), modifiers };
  });
}
function conditionResolved(clause: string, remaining: string[]) {
  const named = requiredObjects(clause);
  if (!named.length) return false;
  return named.every(({ head, modifiers }) =>
    remaining.some((original) => {
      const line = normalize(original).replace(/[.!]$/, "");
      if (unsettled.test(line) || /\b(?:but|however|whereas|or)\b/.test(line))
        return false;
      // If the issuer repeats an adjective it has to identify the same object.
      // A bare definite "the permit" can refer back to a single named permit.
      const name =
        "(?:(?:the|our|that|this|its) )?" +
        (modifiers ? "(?:" + modifiers + " )?" : "") +
        head;
      const completed =
        "(?:approved|granted|issued|cleared|signed(?: off)?|confirmed|awarded|obtained|received|passed|completed|secured)";
      const subject = new RegExp(
        "^(?:" +
          name +
          ") (?:has|was|is) (?:now |already |formally |finally )*(?:been )?" +
          completed +
          "(?: (?:today|yesterday|this morning))?$",
        "i",
      );
      const object = new RegExp(
        "^(?:we|they|the [a-z -]{2,40}) (?:have |has )?(?:now |already |formally |finally )*" +
          completed +
          " " +
          name +
          "(?: (?:today|yesterday|this morning))?$",
        "i",
      );
      return subject.test(line) || object.test(line);
    }),
  );
}
function relevantSemantics(
  text: string,
  citations: readonly string[],
  field: Field,
  value: number,
  isRequest: boolean,
  checkIndividualTerms: boolean,
) {
  const parts = split(text);
  const anchored = (clause: string) =>
    !citations.length ||
    citations.some((ref) => clause.includes(ref) || ref.includes(clause));
  const hasAmount = parts.some((s) => contains(text, s, field, value));
  for (const [index, line] of parts.entries()) {
    const citedValue = contains(text, line, field, value);
    const referenceOnly =
      isRequest &&
      !hasAmount &&
      /\b(?:set|use|take|apply|put|enter|adopt|update|choose|change)\b/i.test(
        line,
      );
    if (!((citedValue && anchored(line)) || referenceOnly)) continue;
    const clause = normalize(line);
    if (checkIndividualTerms && field === "priceCents" && citedValue) {
      const following = parts.slice(index + 1);
      // A later independent monetary assertion can concern a different rate.
      const nextValue = following.findIndex(
        (p) => citedMoney(text, p).length > 0,
      );
      if (
        individualTerms(
          line,
          nextValue < 0 ? following : following.slice(0, nextValue),
        )
      )
        return true;
    }
    // "The next booking" can name one record or the first member of an
    // explicitly universal series. Keep any other restrictions in the clause.
    const audience = clause.replace(
      /\b(?:the|our) next (?:paid |individual |new )*(?:ticket|registration|booking|reservation|place|seat) and (?:(?:all|every) (?:later|future|subsequent|following) (?:ones|tickets?|registrations?|bookings?)|every one after (?:that|it))\b/g,
      "all future registrations",
    );
    if (
      field === "priceCents" &&
      (personalBooking.test(audience) ||
        audienceRestriction.test(clause) ||
        preservesPublic.test(clause) ||
        (withdraw.test(clause) && !old.test(clause)))
    )
      return true;
    // A historical figure can be followed by an explicit instruction. Check
    // the new role before letting a perfectly literal old quotation survive.
    if (
      field === "capacity" &&
      old.test(clause) &&
      parts.some((p) => {
        if (unsettled.test(p)) return false;
        const next = finalCapacity(p);
        return next != null && next !== value;
      })
    )
      return true;
    const future = parts.slice(index + 1);
    if (contingency.test(clause) && !conditionResolved(clause, future))
      return true;
    // The next sentence can qualify a numbered line without repeating its value.
    // A new absolute amount begins its own decision and is handled independently.
    for (const next of future) {
      if (
        field === "priceCents"
          ? citedMoney(text, next).length
          : capacityWords.test(next) && [...next.matchAll(token)].length
      )
        break;
      if (
        withdraw.test(next) ||
        (field === "priceCents" &&
          (preservesPublic.test(next) || personalBooking.test(normalize(next))))
      )
        return true;
    }
  }
  return false;
}

// This layer can request clarification only. It never selects a price, changes
// a count, reads unrelated room documents, or supplies authority to apply an edit.
export function decisionApplicability(
  request: string,
  ops: readonly Op[],
  refs: readonly Reference[],
  sources: readonly Source[],
  checkIndividualTerms = false,
) {
  for (const op of ops) {
    if (
      op.op !== "set" ||
      (op.target !== "priceCents" && op.target !== "capacity")
    )
      continue;
    const question =
      op.target === "priceCents" ? priceQuestion : capacityQuestion;
    if (
      relevantSemantics(
        request,
        [],
        op.target,
        op.value,
        true,
        checkIndividualTerms,
      )
    )
      return question;
    for (const s of sources) {
      if (s.text === request) continue;
      const quotes = refs
        .filter((r) => r.sourceId === s.id)
        .map((r) => r.quote);
      if (
        quotes.length &&
        relevantSemantics(
          s.text,
          quotes,
          op.target,
          op.value,
          false,
          checkIndividualTerms,
        )
      )
        return question;
    }
  }
}
