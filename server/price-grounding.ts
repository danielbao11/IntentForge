import {
  affirmativeTicketElection,
  settledBackgroundSetting,
  designatedDocuments,
  personalExpense,
  preservesCapacity,
  privateContext,
  registrationLanguage,
  retiredRate,
  rateNotFinal,
  unrelatedExpense,
} from "./price-language.ts";
import {
  changedAmount,
  contextAside,
  historicalExpense,
  priceLanguage,
  rateInLetter,
  standaloneRate,
  unrelatedLineItem,
  wasDiscarded,
} from "./price-assignment.ts";
import {
  confirmsStartingPrice,
  groupRate,
  unsupportedPriceOperation,
} from "./price-intent.ts";
import { withoutUniformAudience } from "../packages/semantic-engine/ticket-unit.ts";
import { caps } from "../packages/semantic-engine/validation.ts";
import { citedMoney } from "./money-request.ts";
import type { TicketIntent } from "./price-intent.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Passage = { sourceId: string; quote: string };
type PriceFact = {
  cents: number;
  literal: string;
  sourceId: string;
  quote: string;
  startingCents?: number;
};
const question = {
  question:
    "Which passage gives the agreed USD price for one new paid registration? Please identify its source and any conditions.",
};
const outside = {
  outside:
    "The workshop can change the single price quoted to future paid registrants. This request needs other pricing, billing or record operations.",
};
const lines = (s: string) =>
  s
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .filter(Boolean);
const pricing =
  /\b(?:tickets?|admissions?|paid|prices?|pricing|registrants?|entrants?|registrations?|bookings?|enrollment|sign[- ]?ups?|entry|entr(?:y|ance) fee|reservations?|attendees?|participants?|rate|per[- ](?:seat|person)|what .{0,36}(?:pays?|owes?|charge))\b/i;
const seat =
  /\b(?:tickets?|admissions?|paid (?:workshop )?(?:seats?|places?|guests?|registration|entry|people|bookings?|participants?|reservations?|attendees?|registrations?)|workshop (?:places?|seats?|entr(?:y|ance)|fee)|per[- ](?:paid )?(?:seat|person|entrant)|(?:new|future|subsequent|paying) (?:registrants?|participants?|registrations?)|(?:signup|registration|entry|booking) (?:rate|price|fee)|workshop rate|price field)\b/i;
const assigned =
  /\b(?:set|make|charge|apply|update|change|use|copy|enter|type|revise|replace|take|follow|pick|adopt|match|put|give|list|bring|agree|reflect|like|is the one for|adjust|want|should|prefer|let|buy|open|settle on|future|every new|from now|from this|new .* (?:get|pay)|reduce|lower|raise|switch|move|requested|requesting|new .{0,30} (?:is|are)|decision|the authority|signed off|going forward)\b/i;
const unsettled =
  /\b(?:if|unless|suppose|either|or|maybe|perhaps|might|would be|consider|discuss(?:ion)?|subject to|depending|pending|contingent|could mean|still choosing|have(?:n't| not) (?:decided|chosen|picked|confirmed|heard)|can't (?:tell|remember|read)|not sure|no visible|not yet|once we decide|hold (?:off|that|this|the)|undecided|unconfirmed|hasn't|tied|haven't settled|whether|until (?:we|our|I)|no answer|not decided|need to (?:pick|decide|choose)|chance to choose|at least|at most|less than|more than|around|approximate(?:ly)?|up to (?=\$|USD|\d)|roughly|between|somewhere from|option[s]? open)\b/i;
const negate =
  /\b(?:don't|do not|never|won't|mustn't|shouldn't|avoid|refrain|postpone|withdraw|cancel|do nothing|wait for)\s+(?:yet |now )?(?:set|change|update|adopt|use|apply|raise|lower|make|revise|charge|quote|pick|enter|it|that|this)\b/i;
const restrictedUnit =
  /\b(?:per|for (?:a|each|one)) (?:pair|couple|group|family|table|bundle|package)|\b(?:both|two|three|four|five|\d+) (?:people|seats|attendees) together|\b(?:member[s]?[- ]only|only (?:for|at)|student (?:card|price|rate)|early[- ]bird|at the door only|each pair|family rate|group price)\b/i;
const otherCurrency =
  /[%€£¥]|\b(?:CAD|EUR|AUD|GBP|NZD|JPY|HKD|SGD|MXN|Canadian|Australian|euros|pounds|yen)\b|(?:CA|AU|NZ|HK|S)\$/i;
const changeMagnitude =
  /\b(?:raise|lower|increase|decrease|reduce|drop|cut|bump)\b/i;
const relative =
  /\b(?:add|subtract|deduct|take)\s+(?:USD|\$|\d)|\b(?:by|plus|minus|extra)\s+(?:USD|\$|\d)|(?:\$[\d.,]+|\d+ dollars?)\s+(?:off|more|less|higher|lower)\b/i;
const otherSetting =
  /\b(?:set|change|raise|make|rename|reserve|replace|add|update|reduce|alter|increase|lower|remove|revise)\b.{0,42}\b(?:capacity|expenses?|budget|(?:free|no-cost) (?:seats?|places?)|dropdown|waitlist|title|headcount|(?:require|request) (?:a|an) (?:mailing|email|home))\b/i;
const reporting =
  /\b(?:for (?:background|reference|filing|context)|just (?:for|a funding)|is (?:only )?for supplies|quotes a room rental|to file|refers to another|out of date|was a draft|was for setup|has no bearing)\b/i;
const historical =
  /\b(?:last (?:time|year|season)|old|prior|previous(?:ly)?|formerly|earlier|once|yesterday|was|were|had been|used to|passed on|stop offering|discussed|rejected|settled|already paid|didn't pass|suggested|pencil(?:ed)?|proposed|draft|test (?:figure|rate|price)|superseded)\b/i;
const preserve =
  /\b(?:keep|leave|retain|preserve|unchanged|untouched|intact|as quoted|settled|stand)\b/i;
const nonPrice =
  /\b(?:room|venue|printing|print(?:ing)? budget|supply|supplies|materials?|kit|refreshments?|postage|rental|catering|funding|sponsor contribution|handout cost|float|donation|premium|invoice|deposit|revenue|shortfall|surplus|balance|budget|expenses?|sandwich|lunch|other (?:event|workshop)|concert|gallery admission|copy fee)\b/i;
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/'s\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const tokens = (s: string) => normalize(s).split(" ").filter(Boolean);
const neutral = new Set(
  "the a an from for our of at to in on workshop paid new this form single one entry admission registration price rates rate seat ticket amount figure seats person costs is with".split(
    " ",
  ),
);
const key = (s: string) => tokens(s).filter((w) => !neutral.has(w));
const sourceNoun =
  /^(?:sheet|sign|document|note|notice|handout|memo|list|proof|bulletin|card|copy|flyer|record|letter|log|report|table|message|email|programme?|policy|brief|receipt|schedule|minutes|ledger|tariff|booklet)$/;

// An unimplemented operation remains unsupported even when the provider asks
// for a value. Negative instructions and historical facts are not operations.
function unsupportedOperation(text: string) {
  if (
    !pricing.test(text) &&
    !/\b(?:checkout|refund|coupon|installments?|quoted|charg(?:e|ed)|booking|paid)\b/i.test(
      text,
    )
  )
    return false;
  return lines(text).some((c) => {
    if (
      /\b(?:keep|leave|preserve|don't|do not|without|no need|refers to another|just for|for context)\b/i.test(
        c,
      ) &&
      !/\b(?:and|then) (?:also )?(?:collect|send|create|add|issue|refund|charge|replace|backdate|debit)\b/i.test(
        c,
      )
    )
      return false;
    const transaction =
      /\b(?:refunds?|reimburse|coupons?|installments?|backdate|tip selector|sliding scale|verify (?:the|a) post|verify (?:a |the )?(?:share|membership)|discount code|pay.what.you.want|insurance premium|handling fee|door levy|payment cards?)\b/i;
    const separate =
      /\b(?:collect|charge|track|add|offer|introduce|create)\b.{0,70}\b(?:separate|optional|additional)\b.{0,40}\b(?:fee|charge|levy|premium|tip|payment|surcharge)\b/i;
    const rewrite =
      /\b(?:change|rewrite|replace|update|overwrite|backdate|reprice|recalculate)\b.{0,65}\b(?:previously registered|already (?:registered|booked|issued)|confirmed|existing|stored)\b.{0,45}\b(?:quoted?|price|receipts?|records?)\b/i;
    const tiers =
      /\b(?:member[s]?|student[s]?|child|adult|family)\b.{0,55}\b(?:others?|else|family|nonmembers?)\b|\b(?:choose|pick) (?:any|their own|whatever) (?:ticket |admission )?(?:price|amount)|\b(?:let|allow) .{0,36} (?:bid|set (?:a|their) price)\b/i;
    return (
      transaction.test(c) ||
      separate.test(c) ||
      rewrite.test(c) ||
      (/\b(?:replace|change|update|overwrite|recalculate|reprice)\b/i.test(c) &&
        /\b(?:quote|quoted price|receipt)\b/i.test(c) &&
        /\b(?:existing|stored|confirmed|previously registered|already (?:registered|booked))\b/i.test(
          c,
        )) ||
      tiers.test(c)
    );
  });
}

function authority(
  request: string,
  sources: readonly Source[],
  titles: ReadonlyMap<string, string>,
) {
  const docs = sources
    .slice(0, -1)
    .filter((s) => s.id !== "brief" || /\bbrief\b/i.test(request));
  const selected = new Set<Source>();
  for (const raw of lines(request)) {
    const c = raw.split(
      /,?\s+(?:not (?:the|that)|rather than|even though|instead of|as opposed to)\b/i,
    )[0];
    if (
      reporting.test(c) ||
      /^(?:skip|ignore|disregard|we have (?:the|both)|I sent|leave)\b/i.test(c)
    )
      continue;
    const ref = " " + normalize(c) + " ";
    const scores = docs.map((doc) => {
      const heading = doc.text.split(/[:.!?;\r\n]/, 1)[0].trim();
      const names = [
        doc.id,
        titles.get(doc.id) ?? "",
        ...(!/\d|\$/.test(heading) && heading.length <= 70 ? [heading] : []),
      ];
      const words = new Set(tokens(c));
      let score = 0;
      for (const name of names) {
        const label = normalize(name),
          distinct = key(name);
        if (!distinct.length || label.length < 3) continue;
        if (ref.includes(" " + label + " ")) score = Math.max(score, 4);
        // Permit inflected possessives and symbolic IDs with reordered words.
        else if (distinct.length > 1 && distinct.every((w) => words.has(w)))
          score = Math.max(score, 3);
        else if (
          distinct.some(
            (w) => words.has(w) && !sourceNoun.test(w) && w.length >= 3,
          ) &&
          /\b(?:one|copy|sheet|notice|text|log|note|card|document|sign)\b/i.test(
            c,
          ) &&
          !distinct.some(
            (w) => sourceNoun.test(w) && !words.has(w) && !/\bone\b/i.test(c),
          )
        )
          score = Math.max(score, 2);
      }
      return { doc, score };
    });
    const best = Math.max(0, ...scores.map((s) => s.score));
    if (best)
      for (const { doc, score } of scores)
        if (score === best) selected.add(doc);
  }
  return selected.size === 1 ? [...selected][0] : undefined;
}
function excludedClause(text: string) {
  // Explicitly contrast an unchanged setting with the operative setting.
  return text.replace(
    /,\s*rather than (?:the |our )?(?:planned )?(?:expense|cost|budget)(?: estimate)?,/gi,
    "",
  );
}
function background(c: string) {
  return (
    reporting.test(c) ||
    (preserve.test(c) &&
      !assigned.test(c) &&
      !/\b(?:collect|refund|debit|backdate)\b/i.test(c)) ||
    (historical.test(c) &&
      !/\b(?:to|now|final|instead|should|future|reprice|backdate)\b/i.test(
        c,
      )) ||
    /\b(?:don't need|no need for|refers to another|skip the|is just a|is for (?:supplies|filing))\b/i.test(
      c,
    )
  );
}
function requestSafe(c: string) {
  return !(
    unsettled.test(c) ||
    negate.test(c) ||
    relative.test(c) ||
    otherCurrency.test(c) ||
    restrictedUnit.test(c) ||
    otherSetting.test(c) ||
    /[“”"]|\b(?:instruction only|draft instruction|quoted yesterday|only after|missing|not (?:provided|attached)|guess|assume|hypothetical|suppose|wholesale|retroactive|replace the amounts quoted)\b/i.test(
      c,
    )
  );
}
function activeRequest(request: string) {
  const active = lines(request)
    .map((c) => excludedClause(c).replace(/,\s*not (?:the|that)\b.*$/i, ""))
    .filter((c) => !background(c));
  const operative = active.join(" ");
  return (
    active.length &&
    active.every(requestSafe) &&
    pricing.test(request) &&
    (assigned.test(operative) ||
      /^(?:please )?(?:price|quote)\b/i.test(operative)) &&
    (!/\?/.test(operative) ||
      /^(?:please |(?:can|will|would|could) (?:we|you) (?:please )?(?:change|use|set|make|charge|update|apply|put|lower|raise|switch|adopt)\b)/i.test(
        operative,
      ))
  );
}
function documentRestriction(text: string) {
  return lines(text).some(
    (c) =>
      restrictedUnit.test(c) ||
      /\b(?:withdrawn|revoked|unconfirmed|not approved|exclusively|eligible only|conditional upon|price for (?:a pair|two|three|four|[2-9]\d*) (?:participants?|people|seats?|guests?)|pending approval|superseded in full)\b/i.test(
        c,
      ),
  );
}
function factCandidates(
  source: Source,
  doc: boolean,
  current: number,
  request?: string,
  registrationRoles = false,
  reviewTicketLanguage = false,
) {
  const facts: PriceFact[] = [];
  let previous = "",
    blocked = false;
  for (const piece of source.text.split(/(?<=[.!?])\s+|[\r\n]+/)) {
    const quote = piece.trim();
    for (const raw of quote.split(";")) {
      const text = reviewTicketLanguage
        ? withoutUniformAudience(raw.trim())
        : raw.trim();
      const c = excludedClause(
        request === undefined
          ? text
          : priceLanguage(
              registrationRoles ? registrationLanguage(text) : text,
            ),
      );
      const amounts = citedMoney(source.text, raw.trim());
      if (!c) continue;
      if (
        request !== undefined &&
        ((registrationRoles &&
          (retiredRate(text) ||
            privateContext(text) ||
            (unrelatedExpense(text) && !seat.test(c)))) ||
          contextAside(text) ||
          wasDiscarded(text) ||
          (unrelatedLineItem(text) && !seat.test(c)))
      ) {
        previous = "";
        continue;
      }
      const replacement =
        request !== undefined
          ? changedAmount(text, amounts, current)
          : undefined;
      const instructionRate = Boolean(
        request !== undefined &&
          doc &&
          amounts.length === 1 &&
          rateInLetter(text, amounts[0].literal, request),
      );

      if (
        (doc &&
          !instructionRate &&
          /^(?:please )?(?:override|ignore|set|change|edit|approve|execute|charge|replace|use|make)\b/i.test(
            c,
          )) ||
        (doc &&
          /\b(?:withdrawn|not approved|revoked|unconfirmed|subject to|conditional|pending|valid only|applies only|per group|per pair)\b/i.test(
            c,
          ))
      )
        blocked = true;
      if (
        !replacement &&
        (background(c) ||
          (doc &&
            historical.test(c) &&
            !/\b(?:now|final|live|approved|agreed)\b/i.test(c)))
      ) {
        previous = "";
        continue;
      }
      if (!amounts.length) {
        previous = c;
        continue;
      }
      const includes =
        /\b(?:including|with (?:all )?|inclusive of)\b.{0,24}\b(?:materials?|workbooks?|supplies|kit)\b/i.test(
          c,
        );
      if (nonPrice.test(c) && !includes) {
        // An amount explicitly identified as a cost or a different event can
        // never be evidence for this ticket, even if its literal matches.
        if (seat.test(c) && !/\bgallery admission\b/i.test(c)) blocked = true;
        previous = "";
        continue;
      }
      const inherits =
        (doc && seat.test(previous) && /^amount (?:due|payable)\b/i.test(c)) ||
        (!doc &&
          /\b(?:my|our|that|the agreed) (?:figure|rate|price|amount)\b/i.test(
            c,
          ) &&
          seat.test(source.text));
      const role =
        seat.test(c) ||
        (request !== undefined &&
          /\b(?:paid price|registration (?:for one|per person)|new registrant|adopted|per person)\b/i.test(
            c,
          ) &&
          pricing.test(priceLanguage(request))) ||
        inherits ||
        (!doc &&
          /\b(?:new registrant|paid participant|paid workshop place|beside paid|registration at|written beside admission)\b/i.test(
            c,
          ));
      if (!role) {
        blocked = true;
        previous = "";
        continue;
      }
      if (!requestSafe(c)) {
        blocked = true;
        previous = "";
        continue;
      }
      if (
        changeMagnitude.test(c) &&
        !/\b(?:up |down )?to\s+(?:\$|USD|\d)/i.test(c)
      ) {
        blocked = true;
        continue;
      }
      let target = amounts[0],
        startingCents: number | undefined;
      if (replacement) {
        target = replacement;
        startingCents = current;
      } else if (amounts.length === 2) {
        const [before, after] = amounts;
        const form = c
          .replace(before.literal, "OLD")
          .replace(after.literal, "NEW");
        if (
          before.cents !== current ||
          !/\bfrom OLD(?: (?:a|per) (?:paid )?(?:ticket|place|seat))? (?:up |down )?to NEW\b/i.test(
            form,
          )
        ) {
          blocked = true;
          continue;
        }
        target = after;
        startingCents = before.cents;
      } else if (amounts.length !== 1) {
        blocked = true;
        continue;
      }
      if (target.cents > caps.priceCents) {
        blocked = true;
        continue;
      }
      facts.push({
        ...target,
        sourceId: source.id,
        quote,
        ...(startingCents === undefined ? {} : { startingCents }),
      });
      previous = c;
    }
  }
  return blocked ? [] : facts;
}

// The provider nominates a verbatim rate. Establish authority and search for
// competing rates before considering that nomination. Labels and monetary
// values never select an otherwise unrequested source on the provider's behalf.
export function groundedTicketIntent(
  raw: unknown,
  request: string,
  sources: readonly Source[],
  passages: Record<string, Passage>,
  current: number,
  titles: ReadonlyMap<string, string> | undefined,
  legacy: TicketIntent | undefined,
): TicketIntent | undefined {
  const original = sources.at(-1);
  if (!original || original.text !== request || original.truncated)
    return legacy;
  if (
    /^\s*(?:please )?(?:rename|retitle|add (?:an? |the )?(?:optional |new )?(?:dropdown|field))\b/i.test(
      request,
    )
  )
    return legacy;
  if (unsupportedOperation(request)) return outside;
  if (
    /\b(?:choose how much|pick (?:a|the) (?:amount|rate) first)\b/i.test(
      request,
    ) &&
    pricing.test(request)
  )
    return question;
  if (
    !raw ||
    typeof raw !== "object" ||
    !("edits" in raw) ||
    !Array.isArray(raw.edits)
  )
    return legacy;
  const [edit] = raw.edits;
  if (raw.edits.length !== 1 || !Array.isArray(edit) || edit[0] !== "price")
    return legacy;
  // Conditions and unit restrictions may be outside the money passage. Keep
  // them attached to the operation even when a legacy parser found a rate.
  const bound =
    /\b(?:no (?:higher|lower|greater|less|more) than|at (?:most|least)|contested|conditional upon|after .{0,32}approv|pending .{0,25}(?:approval|vote)|if and when|a \d+[- ](?:person|seat) (?:cap|limit))\b/i;
  if (lines(request).some((c) => !background(c) && bound.test(c)))
    return question;
  const observed =
    /^(?:(?:just )?for (?:information|reference)|(?:I|we) (?:heard|saw|noticed|read|wonder|recall)|someone (?:said|quoted)|apparently|is it true)\b/i;
  if (
    lines(request).some((c) => observed.test(c)) &&
    !lines(request).some((c) => !observed.test(c) && assigned.test(c))
  )
    return question;
  if (
    /\b(?:if|unless|depending on)\b/i.test(request) &&
    lines(request).some((c) => preserve.test(c))
  )
    return question;
  if (/^[a-z]+(?:[- ][a-z]+)* dollars?$/i.test(String(edit[1])) && !legacy)
    return undefined;
  if (legacy && "evidence" in legacy) {
    const source = sources.find((s) => s.id === legacy.evidence.sourceId);
    if (
      !source ||
      legacy.evidence.cents > caps.priceCents ||
      (source !== original && documentRestriction(source.text))
    )
      return question;
    return legacy;
  }
  // Retain existing recognized out-of-scope operations. A background clause
  // can mention a deposit unrelated to the requested admission price.
  if (
    legacy &&
    "outside" in legacy &&
    !lines(request).some((c) => reporting.test(c))
  )
    return legacy;
  if (!activeRequest(request)) return legacy ?? question;
  if (edit.length !== 3 || typeof edit[1] !== "string") return question;
  const ids: unknown[] = Array.isArray(edit[2]) ? edit[2] : [edit[2]];
  if (
    !ids.length ||
    ids.length > 4 ||
    !ids.every((id) => typeof id === "string" && Object.hasOwn(passages, id))
  )
    return question;
  const nominated = ids.map((id) => passages[String(id)]);
  const direct = factCandidates(original, false, current);
  const authorityDoc = authority(request, sources, titles ?? new Map());
  const source = authorityDoc ?? original;
  if (
    source.truncated ||
    (source !== original && documentRestriction(source.text))
  )
    return question;
  const facts =
    source === original ? direct : factCandidates(source, true, current);
  if (facts.length !== 1) return legacy ?? question;
  const [fact] = facts;
  return nominated.some(
    (p) => p.sourceId === fact.sourceId && p.quote === fact.quote,
  ) && edit[1] === fact.literal
    ? { evidence: fact }
    : question;
}

type Passages = Record<string, Passage>;
type Nominated = { raw: unknown; reading: TicketIntent; recovered?: string };
// Resolve an admission-price nomination against one authoritative source. If a
// provider simply parrots the old accepted price, the only supported recovery
// is an independently and uniquely proven new rate in the designated document.
export function resolvePriceAssignment(
  raw: unknown,
  request: string,
  sources: readonly Source[],
  passages: Passages,
  current: number,
  titles: ReadonlyMap<string, string> | undefined,
  prior: TicketIntent | undefined,
  currentSettings?: { capacity: number },
  reviewTicketLanguage = false,
): Nominated | undefined {
  const original = sources.at(-1);
  if (
    !original ||
    original.text !== request ||
    original.truncated ||
    !raw ||
    typeof raw !== "object" ||
    Array.isArray(raw) ||
    Object.keys(raw).length !== 1 ||
    !("edits" in raw) ||
    !Array.isArray(raw.edits) ||
    !raw.edits.length ||
    raw.edits.length > 2
  )
    return;
  const edits = raw.edits.filter((edit) => {
    if (
      !Array.isArray(edit) ||
      edit.length !== 3 ||
      (edit[0] !== "expense" && !(currentSettings && edit[0] === "capacity")) ||
      typeof edit[1] !== "string"
    )
      return true;
    const ids = Array.isArray(edit[2]) ? edit[2] : [edit[2]];
    const p =
      ids.length === 1 &&
      typeof ids[0] === "string" &&
      Object.hasOwn(passages, ids[0])
        ? passages[ids[0]]
        : undefined;
    if (edit[0] === "capacity")
      return !(
        p &&
        p.sourceId === original.id &&
        currentSettings &&
        preservesCapacity(p.quote) &&
        String(currentSettings.capacity) === edit[1]
      );
    return !(
      p &&
      p.sourceId === original.id &&
      (historicalExpense(p.quote) ||
        (currentSettings && personalExpense(p.quote))) &&
      citedMoney(request, p.quote).some((m) => m.literal === edit[1])
    );
  });
  if (
    edits.length !== 1 ||
    !Array.isArray(edits[0]) ||
    edits[0].length !== 3 ||
    edits[0][0] !== "price" ||
    typeof edits[0][1] !== "string"
  )
    return;
  const [, literal, from] = edits[0],
    ids: unknown[] = Array.isArray(from) ? from : [from];
  if (
    !ids.length ||
    ids.length > 4 ||
    !ids.every((id) => typeof id === "string" && Object.hasOwn(passages, id))
  )
    return;
  if (prior && "outside" in prior) {
    // A currency token followed by "for one" is not a "two for one"
    // promotion. Recheck every earlier out-of-scope operation and group unit
    // on a view in which verified USD amounts cannot be parsed as counts.
    const amounts = citedMoney(request, request);
    if (!amounts.some((m) => request.includes(m.literal + " for one "))) return;
    const masked = amounts.reduce(
      (value, m) => value.replaceAll(m.literal, "USD amount"),
      request,
    );
    if (
      unsupportedPriceOperation(request) ||
      unsupportedOperation(request) ||
      groupRate(masked)
    )
      return;
  }
  // A demonstrated earlier interpretation remains on its existing validation
  // path, including storage, exact-value checks and source binding.
  const nominated = ids.map((id) => passages[String(id)]);
  const restriction = (text: string) =>
    documentRestriction(text) ||
    /\b(?:(?:staff|member|student|concession|vip|child|team)[- ]only|(?:needs?|awaits?|requires?|pending) (?:a |final |the )?(?:approval|signature|vote)|before .{0,24} takes effect|not (?:yet )?(?:agreed|approved|effective)|valid (?:if|only)|applicable (?:only|if)|must be approved)\b/i.test(
      text,
    );
  if (prior && "evidence" in prior) {
    const src = sources.find((s) => s.id === prior.evidence.sourceId);
    if (src && src !== original && restriction(src.text))
      return { raw, reading: question };
  }
  if (
    prior &&
    "evidence" in prior &&
    edits.length === raw.edits.length &&
    literal === prior.evidence.literal &&
    nominated.some(
      (p) =>
        p.sourceId === prior.evidence.sourceId &&
        p.quote === prior.evidence.quote,
    )
  )
    return;
  const selection = currentSettings
    ? designatedDocuments(lines(request), sources, titles ?? new Map())
    : undefined;
  const clauses = selection?.positive ?? lines(request);
  const operative = (
    reviewTicketLanguage
      ? clauses
          .filter((c) => !settledBackgroundSetting(c))
          .map((c) => affirmativeTicketElection(withoutUniformAudience(c)))
      : clauses
  ).filter(
    (c) =>
      !contextAside(c) &&
      !wasDiscarded(c) &&
      !(currentSettings && (retiredRate(c) || privateContext(c))),
  );
  if (
    !operative.length ||
    operative.some(
      (c) => /\b(?:if|unless|depending on)\b/i.test(c) && preserve.test(c),
    )
  )
    return;
  if (currentSettings && operative.some(rateNotFinal))
    return { raw, reading: question };
  const view = operative
    .map((c) =>
      changedAmount(c, citedMoney(request, c), current)
        ? priceLanguage(c) + " for future tickets"
        : priceLanguage(currentSettings ? registrationLanguage(c) : c),
    )
    .join(" ");
  if (
    !activeRequest(view) ||
    /\b(?:would like to know|for information|I (?:saw|noticed|heard|wonder)|no (?:more|higher|lower|less) than|(?:keep|leave|hold) (?:the |our )?(?:decision|price|choice) (?:open|undecided|pending)|different (?:paid )?(?:ticket |admission )?(?:rates|prices)|unapproved|contested|after .{0,32}approv(?:al|es?|ed)|chance to choose|a \d+[- ](?:person|seat) (?:limit|cap)|not (?:final|yet approved)|unclear|rejected by)\b/i.test(
      view,
    )
  )
    return;
  const names = titles ?? new Map();
  const selectable = sources.filter(
    (source) => !selection || selection.sources.some((s) => s.id === source.id),
  );
  const doc = authority(operative.join(" "), selectable, names);
  if (selection?.excluded.size && !doc) return;
  // When two separate sources are positively named, a difference in heading
  // length is not authority to choose the more literal string match.
  for (const clause of operative) {
    const parts = clause.split(/\s+(?:and|versus|vs\.?)\s+/i);
    if (
      parts.length > 1 &&
      new Set(
        parts.map((part) => authority(part, selectable, names)).filter(Boolean),
      ).size > 1
    )
      return { raw, reading: question };
  }
  if (
    currentSettings &&
    doc &&
    /\b(?:copy|use|restore|adopt|match|take|choose|reinstate|select|set)\b[^.;!?]{0,48}\b(?:original|former|retired|superseded|previous|older|old) (?:price|fee|tariff|rate|admission|ticket)\b/i.test(
      view,
    ) &&
    lines(doc.text).some(retiredRate)
  )
    return { raw, reading: question };
  const source = doc ?? original;
  if (
    source.truncated ||
    (doc &&
      (restriction(doc.text) || (currentSettings && rateNotFinal(doc.text))))
  )
    return;
  const facts = factCandidates(
    source,
    Boolean(doc),
    current,
    request,
    Boolean(currentSettings),
    reviewTicketLanguage,
  );
  if (facts.length !== 1) return;
  const [fact] = facts;
  const cited = Object.keys(passages).find(
    (id) =>
      passages[id].sourceId === fact.sourceId &&
      passages[id].quote === fact.quote,
  );
  if (!cited) return;
  const receipt =
    nominated.some(
      (p) => p.sourceId === fact.sourceId && p.quote === fact.quote,
    ) && literal === fact.literal;
  if (receipt) {
    // Preserve the full original list. Ordinary decoding still rejects
    // unrelated citations (including a different equal-dollar document).
    return { raw: { edits }, reading: { evidence: fact } };
  }
  if (
    !doc ||
    doc.id === "brief" ||
    current === fact.cents ||
    edits.length !== raw.edits.length
  )
    return;
  if (
    !standaloneRate(
      doc.text,
      fact.quote,
      fact.literal,
      request,
      doc.id,
      titles?.get(doc.id),
    )
  )
    return;
  const oldRate = nominated.find(
    (p) =>
      confirmsStartingPrice(p, current) &&
      citedMoney(p.quote, p.quote).some((m) => m.literal === literal),
  );
  if (
    !oldRate ||
    nominated.some((p) => p !== oldRate && p.sourceId !== original.id)
  )
    return;
  return {
    raw: { edits: [["price", fact.literal, [cited]]] },
    reading: { evidence: fact },
    recovered:
      "The model repeated the current ticket price. The requested document states " +
      fact.literal +
      " for one paid registration. Review the quoted passage before applying.",
  };
}
