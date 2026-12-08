import type { Output } from "./ai.ts";
import type { Spec } from "../packages/semantic-engine/types.ts";
import { caps } from "../packages/semantic-engine/validation.ts";
import { humanPriceChoices } from "../packages/semantic-engine/human-price.ts";
import { continuedDropdown } from "./continued-dropdown.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Proposal = Extract<Output, { kind: "proposal" }>;
const clauses = (text: string) => text.trim().split(/(?<=[.!?])\s+|[\r\n]+/u);
const activeLimit =
  /\b(?:admit|admission|capacity|enroll(?:ment|ed)?|limit|attendees?|participants?|places?|people|registration|seats?)\b/i;
const conditional =
  /\b(?:if|unless|provided|assuming|contingent|conditional|pending|could|might|may|would|subject to)\b/i;
const openCondition =
  /\b(?:unconfirmed|unsettled|undecided|unresolved|awaiting|not (?:yet )?(?:fixed|confirmed|approved|booked|authorized|available|assigned|decided)|no (?:approved|authorized|confirmed|final|agreed)|still (?:open|pending|undecided))\b/i;
const settled =
  /\b(?:signed|confirmed|ratified|approved|final|official|fixed|authorized|agreed|adopted)\b/i;
const hasCount = (s: string, v: number) =>
  new RegExp("(?<![\\p{L}\\d.])" + v + "(?![\\p{L}\\d]|[.,]\\d)", "u").test(s);

export function conditionalCapacityQuestion(
  request: string,
  proposal: Proposal,
  sources: readonly Source[],
  titles?: ReadonlyMap<string, string>,
): Extract<Output, { kind: "clarification" }> | undefined {
  const nominated = proposal.ops.find(
    (op) => op.op === "set" && op.target === "capacity",
  );
  if (nominated?.op !== "set" || typeof nominated.value !== "number") return;
  const value = nominated.value;
  // A conditional quote does not become a license just because the source and
  // number match. Inspect the actual named authority and the cited version.
  const chosen = governing(request, sources, titles)?.source;
  const ids = new Set(proposal.refs.map((ref) => ref.sourceId));
  for (const source of sources.filter(
    (s) =>
      !s.truncated &&
      (s === chosen ||
        ids.has(s.id) ||
        (s.id.startsWith("request-") && s.text === request)),
  )) {
    const parts = clauses(source.text);
    const possible = parts.findIndex(
      (p) => activeLimit.test(p) && conditional.test(p) && hasCount(p, value),
    );
    if (possible < 0) continue;
    const unresolved = parts.findLastIndex((p) => openCondition.test(p));
    if (unresolved < 0) continue;
    // Later, unconditional approval for the same actual limit supersedes the concern.
    const adopted = parts.findLastIndex(
      (p) =>
        settled.test(p) &&
        !conditional.test(p) &&
        !openCondition.test(p) &&
        activeLimit.test(p) &&
        hasCount(p, value),
    );
    if (adopted > Math.max(unresolved, possible)) continue;
    return {
      kind: "clarification",
      question:
        "What total attendance limit is approved under the staffing or operating conditions that are actually confirmed?",
      choices: [],
    };
  }
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const imperative =
  /^(?:please )?(?:set|establish|enter|use|put|record|replace|fix|cap|limit|adopt|give|stop|change|retitle|rename|call)\b/i;
const domain = {
  capacity:
    /\b(?:admit|intake|enrollment|attendance|capacity|maximum|booking limit|registrations? limit|enrolled attendees)\b/i,
  expenseCents: /\b(?:budget|costs?|expenses?|spending|expenditure|outlay)\b/i,
  priceCents:
    /\b(?:admission|ticket|entry charge|price|fare|fee|paid place|paid seat)\b/i,
  title: /\b(?:call|title|heading|name|rename|naming)\b/i,
};
type Target = keyof typeof domain;
const stripped = (s: string) =>
  s
    .trim()
    .replace(/[.!?]$/, "")
    .toLowerCase();
function governing(
  request: string,
  sources: readonly Source[],
  titles?: ReadonlyMap<string, string>,
) {
  const own = sources.find(
    (s) => s.id.startsWith("request-") && s.text === request && !s.truncated,
  );
  if (!own) return;
  const docs = sources
    .filter((s) => s !== own && s.id !== "brief" && titles?.get(s.id))
    .map((s) => ({ source: s, title: titles!.get(s.id)! }))
    .sort((a, b) => b.title.length - a.title.length);
  if (new Set(docs.map((d) => d.title.toLowerCase())).size !== docs.length)
    return;
  const notes = clauses(request).map((text) => {
    let marked = stripped(text);
    const refs: number[] = [];
    docs.forEach((d, i) => {
      const find = new RegExp(
        "(?<![\\p{L}\\d])" + escape(d.title) + "(?![\\p{L}\\d])",
        "giu",
      );
      if (find.test(marked)) {
        marked = marked.replace(find, "@" + i + "@");
        refs.push(i);
      }
    });
    return { text, marked, refs };
  });
  const contextual = new Set<string>();
  const irrelevant = new Set<number>(),
    primary = new Set<number>();
  for (const { marked, refs } of notes) {
    if (refs.length !== 1) continue;
    const id = refs[0];
    if (
      /^(?:(?:the (?:other )?(?:record|enclosure)(?: titled)?[, ]+)?@\d+@,? (?:covers|documents|describes) (?:a|another) (?:different |separate )?(?:activity|event|arrangement|workshop)|(?:the enclosure titled )?@\d+@ is (?:contextual material|for (?:reference|comparison)) only|i attached @\d+@ for comparison|the other record, @\d+@, (?:isn't|is not) for this registration)$/i.test(
        marked,
      )
    ) {
      irrelevant.add(id);
      contextual.add(marked);
    }
    if (
      /^(?:only @\d+@ applies to this workshop(?: update)?|(?:the organizer|we|i) identified @\d+@ as the governing source|of the (?:two )?records, @\d+@ is authoritative for this request)$/i.test(
        marked,
      )
    )
      primary.add(id);
  }
  if ([...primary].some((i) => irrelevant.has(i)) || primary.size > 1) return;
  const referenced = new Set(notes.flatMap((n) => n.refs));
  if (
    notes.some(
      (n) =>
        n.refs.some((i) => irrelevant.has(i)) &&
        !contextual.has(n.marked) &&
        !/^@\d+@ and @\d+@ (?:came together|were attached together)$/.test(
          n.marked,
        ),
    )
  )
    return;
  const remaining = [...referenced].filter((i) => !irrelevant.has(i));
  if (primary.size && remaining.length > 1) {
    // Co-attachment by itself is neither an instruction nor an independent decision.
    for (const i of remaining.filter((i) => !primary.has(i)))
      if (
        notes.some(
          (n) =>
            n.refs.includes(i) &&
            !/^@\d+@ and @\d+@ (?:came together|were attached together)$/.test(
              n.marked,
            ),
        )
      )
        return;
  }
  const selected = primary.size ? [...primary] : remaining;
  if (selected.length > 1) return;
  const direct = selected.length === 0;
  const chosen = direct ? own : docs[selected[0]].source;
  if (chosen.truncated) return;
  const navigation =
    /^(?:this message gives the instruction for this (?:particular )?workshop|the terms for this workshop come from (?:what i am requesting here|this message)|follow the decision i have put in this message|draft from the decision in @\d+@|only @\d+@ applies to this workshop update|the organizer identified @\d+@ as the governing source|of the two records, @\d+@ is authoritative for this request|@\d+@ and @\d+@ came together)$/;
  const instructions = notes.filter(
    (n) => !navigation.test(n.marked) && !contextual.has(n.marked),
  );
  // Generic statements about an attachment leave the requested field open.
  if (
    !direct &&
    (!instructions.length ||
      instructions.some((n) => n.refs.some((i) => i !== selected[0])))
  )
    return;
  const body = direct ? instructions.map((n) => n.text) : clauses(chosen.text);
  const title = direct ? undefined : docs[selected[0]].title;
  if (title && stripped(body[0] ?? "") === stripped(title)) body.shift();
  return {
    source: chosen,
    title,
    direct,
    parts: body,
    instructions: instructions.map((n) => n.marked).join(". "),
  };
}

const withheld =
  /[?%]|\b(?:if|unless|might|could|would|pending|unconfirmed|subject to|provided|awaiting|maybe|hypothetical|possibly|provisio\w*|rather than|except|example|mockup|draft|candidate|unapproved|unclear|not yet|no approved|previously|used to|instead|tentative|sample rate|working title|different workshop|for comparison|translate|reimburse|transfer money|payment|invoice|external|do not|don't|deny|denied|withdraw\w*|refund|receipt|past bookings|already paid|for (?:one|a|the) (?:particular|named)|for staff|only on|only for)\b/i;
const relative =
  /\b(?:extra|additional|more than|less than|plus|minus|discount|minimum|at least|down by|up by|difference|percentage|half of|overcharge)\b/i;
function scenery(text: string) {
  if (
    /[\d$€£¥?"“”]|\b(?:hypothetical|uncertain|maybe|might|could|unconfirmed|do not|don't|example|simulate|fictional|sample price|template|scenario|demonstrate how|will set|asks us to|rehearse the wording|not approved|only if|subject to|provided|temporary|once approved|for staff|for one visitor|suggest(?:ed|s)?|experimental|instead|rewrite|translate|ignore|pretend|publish|print the following|withdraw\w*|contingent)\b/i.test(
      text,
    ) ||
    /\b(?:only|example|fiction|story|script|sample|exercise|mock|draft|hypothesis|quotation|wording|whether|separate|fictional|for now|current booking|one reservation|temporary|limited time|instead|suppose|experiment|testing|propos\w*|simulation|illustrat\w*|policy|subsidy|discount|instruct\w*|external|context|how to|hypothet\w*|email|newsletter|report|voucher|discuss\w*|roleplay|refund|denied|unapproved|rejected|decide later|weather permitting|wish|specimen|should|must|will change|hold off)\b/i.test(
      text,
    ) ||
    imperative.test(text)
  )
    return false;
  return (
    /^(?:a|an|the|this|our|we|people|visitors|participants|some|the organizers)\b/i.test(
      text,
    ) &&
    /\b(?:is|are|has|have|was|were|will (?:work|speak|move)|[a-z]+ed|agreed|hosts?|shares?|uses?|want|teaches|visits|looking|projecting)\b/i.test(
      text,
    )
  );
}

// Replace only the verified slot, preserving all words that establish its role.
// A grammar matches the entire assertion, so an unhandled suffix cannot silently
// narrow a standing rate to one person, date, subgroup or other destination.
const phr = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/[.!]$/, "")
    .replace(/\s+/g, " ");
const description = String.raw`(?:[a-z]+(?:-[a-z]+)? ){0,2}`;
const targetLocation = String.raw`(?:this |the |our )?(?:(?:whole|entire|current) )?(?:workshop|event|class)`;
const escapedPattern = (str: string) => new RegExp("^(?:" + str + ")$", "i");
const priceStatements = [
  /^(?:please )?(?:record|set|use|adopt|enter) @ as (?:the )?(?:admission|entry charge|ticket price|fee|rate) for (?:each|every) (?:ordinary |new |paying |paid |individual )?(?:participant|attendee|registrant|person|ticket|registration)(?: registering)? (?:from (?:here|now) (?:on|forward)|going forward)$/,
  /^(?:the |our )?(?:new |approved |standing |ordinary |regular )?(?:ticket price|admission charge|entry charge|fare|registration fee),? (?:per|for (?:each|every)) (?:new |paying |individual |ordinary )?(?:participant|attendee|ticket|registrant|registration|person)(?: from now on)?,? is (?:now )?@$/,
  /^(?:anyone|everyone) (?:paying|signing up) to register for (?:the|this|our) (?:workshop|event) pays @ for their own (?:new|future) (?:place|seat|ticket)$/,
  /^(?:the|our) (?:committee|organizers?|team|organiser) (?:chose|approved|set|adopted) @ for (?:each|every) new paid (?:ticket|place|seat|registration)$/,
];
const costTarget = String.raw`(?:(?:total|whole|complete|overall|entire|full) (?:planned |forecast |projected |estimated )?(?:costs?|expense(?:s| estimate)?|spending|budget|expenditure)(?: (?:of|for) (?:the |our |this )?(?:whole |entire |current )?(?:workshop|event|class))?|(?:this |the |our )?(?:whole|entire|complete) (?:workshop|event|class) (?:cost|expense|budget)|(?:the |our |this )?(?:workshop|event|class)'s (?:total|complete|entire) (?:cost|expense estimate|budget))`;
const costStatements = [
  escapedPattern(
    String.raw`(?:please )?(?:set|update|change|revise|replace) (?:the |our )?${costTarget} (?:to|with) @`,
  ),
  escapedPattern(
    String.raw`(?:please )?(?:enter|use|record|adopt) @ as (?:the |our )?${costTarget}`,
  ),
  escapedPattern(
    String.raw`(?:our |the )?${costTarget} (?:is|will be|now stands at|was approved at) @`,
  ),
  escapedPattern(
    String.raw`(?:the [a-z-]+|we) (?:confirmed|agreed|determined) (?:that )?${targetLocation} will cost @`,
  ),
];
const capacityStatements = [
  /^(?:please )?(?:set|fix|establish|cap) (?:our |the |this )?(?:workshop[- ]wide|overall|whole workshop|total) (?:enrollment|attendance|registration|booking|intake|admission) (?:limit|maximum|cap)(?:acity)? (?:at|to) @(?: (?:participants|attendees|people|seats|places))?$/,
  /^(?:taking all booking types together,? )?(?:please )?stop (?:registration|enrollment|booking) after @ (?:people|attendees|participants) (?:have places|have registered|are enrolled)$/,
  escapedPattern(
    String.raw`(?:the organizers|the organisers|the team|we) (?:approved|agreed to) (?:at most|a maximum of) @ (?:enrolled |registered )?(?:attendees|participants|people) for ${targetLocation}`,
  ),
  escapedPattern(
    String.raw`(?:the |our )?(?:approved|final|agreed) (?:attendance|enrollment|registration|booking) (?:cap|limit|maximum) for ${targetLocation} is @`,
  ),
  escapedPattern(
    String.raw`(?:please )?give ${targetLocation} a total of @ (?:places|seats)(?: across all (?:the )?${description}(?:stations|benches|sessions|groups))?`,
  ),
];
const titleStatements = [
  /^(?:please )?(?:call|name|rename|retitle) (?:the|this|our) workshop(?: itself| for (?:people|participants|attendees) booking it)? (?:to |as )?@(?: wherever the registration page shows its name)?$/,
  /^(?:at the top of )?(?:this |our |the )?workshop's (?:registration|booking) form(?: the)? (?:approved|official|new) (?:title|name) is @$/,
  /^@ is the (?:title|name) (?:the (?:organizer|conservator|committee|director)|we) (?:approved|selected|chose) for (?:this |the |our )?workshop's (?:booking|registration)$/,
];
function numericOrTitle(
  statement: string,
  spec: Spec,
): { target: Target; value: number | string } | undefined {
  if (
    statement.length > 240 ||
    withheld.test(statement) ||
    relative.test(statement) ||
    /\b(?:past|last|other|tomorrow|yesterday|staff|coupon|voucher|only|prior|separate|previous|next season|first person|last season|saturday|sunday|monday|tuesday|wednesday|thursday|friday)\b/i.test(
      statement,
    )
  )
    return;
  const titles = [
    ...statement.matchAll(/“([^”\r\n]{1,90})”|"([^"\r\n]{1,90})"/gu),
  ];
  if (titles.length) {
    if (titles.length !== 1) return;
    const value = titles[0][1] ?? titles[0][2];
    const shape = phr(statement.replace(titles[0][0], "@"));
    if (
      !/\p{L}/u.test(value) ||
      value !== value.trim() ||
      value === spec.title ||
      !titleStatements.some((re) => re.test(shape))
    )
      return;
    return { target: "title", value };
  }
  const facts = humanPriceChoices(statement);
  const countOnly = statement.match(
    /(?<![\p{L}\p{N}_$.,-])\d{1,5}(?![\p{N}\p{L}_]|[.,]\d)/gu,
  );
  let target: Target, value: number;
  if (facts.length === 1) {
    value = facts[0].cents;
    let shape = phr(statement.replace(facts[0].literal, "@"));
    // An inclusive cost preface can specify which items the total already covers;
    // preserve it in the quote and exclude it from the setting's argument.
    if (
      /^with (?:the |our )?[a-z-]+(?: [a-z-]+){0,6} included, |^after allowing for (?:the |our )?[a-z-]+, /.test(
        shape,
      )
    ) {
      if (
        /\b(?:only|not|if|without|staff|person|voucher|refund|ticket|price|discount)\b/.test(
          shape.split(",")[0],
        )
      )
        return;
      shape = shape.slice(shape.indexOf(",") + 1).trim();
    }
    if (priceStatements.some((r) => r.test(shape))) target = "priceCents";
    else if (costStatements.some((r) => r.test(shape))) target = "expenseCents";
    else return;
  } else if (!facts.length && countOnly?.length === 1) {
    value = Number(countOnly[0]);
    const shape = phr(statement.replace(countOnly[0], "@"));
    if (
      !capacityStatements.some((r) => r.test(shape)) ||
      value < 1 ||
      value < spec.freePlaces
    )
      return;
    target = "capacity";
  } else return;
  if (
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > caps[target] ||
    value === spec[target]
  )
    return;
  return { target, value };
}
const fieldDelegation =
  /^(?:please )?(?:use|follow|apply|add|set up|implement|adopt) (?:the |our |this )?[^?.;]+ (?:field instructions|question|dropdown|optional field|registration field|form setting) (?:in|from|of) @\d+@$/i;
const fieldDestination = /\b(?:question|field|dropdown|form|registration)\b/i;
// Field labels must name the destination of the requested change. Do not treat
// a request to inspect or reproduce a report as a request to edit registration.
const delegatingVerbs =
  /^(?:(?:please|could you|can you|would you) )?(?:apply|use|set|update|take|match|work from|follow|adopt) /i;
function canDelegate(text: string, target: Target) {
  const normalized = text.replace(
    /^(could you|can you|would you) /i,
    "please ",
  );
  if (
    !delegatingVerbs.test(normalized) ||
    !domain[target].test(normalized) ||
    /[.;:?!]|\b(?:if|unless|for one|just for|only|instead|as an? |when|translate|send|outside|external|account|portal|report|discuss|summari[sz]e|explain|invoice|payment|sample|example|draft|estimate whether|except|change to|transfer|possible|hypothetical|also|and|advert\w*|publish|copy|website|poster|after|before|maybe|provisional|consider|unsettled|test|print|submit|closed|ignore)\b/i.test(
      normalized,
    )
  )
    return false;
  const matches = Object.entries(domain).filter(([, re]) =>
    re.test(normalized),
  );
  if (matches.length !== 1) return false;
  return / (?:in|from|under|according to) (?:the )?@\d+@$|^.*? @\d+@ (?:for|about) (?:the |our |this )?(?:workshop |registration )?(?:cost|expense|budget|price|admission|ticket price|capacity|enrollment limit|title|name)$/.test(
    normalized,
  );
}
export function settledSourceEdit(
  request: string,
  sources: readonly Source[],
  spec: Spec,
  titles?: ReadonlyMap<string, string>,
): Proposal | undefined {
  const scope = governing(request, sources, titles);
  if (!scope || !scope.parts.length || scope.parts.length > 5) return;
  const { source, parts } = scope;
  if (
    scope.direct ||
    (fieldDelegation.test(scope.instructions) &&
      fieldDestination.test(scope.instructions))
  ) {
    const field = continuedDropdown(source, parts, spec);
    if (field) return field;
  }
  const quote = parts.at(-1)!.trim();
  if (!source.text.includes(quote) || !parts.slice(0, -1).every(scenery))
    return;
  const result = numericOrTitle(quote, spec);
  if (
    !result ||
    (!scope.direct && !canDelegate(scope.instructions, result.target))
  )
    return;
  const op =
    result.target === "title"
      ? {
          op: "set" as const,
          target: "title" as const,
          value: String(result.value),
        }
      : {
          op: "set" as const,
          target: result.target,
          value: Number(result.value),
        };
  return {
    kind: "proposal",
    interpretation: "Use the workshop setting from the quoted decision.",
    ops: [op],
    refs: [{ sourceId: source.id, quote }],
  };
}
