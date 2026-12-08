import { lookupSource } from "./workshop-fields.ts";
import { countValue } from "./passage-interpretation.ts";

// Model output has a scalar capacity, so an interval or provisional ceiling
// cannot authorize either endpoint. A later explicit selection can resolve
// the interval; its value remains binding on a proposed edit.
const topic =
  /\b(?:capacity|headcount|attendance|attendees|participants|places|seats|seating|registration cap|participant limit|room (?:limit|permit)|fire (?:limit|permit)|total (?:people|registrations)|how many people)\b/i;
const undecided =
  /\b(?:pending|provisional|preliminary|tentative|estimate[d]?|undecided|unconfirmed|unresolved|not (?:yet )?(?:final|settled|confirmed|approved|selected|chosen|known)|(?:hasn['’]t|haven['’]t|isn['’]t|wasn['’]t|has not|have not|is not)(?: been)? (?:finalized|selected|chosen|approved|confirmed|settled)|(?:awaiting|waiting for|subject to) (?:a |the |our )?(?:final |room |inspection |setup )*(?:decision|inspection|approval|clearance|sign[- ]?off)|(?:after|once|when|until) .{0,55}\b(?:approval|inspection|clearance|sign[- ]?off|is confirmed)|somewhere between|not sure|still (?:need to|have to|choosing|deciding|being reviewed)|(?:haven['’]t|have not|hasn['’]t|has not) (?:decided|chosen|settled|picked)|ask (?:me|us|the organizer) to choose|depends? on|depending on|under review|until (?:we|the)|decision until|options? for (?:attendance|capacity))\b/i;
const count =
  "(?:[0-9]{1,5}|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)";
const interval = new RegExp(
  `\\b(?:between (${count})(?: (?:people|seats|places|attendees|participants))? and (${count})|(${count})(?: (?:people|seats|places|attendees|participants))?\\s*(?:to|through|or|[–—])\\s*(${count})|(\\d{1,5})\\s*-\\s*(\\d{1,5}))\\b`,
  "i",
);
const anyCount = new RegExp(`\\b${count}\\b`, "i");
const selected = new RegExp(
  `^(?:(?:we |the organizer )?(?:finally |now )?(?:chose|selected|confirmed|approved|settled on) |(?:the )?(?:final|approved|confirmed) (?:workshop )?(?:capacity|headcount|participant limit|attendance limit) (?:is|will be|stands at|was set to) )(${count})(?: (?:total )?(?:attendees|places|people|seats))?[.!]?$`,
  "i",
);
const assignment = new RegExp(
  `^(?:please )?(?:set|change|update|confirm) (?:the |our )?(?:(?:final|approved|total|workshop) )*(?:capacity|headcount|participant limit|attendance(?: limit| cap)?) (?:at |to )?(${count})(?: (?:seats|attendees|people))?[.!]?$`,
  "i",
);
const approved =
  /\b(?:permit|inspection|seating plan|organizer|inspector|board) (?:has |is |was )?(?:now |finally )?(?:signed off|approved|confirmed|finalized|complete)|\b(?:we|the organizer) (?:have |has )?(?:now |finally )?(?:received|obtained) (?:the |our )?(?:final )?(?:permit|approval|clearance)\b/i;
export function capacityDecision(
  text: string,
  capacitySource = false,
): { final?: number } | undefined {
  if (!capacitySource && !topic.test(text)) return;
  const parts = text
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((s) => s.trim());
  const pending = parts.findLastIndex((part) => {
    const allocation =
      /\b(?:reserve|allocate|offer|set aside|hold)\b[^.!?;]{0,80}\b(?:free|complimentary|sponsored|no[- ]charge) (?:seats?|places?|spots?|tickets?)\b|\b(?:free|complimentary|sponsored)[- ](?:seat|place) (?:allocation|count|quota)\b/i;
    if (
      allocation.test(part) &&
      !/\b(?:including|both) (?:free|sponsored) and paid\b/i.test(part)
    )
      return false;
    if (
      /\b(?:costs?|expenses?|prices?|budget)\b/i.test(part) &&
      !/\b(?:capacity|headcount|attendance|room limit)\b/i.test(part)
    )
      return false;
    const endpoints = interval.exec(part);
    if (endpoints) {
      const lower = countValue(endpoints[1] ?? endpoints[3] ?? endpoints[5]),
        upper = countValue(endpoints[2] ?? endpoints[4] ?? endpoints[6]);
      // An explicit change "from 40 to 48" has a direction. A permit range
      // "from 40 to 48" does not. The original count validator handles the former.
      const absoluteTransition =
        /\b(?:raise|lower|change|set|update|increase|reduce|move|revise)\b[^.!?;]{0,90}\bfrom\s+$/i.test(
          part.slice(0, endpoints.index),
        );
      if (
        lower !== undefined &&
        upper !== undefined &&
        lower !== upper &&
        (!absoluteTransition || undecided.test(part))
      )
        return true;
    }
    return (
      undecided.test(part) &&
      (capacitySource ||
        topic.test(part) ||
        anyCount.test(part) ||
        parts.length > 1)
    );
  });
  if (pending < 0 || !anyCount.test(text)) return;
  const later = parts.slice(pending + 1);
  for (const [i, part] of later.entries()) {
    const match =
      selected.exec(part) ??
      (later.slice(0, i).some((c) => approved.test(c))
        ? assignment.exec(part)
        : null);
    if (
      match &&
      later
        .slice(i + 1)
        .every(
          (c) =>
            assignment.test(c) &&
            countValue(assignment.exec(c)![1]) === countValue(match[1]),
        )
    )
      return { final: countValue(match[1]) };
  }
  return {};
}

// A past range and an active ceiling can coexist in either order. Classify
// entire clauses before testing whether an unresolved interval remains.
export function currentCapacityDecision(text: string, capacitySource = false) {
  const oldRange =
    /\b(?:initially (?:considered|discussed)|(?:once|formerly|previously) considered|stopped discussing|(?:old|obsolete|withdrawn) (?:range|options)|visited .{0,45} (?:last|previous) (?:term|year|session))\b/i;
  const active =
    /\b(?:but|however|still|again|reopened|reconsider|may yet|now awaiting|unless|if)\b/i;
  const parts = text.split(/(?<=[.!?])\s+|[;\r\n]+/).map((s) => s.trim());
  const current = parts.filter(
    (s) => !(oldRange.test(s) && interval.test(s) && !active.test(s)),
  );
  const raw = capacityDecision(current.join(". "), capacitySource);
  if (raw) return raw;
  if (current.length === parts.length) return;
  // Retiring yesterday's range alone does not establish today's numeric
  // decision. Bound a final count only to an explicit current capacity field.
  const finals = new Set<number>();
  for (const clause of current) {
    if (
      /\b(?:if|pending|not|provisional|tentative|may|might|should we|could be|suppose|unless)\b/i.test(
        clause,
      )
    )
      continue;
    const found =
      /\b(?:approved|signed|firm|final|confirmed)\s+(?:a |an |the )?(?:total |workshop )*(?:capacity|headcount|seat limit|attendance limit)\s*(?::|of|at|is|=)\s*(\d{1,5})\b|\b(?:total |workshop )*(?:capacity|headcount|seat limit)\s+(?:is|stands at)\s+(?:firmly|now confirmed (?:as|at))\s+(\d{1,5})\b|^(?:please )?(?:set|update|change) (?:the )?(?:workshop |total )*capacity (?:to|at) (\d{1,5})[.!]?$/i.exec(
        clause,
      );
    if (found) finals.add(Number(found[1] ?? found[2] ?? found[3]));
  }
  return finals.size === 1 ? { final: [...finals][0] } : {};
}

// Records often retain the range considered by a committee alongside its
// eventual resolution. The deciding evidence is the role of each statement,
// not where a number appears within the memo.
export function effectiveCapacityDecision(
  text: string,
  capacitySource = false,
) {
  const prior = currentCapacityDecision(text, capacitySource);
  if (!prior || prior.final !== undefined) return prior;
  const parts = text
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((x) => x.trim());
  const history =
    /\b(?:earlier|initial(?:ly)?|original(?:ly)?|formerly|previous(?:ly)?|obsolete|retired|withdrawn|superseded|archived|once)\b/i;
  const rescinded =
    /^(?:(?:neither|none of (?:those|these))\s+(?:proposed )?(?:estimates?|figures?|ranges?|alternatives?|options?|layouts?|possibilities)\s+(?:remains?|stays?) in force|(?:those|these|both|the (?:earlier|old|preliminary))\s+(?:proposed )?(?:estimates?|figures?|ranges?|alternatives?|options?|layouts?|possibilities)\s+(?:(?:is|are|were|was|has been|have been) (?:now )?(?:obsolete|superseded|withdrawn|void|retired)|no longer (?:appl(?:y|ies)|remains? in force)))\b/i;
  const released = parts.some((s) => rescinded.test(s));
  const confirmation =
    /\b(?:approved|adopted|confirmed|certified|signed off|ratified|authorized|finalized|resolved)\b/i;
  const provisional =
    /\b(?:may|might|unless|if|pending|until|subject to|awaiting|conditionally|could|provisional|preliminary|recommended|not|no approval|withdrawn|revoked|rescinded|draft|tentative|yet to)\b/i;
  const capacity = new RegExp(
    `\\b(?:(?:final|total|overall|workshop|registration|room|attendance) )*(?:capacity|headcount|seat limit|attendance limit)\\s*(?:is|was set (?:to|at)|has been set (?:to|at)|of|at|=|:)\\s*(${count})\\b`,
    "i",
  );
  const selections = new Set<number>();
  let retired = 0;
  for (const [index, line] of parts.entries()) {
    if (rescinded.test(line)) continue;
    if (interval.test(line)) {
      if (
        !history.test(line) ||
        /\b(?:still|again|reopened|but|however|remains? possible)\b/i.test(line)
      )
        return prior;
      // A past option described without an explicit release cannot displace
      // today's unsettled range merely because the dates differ.
      if (!released && provisional.test(line)) return prior;
      retired++;
      continue;
    }
    const selected = capacity.exec(line);
    if (
      selected &&
      (confirmation.test(line) ||
        /^(?:final|approved|confirmed|ratified) (?:decision|resolution|limit|capacity)[:.!]?$/i.test(
          parts[index - 1] ?? "",
        )) &&
      !history.test(line) &&
      !provisional.test(line) &&
      !/\b(?:staff|members|other workshop|next year|only)\b/i.test(line)
    ) {
      const amount = countValue(selected[1]);
      if (amount !== undefined) selections.add(amount);
    } else if (
      provisional.test(line) ||
      undecided.test(line) ||
      (selected && !history.test(line))
    )
      return prior;
  }
  return retired && selections.size === 1
    ? { final: [...selections][0] }
    : prior;
}

// A superseded interval can appear after the operative count. Require an
// explicit retirement of the interval and a separate assignment of a single
// overall limit; the provider must still cite the correct number.
export function settledCapacityDecision(text: string, capacitySource = false) {
  const previous = effectiveCapacityDecision(text, capacitySource);
  if (!previous || previous.final !== undefined) return previous;
  const clauses = text
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((s) => s.trim());
  const retired =
    /\b(?:no longer (?:appl(?:y|ies)|in effect|in force|valid)|(?:is|are|was|were|has been|have been|can be) (?:now )?(?:discarded|superseded|withdrawn|retired|obsolete|void|abandoned)|(?:discard|disregard|ignore) (?:the |our |those )?(?:old|earlier|previous|former|preliminary) (?:range|estimate|placeholder|figure|option)s?)\b/i;
  const rangeSubject =
    /\b(?:range|estimate|placeholder|limit|option|figure|projection)s?\b/i;
  const contrary =
    /\b(?:unless|if|still|except|only|subject to|reopen(?:ed)?|after|once|when|before|might|maybe|whether|not (?:yet |to be )?(?:discarded|withdrawn|retired)|but|however)\b/i;
  const localAudience =
    /\b(?:only|staff|members?|students?|volunteers?|per (?:group|day)|another (?:event|workshop)|next year)\b/i;
  const withheld =
    /\b(?:if|unless|pending|provisional|tentative|should|could|might|may|not|unconfirmed|uncertain|conditional|awaiting|unapproved|recommended|estimate|draft|formerly|previously|historical|last (?:season|term|year))\b|\?/i;
  const ceiling = new RegExp(
    String.raw`\b(?:approved|permitted|certified|authorized|confirmed|final) (?:(?:total|workshop|registration|attendance|room|seating) )*(?:limit|cap(?:acity)?|maximum|headcount) (?:is|stands at|has been set (?:at|to)) (${count})\b`,
    "i",
  );
  const settledPreamble =
    /^(?:(?:the|our) )?$|^(?:(?:the|our) [\p{L} -]{1,38} |we )(?:has |have )?(?:confirmed|confirms?|certified|certifies|approved|approved that|announced|announces) (?:that )?(?:(?:the|our) (?:venue|room|hall) (?:has been |is )(?:assigned|confirmed|approved|secured) and )?(?:(?:the|our) )?$/iu;
  const bound = new RegExp(
    String.raw`^(?:please )?(?:reserve|admit|accept|allow|enroll|book) (?:at most|up to|a maximum of|no more than) (${count}) (?:(?:total|workshop|registration) )*(?:seats|places|people|attendees|participants|registrations)(?: (?:in|at) [\p{L}][\p{L} '\u2019-]{0,60})?[.!]?$`,
    "iu",
  );
  let retiredInterval = false;
  const choices = new Set<number>();
  for (const clause of clauses) {
    if (interval.test(clause)) {
      if (
        !retired.test(clause) ||
        !rangeSubject.test(clause) ||
        contrary.test(clause) ||
        /[?]/.test(clause) ||
        [...clause.matchAll(new RegExp(anyCount.source, "gi"))].length !== 2
      )
        return previous;
      retiredInterval = true;
      continue;
    }
    if (!anyCount.test(clause)) {
      // A pending permit or a negated approval elsewhere still prevents action.
      if (
        withheld.test(clause) ||
        undecided.test(clause) ||
        /\b(?:revoked|cancelled|rescinded|must wait|need to wait)\b/i.test(
          clause,
        )
      )
        return previous;
      continue;
    }
    if (withheld.test(clause) || localAudience.test(clause)) return previous;
    const match = ceiling.exec(clause) ?? bound.exec(clause);
    // More numbers can identify a second value, a component or a subgroup.
    if (
      !match ||
      !settledPreamble.test(clause.slice(0, match.index)) ||
      !/^(?: (?:total )?(?:seats|places|people|attendees|participants))?[.!]?$/i.test(
        clause.slice(match.index + match[0].length),
      ) ||
      [...clause.matchAll(new RegExp(anyCount.source, "gi"))].length !== 1
    )
      return previous;
    const value = countValue(match[1]);
    if (value === undefined) return previous;
    choices.add(value);
  }
  return retiredInterval && choices.size === 1
    ? { final: [...choices][0] }
    : previous;
}

// A clearance decision binds an attendance count, whereas a conditional number
// describes a possible layout. Only a later, explicitly issued final permit
// can supersede a still-outstanding approval on the same capacity decision.
export function permittedCapacityDecision(
  text: string,
  capacitySource = false,
) {
  const former = settledCapacityDecision(text, capacitySource);
  if (
    !capacitySource &&
    !topic.test(text) &&
    !/\b(?:registrants|floor plan|overall limit|workshop maximum|total (?:of|participants)|attendance limit|total capacity)\b/i.test(
      text,
    )
  )
    return former;
  const parts = text
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((p) => p.trim());
  const pending =
    /\b(?:permit|clearance|inspection|approval|decision|layout|permission)\b[^.!?;]{0,25}\b(?:outstanding|pending|unconfirmed|has not arrived|hasn't arrived|not (?:yet )?(?:approved|adopted|confirmed|issued|received))\b|\b(?:have|has|received|obtained) (?:still )?no (?:final |signed |valid )?(?:permit|approval|clearance|decision)\b|\bneither (?:layout|option|figure) (?:has been|was|is) (?:approved|adopted|selected)\b|\bonly (?:the |a )?(?:proposed|tentative|provisional) (?:total|capacity|limit)\b|\b(?:should it (?:arrive|pass)|awaiting final clearance)\b/i;
  const unsettled = parts.findLastIndex((p) => pending.test(p));
  const permit = new RegExp(
    String.raw`^(?:(?:we|the (?:organizer|committee|team|office)) (?:now |already )?(?:have|has|received|obtained|hold) (?:now )?(?:a |the |our )?(?:(?:final|approved|signed|issued) )+(?:permit|approval|clearance) for (?:exactly )?(${count}) (?:total |workshop )?(?:participants|registrants|attendees|places|seats)|(?:the )?(?:inspector|inspectors|organizer|committee|fire marshal|venue authority) (?:have |has )?(?:now )?(?:issued|signed|confirmed|published) (?:their |the |a |its )?(?:(?:final|approved|signed) )+(?:decision|permit|authorization)\s*:\s*(?:total |workshop |registration )*(?:capacity|headcount|seat limit)\s*(?::|=|is|of|at)?\s*(${count}))[.!]?$`,
    "i",
  );
  const selection = parts.flatMap((p, i) => {
    const m = permit.exec(p);
    return m ? [{ i, n: countValue(m[1] ?? m[2]) }] : [];
  });
  if (unsettled >= 0 && !selection.some((s) => s.i > unsettled)) return {};
  if (selection.length !== 1 || selection[0].n === undefined)
    return unsettled >= 0 ? {} : former;
  const { i, n } = selection[0];
  if (
    parts.some((p) =>
      /\b(?:if|unless|conditional|subject to|revok(?:e|ed)|withdrawn|suspended|not valid|only (?:to|for)|for staff|for members|reopened|under review|another vote)\b|\?/i.test(
        p,
      ),
    )
  )
    return {};
  if (
    unsettled >= 0 &&
    parts
      .slice(0, i)
      .some(
        (p) =>
          pending.test(p) &&
          /\b(?:equipment|grant|medical|noise|catering|staff)\b/i.test(p),
      )
  )
    return {};
  // A source can begin with the document's descriptive title, or mention
  // the earlier floor-plan estimates. Any live competing count is binding.
  for (const [j, p] of parts.entries()) {
    if (j === i || (!anyCount.test(p) && !pending.test(p))) continue;
    const historical =
      /\b(?:first|initial(?:ly)?|earl(?:y|ier)|previous(?:ly)?|former(?:ly)?|old|original|working figures)\b/i.test(
        p,
      );
    if (j < i && ((historical && interval.test(p)) || pending.test(p)))
      continue;
    return {};
  }
  if (
    parts
      .slice(i + 1)
      .some((p) =>
        /\b(?:if|unless|conditional|pending|revoked|withdrawn|tentative|reopened|under review|another vote)\b|\?/i.test(
          p,
        ),
      )
  )
    return {};
  return { final: n };
}
export const capacityQuestion = {
  kind: "clarification" as const,
  question: "What single final capacity has been approved for this workshop?",
  choices: [],
};

export function unresolvedCapacityEdit(
  request: string,
  value: unknown,
  refs: readonly { sourceId: string }[],
  sources: readonly { id: string; text: string; truncated?: boolean }[],
  sourceTitles?: ReadonlyMap<string, string>,
  evaluate = capacityDecision,
) {
  const decision = evaluate(request);
  if (decision && decision.final !== value) return true;
  const cited = new Set(refs.map((ref) => ref.sourceId));
  const requestSource = sources.at(-1);
  const lookup = request.replace(
    /^(?:please )?(?:use|follow|consult|read) /i,
    "Using ",
  );
  // "Using the signed memo" nominates its stable room identity. A pending
  // attachment selected only as background cannot override that choice.
  const named = requestSource
    ? sources
        .slice(0, -1)
        .filter(
          (doc) =>
            lookupSource(lookup, [doc, requestSource], sourceTitles) !==
            undefined,
        )
    : [];
  if (named.length > 1 || (named.length === 1 && !cited.has(named[0].id)))
    return true;
  if (evaluate !== capacityDecision && sourceTitles) {
    const nomination = request
      .split(/(?<=[.!?])\s+|[;\r\n]+/, 1)[0]
      .toLowerCase();
    if (
      /\b(?:from|on|in|using|use|apply|follow|read|consult)\b/.test(nomination)
    ) {
      const names = sources
        .slice(0, -1)
        .filter(
          (s) =>
            s.id !== "brief" &&
            sourceTitles.get(s.id) &&
            nomination.includes(sourceTitles.get(s.id)!.toLowerCase()),
        );
      if (names.length > 1 || (names.length === 1 && !cited.has(names[0].id)))
        return true;
    }
  }
  const original = requestSource?.id;
  return sources.some((source) => {
    if (source.id === original || !cited.has(source.id)) return false;
    const status = evaluate(source.text, true);
    return status !== undefined && status.final !== value;
  });
}
