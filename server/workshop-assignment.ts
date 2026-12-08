import type { Output, freezeContext } from "./ai.ts";
import { caps, validateField } from "../packages/semantic-engine/validation.ts";
import type {
  Field,
  NumericTarget,
  Op,
} from "../packages/semantic-engine/types.ts";
import { humanPriceChoices } from "../packages/semantic-engine/human-price.ts";

type Context = ReturnType<typeof freezeContext>;
type Draft = Extract<Output, { kind: "proposal" }>;
type Target = NumericTarget | "title" | "field";
type Scope = {
  source: Context["sources"][number];
  clauses: string[];
  delegated?: Target;
};
const parts = (s: string) =>
  s
    .trim()
    .split(/(?<=[.!?])\s+|[\r\n]+/u)
    .filter(Boolean);
const bare = (s: string) =>
  s
    .trim()
    .replace(/[.!]$/u, "")
    .replaceAll("’", "'")
    .toLowerCase()
    .replace(/\s+/g, " ");
const quoteName = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const roles: Record<Target, RegExp> = {
  capacity:
    /^(?:(?:workshop|registration) )?(?:capacity|enrollment (?:limit|cap|figure)|attendance (?:limit|cap)|registration ceiling)$/,
  freePlaces:
    /^(?:free[- ]place (?:allocation|quota)|free (?:seat|ticket|registration) allocation)$/,
  priceCents:
    /^(?:(?:workshop|ticket|admission|registration|enrollment|signup|booking) (?:price|fee|rate|charge)|future paid bookings)$/,
  expenseCents:
    /^(?:(?:workshop|event) )?(?:budget|cost plan|total expense|planned cost)$/,
  title: /^(?:(?:workshop|registration) )?(?:title|name|heading)$/,
  field:
    /^(?:(?:workshop|booking|registration|signup) )?(?:form revision|form change|question|optional field|dropdown|field)$/,
};
function selectParts(
  ctx: Context,
  titles?: ReadonlyMap<string, string>,
): Scope | undefined {
  const own = ctx.sources.find(
    (s) =>
      s.id.startsWith("request-") && s.text === ctx.request && !s.truncated,
  );
  if (!own) return;
  const docs = ctx.sources.filter(
    (s) => s.id !== own.id && s.id !== "brief" && titles?.get(s.id),
  );
  if (
    new Set(docs.map((d) => titles!.get(d.id)!.toLowerCase())).size !==
    docs.length
  )
    return;
  if (
    !docs.some((d) =>
      ctx.request.toLowerCase().includes(titles!.get(d.id)!.toLowerCase()),
    )
  )
    return { source: own, clauses: parts(ctx.request) };
  let selected: Scope | undefined;
  const ignored = new Set<string>();
  for (const sentence of parts(ctx.request).flatMap((s) => s.split(/;\s*/u))) {
    let marked = bare(sentence);
    const hits: typeof docs = [];
    for (const doc of docs) {
      const re = new RegExp(
        "(?<![\\p{L}\\p{N}])" +
          quoteName(titles!.get(doc.id)!) +
          "(?![\\p{L}\\p{N}])",
        "giu",
      );
      if (re.test(marked)) {
        hits.push(doc);
        marked = marked.replace(re, "@");
      }
    }
    if (hits.length !== 1) return;
    const doc = hits[0];
    if (
      /^@ (?:is (?:the |an? )?(?:(?:stock|inventory|material) (?:count|list)|inventory)(?: of (?:what we can lend|the [a-z -]{1,36}))?|is (?:only )?for (?:reference|comparison)|covers (?:a |an )?(?:different|separate) (?:event|activity))$/.test(
        marked,
      )
    ) {
      ignored.add(doc.id);
      continue;
    }
    if (
      selected ||
      doc.truncated ||
      /\b(?:archived|retired|draft|superseded|obsolete|illustrative)\b/i.test(
        titles!.get(doc.id)!,
      )
    )
      return;
    const direct =
      /^(?:please )?(?:use|take|apply|update|follow|set|change) (?:the |our )?(?:approved |current |new )?(.+?) (?:in|from|according to) @$/.exec(
        marked,
      );
    const reverse =
      /^(?:please )?(?:use|follow|apply) @ (?:for|to update|to set|to change) (?:the |our )?(?:approved |current |new )?(.+)$/.exec(
        marked,
      );
    const price =
      /^(?:please )?use @ to price (?:all |our )?future (?:paid )?(?:bookings|tickets|registrations)$/.test(
        marked,
      );
    const label = direct?.[1] ?? reverse?.[1];
    const target = price
      ? "priceCents"
      : (Object.entries(roles).find(
          ([, re]) => label && re.test(label),
        )?.[0] as Target | undefined);
    if (!target) return;
    const body = parts(doc.text);
    if (bare(body[0]) === bare(titles!.get(doc.id)!)) body.shift();
    selected = { source: doc, clauses: body, delegated: target };
  }
  if (selected && !ignored.has(selected.source.id)) return selected;
}

const disqualified =
  /[?%{}<>]|\b(?:pending|unconfirmed|unless|if|conditional|conditioned|provided|would|could|might|tentative|possibly|only|example|mock|draft|hypothetical|suppose|pretend|simulate|pending|temporary|until|seasonal|rather than|instead|undecided|unapproved|another workshop|other workshop|neighboring|sponsored|employee|family|staff|crew-only|members?[- ]only|just for|special rate|voucher|coupon|discount|deposit|partial|refund|each team|hold off|perhaps|demonstration copy|subtract|difference|surcharge|plus|extra per|up by|down by|at least|up to|about|around)\b/iu;
// A second sentence is evidence of context only for closed relations. Unrecognized
// prose, instructions or conditions stay visible to the existing clarification path.
const item = String.raw`(?:[a-z][a-z'-]* ){1,5}`;
const contextRelation = new RegExp(
  String.raw`^(?:(?:the |our )?${item}(?:is|are|was|were) (?:on loan|on site|already included|already paid for|waived|already counted|already funded|fixed|as booked|unchanged)|(?:the |our )?${item}(?:has|have) (?:already )?been (?:waived|included|counted|funded|paid|fixed|donated)|(?:the |our )?${item}(?:remains|stays) (?:as booked|unchanged)|(?:the |our )?${item}(?:finally |already )?(?:came in|arrived|cleared)|(?:one|a|the) [a-z-]+ (?:needs|uses) (?:a|its) (?:full |own )?(?:bay|table|bench|station|room) to itself|(?:the |our )?${item} needs? (?:no|a) (?:separate |full )?(?:bay|bench|table|station)|no extra capacity is needed|we have already agreed on that figure|(?:that is|that's) the (?:enrollment cap|quote to (?:put|show) on future paid seats)|(?:use|book to) that (?:total|figure)(?: for (?:the|this) (?:event|workshop))?|(?:paid and free|free and paid) places (?:are |stay )?combined)$`,
  "i",
);
const background = (s: string) =>
  !disqualified.test(s) &&
  !/[\d$€£¥;“”"]/u.test(s) &&
  !/\b(?:requests?|setting|fees?|budget|price|title|free seats|attendance limit|capacity|expense|payment) (?:is|are|remains?|stays?) unchanged\b/i.test(
    s,
  ) &&
  contextRelation.test(bare(s));
const valueRole =
  /\b(?:next|other|except|previous|neighboring|nearby|next-year|yesterday|tomorrow|seasonal|winter|summer|autumn|spring|weekend|weekday|private|sunday|monday|tuesday|wednesday|thursday|friday|saturday|personal|private|junior|vip|guest[- ]only|partner|trial|preliminary|potentially|lapsed|prior|former|initial estimate|old|per shift|per day|returning|early[- ]bird|limited|season|weekend|late[- ]|staff|member|student|family|double|bulk|companion|group[- ]only)\b/iu;
const genericWorkshop = String.raw`(?:(?:all|the|our|this) )?(?:(?:whole|current|entire) )?workshop`;
const tickets = String.raw`(?:tickets?|seats?|places?|bookings?|registrations?|admissions?)`;
const prefix = /^(?:please |let's )?/iu;
const full = (pattern: string, s: string) =>
  new RegExp("^(?:" + pattern + ")$", "iu").test(s);

function scalar(quote: string, ctx: Context): Op | undefined {
  if (quote.length > 240 || disqualified.test(quote) || valueRole.test(quote))
    return;
  const tokens = humanPriceChoices(quote);
  if (tokens.length > 1) return;
  const money = tokens[0];
  const count = quote.match(
    /(?<![\p{L}\p{N}_$.,-])(?:0|[1-9]\d{0,4})(?![\p{L}\p{N}_]|[.,]\d)/gu,
  );
  const literal =
    money?.literal ?? (count?.length === 1 ? count[0] : undefined);
  if (!literal) return;
  let shape = bare(quote.replace(literal, "@")).replace(prefix, "");
  // A completed payment, waiver or donation may explain an explicit setting.
  // Discard just that syntactic adjunct for parsing, keeping the raw quote.
  const cause =
    /^(?:(?:the |our |a )?[a-z-]+ (?:club |team )?(?:donated|funded|supplied) [a-z-]+|[a-z-]+ covers (?:the |our )?[a-z-]+ now), so (.+)$/.exec(
      shape,
    );
  if (cause) shape = cause[1];
  if (
    /\b(?:our|this) (?:(?:other|another|different|separate|private|partner|previous|next) )/.test(
      shape,
    )
  )
    return;

  if (/[\d$€£¥]/.test(shape)) return;
  // A specific workshop name is authorized only when it actually matches
  // the accepted room name. A possessive such as "our partner workshop" can
  // otherwise describe another venue. Generic references retain their exact scope.
  const roomName = bare(ctx.spec.title);
  const workshop = /^[\p{L}][\p{L} -]{1,76}workshop$/u.test(roomName)
    ? "(?:" +
      genericWorkshop +
      "|(?:(?:our|the|this) )?" +
      quoteName(roomName) +
      ")"
    : genericWorkshop;
  const n = money?.cents ?? Number(literal);
  if (
    /\b(?:visiting|team-building|early-booking|price-matching|advance-booking|priority-booking|private-booking|expense-sharing|returning|institution|affiliated|separate|partner|nearby|competition|visitors-only)\b/i.test(
      shape,
    )
  )
    return;

  let target: NumericTarget | undefined;
  if (money) {
    // A universal paid-registration subject or a per-ticket unit plus a workshop
    // destination establishes a standing price. "Regular" alone does not.
    const perTicket = String.raw`(?:per|for (?:each|every)) (?:new |future )?(?:paid |paying )?(?:workshop )?(?:ticket|registration|booking|attendee|participant|seat|place)`;
    const activity = String.raw`(?:[a-z]{2,20}-[a-z]{2,20}ing )?`;
    const universal = String.raw`(?:all|each|every) (?:new|future) paid (?:workshop |${activity})${tickets}`;
    const valueStatement = full(
      String.raw`(?:make|set|change|price) ${universal} (?:(?:at|to|cost) )?@`,
      shape,
    );
    const rateCommand =
      full(
        String.raw`(?:charge|quote|use|set|record) @ ${perTicket}(?: (?:from (?:here|now) on|going forward))?`,
        shape,
      ) &&
      /\b(?:workshop|new|future|going forward|from (?:here|now) on)\b/.test(
        shape,
      );
    const namedRate = full(
      String.raw`(?:set|change) (?:the |our )?(?:standard|posted|full-price|regular) workshop (?:ticket(?: price)?|admission|registration fee) (?:to|at) @(?: for (?:all |the )?(?:future|remaining) (?:sales|bookings|registrations))?`,
      shape,
    );
    if (valueStatement || rateCommand || namedRate) target = "priceCents";
    const costNoun = String.raw`(?:(?:our |the |this )?(?:(?:whole|entire|current) )?workshop(?:'s)? (?:overall |entire |total |complete )?(?:planned |projected |forecast )?(?:expenses?|costs?|expenditure|budget)|(?:the |our )?(?:total|entire|overall|complete) (?:planned |projected |forecast )?(?:costs?|expenses?|budget|expenditure) (?:of|for) ${workshop})`;
    if (
      full(
        String.raw`(?:set|change|reset|replace|revise|update) ${costNoun} (?:at|to|with) @`,
        shape,
      ) ||
      full(
        String.raw`(?:budget|plan|allow) @ in total for ${workshop}`,
        shape,
      ) ||
      full(String.raw`(?:enter|use|record) @ as ${costNoun}`, shape)
    )
      target = "expenseCents";
  } else {
    const person = String.raw`(?:people|participants|attendees|registrants|seats|places)`;
    const head = String.raw`(?:(?:the |our |this )?(?:whole |entire )?workshop(?:'s)? (?:registration |enrollment |attendance )?(?:limit|capacity|cap|headcount)|(?:the |our )?(?:overall|total|combined) (?:registration|enrollment|attendance|headcount) (?:limit|cap|ceiling))`;
    if (
      full(
        String.raw`(?:cap|limit|close|open) ${workshop} (?:at|to) @ ${person}(?:,? (?:paid and free combined|across all registration types))?`,
        shape,
      ) ||
      full(
        String.raw`(?:make|set|fix|change|raise|lower) ${head} (?:(?:to|at) )?@ (?:total )?${person}`,
        shape,
      )
    )
      target = "capacity";
    if (
      full(
        String.raw`(?:the |our )?(?:combined|total|agreed) (?:headcount|attendance limit|registration limit) for all (?:paid and free|free and paid) (?:participants|registrants|attendees) is (?:now )?@`,
        shape,
      )
    )
      target = "capacity";
    const allocate = String.raw`(?:set aside|reserve|hold|allocate|keep|make)`;
    const pool = String.raw`(?:workshop (?:seats|places|registrations)|(?:of )?(?:our|the|this) (?:workshop )?(?:seats|places|registrations)|of ${workshop} (?:seats|places|registrations))`;
    const free = String.raw`(?:free|complimentary|at no charge|at zero charge|for free attendance|for people (?:joining free|attending without a fee))`;
    if (
      full(
        String.raw`(?:set aside|reserve|allocate|give) @ workshop (?:places|seats|registrations) in total (?:to|for) people (?:who (?:won\x27t|do not) pay|attending without charge)`,
        shape,
      ) ||
      full(String.raw`${allocate} @ ${pool} (?:as )?${free}`, shape) ||
      full(
        String.raw`${allocate} @ (?:free|complimentary|no-charge) (?:workshop )?(?:seats|places|registrations) (?:in|for) ${workshop}`,
        shape,
      )
    )
      target = "freePlaces";
  }
  // Declarative settlement uses the same two typed roles as an imperative:
  // one fully scoped setting and one value, linked by a settled predicate.
  // Neither the subject nor the predicate can be supplied by a different clause.
  const link =
    /^(.+?) (?:is now|will now be|is set (?:at|to)|has been (?:set|fixed|approved) (?:at|to)|was (?:set|fixed|approved) (?:at|to)|has landed at|now stands at|is) @(.*)$/.exec(
      shape,
    );
  if (!target && link) {
    const [, subject, suffix] = link;
    const head = subject
      .replace(/^(?:the|our|this) /, "")
      .replace(/^(?:(?:new|approved|final|adopted|settled|confirmed) )+/, "");
    if (money) {
      if (
        !suffix &&
        full(
          String.raw`(?:(?:total|overall|full|complete|entire) (?:planned |projected |forecast )?(?:workshop (?:budget|expenses?|spending|costs?)|(?:budget|expenses?|spending|costs?) for ${workshop})|workshop's (?:total|overall|full|complete|entire) (?:planned |projected |forecast )?(?:costs?|expenses?|spending|budget))`,
          head,
        )
      )
        target = "expenseCents";
      if (
        full(
          String.raw`(?:standard|posted|standing|ordinary) workshop (?:ticket price|admission price|enrollment fee|registration fee)`,
          head,
        ) &&
        (!suffix ||
          full(
            String.raw` (?:per|for each) (?:paid |paying )?(?:participant|attendee|registration|ticket)`,
            suffix,
          ))
      )
        target = "priceCents";
    } else if (
      full(
        String.raw`(?:combined|total|overall) (?:workshop (?:capacity|headcount|enrollment limit|registration limit)|(?:headcount limit|registration ceiling|attendance limit) for ${workshop})`,
        head,
      ) &&
      (!suffix || /^ (?:participants|attendees|places|seats)$/.test(suffix))
    )
      target = "capacity";
  }
  if (
    !target ||
    n === ctx.spec[target] ||
    n > caps[target] ||
    n < 0 ||
    (target === "capacity" && (n < 1 || n < ctx.spec.freePlaces)) ||
    (target === "freePlaces" && n > ctx.spec.capacity)
  )
    return;
  if (
    (shape.startsWith("raise ") && n < ctx.spec[target]) ||
    (shape.startsWith("lower ") && n > ctx.spec[target])
  )
    return;
  return { op: "set", target, value: n };
}

function menuStatements(
  lines: string[],
  ctx: Context,
): { op: Op; quote: string } | undefined {
  if (lines.length > 2 || !lines.length || ctx.spec.fields.length >= 12) return;
  const quote = lines.join(" ");
  if (
    quote.length > 240 ||
    /[?{}<>$]|\b(?:unless|if|required|mandatory|hide|overwrite|discard|update past|profile|survey|permission)\b/i.test(
      quote,
    )
  )
    return;
  const labels = [...quote.matchAll(/“([^”\r\n]{1,80})”|"([^"\r\n]{1,80})"/gu)];
  if (labels.length !== 1) return;
  const label = labels[0][1] ?? labels[0][2];
  const ids = [
    ...quote.matchAll(
      /(?:\b(?:storage key|field id|id|key)\s+([a-z][\w-]{0,47})\b|\(([a-z][\w-]{0,47})\))/giu,
    ),
  ];
  if (ids.length !== 1) return;
  const id = ids[0][1] ?? ids[0][2];
  const declaration = quote
    .replace(labels[0][0], "@label")
    .replace(ids[0][0], "@key")
    .trim();
  const divider =
    /(?:[,;.]\s*|\s+)(?:its (?:ordered )?(?:choices|options|menu) (?:are|should read)|the (?:choices|options)(?: in order)? are|the ordered (?:choices|options) are|let them choose|offer|list|with|put|use)\s+(.+)$/iu;
  // Alternatives are part of the field declaration itself, so match the last
  // recognized divider after the actual key. A literal prefix cannot stand in
  // for a full label or a complete ordered menu.
  const keyEnd = declaration.indexOf("@key") + 4;
  if (keyEnd < 4) return;
  const after = declaration.slice(keyEnd);
  const selection = divider.exec(after);
  if (!selection) return;
  const syntax = bare(
    declaration.slice(0, keyEnd) + after.slice(0, selection.index),
  );
  const fieldNoun = String.raw`(?:dropdown|select|single-select|single-choice field|select field)`;
  const formPlace = String.raw`(?:(?:to|on|onto|for) (?:the |our |this )?(?:workshop (?:form|signup)|registrations?|registration form|signup(?: form)?|booking form))`;
  const statement = String.raw`(?:(?:on|in) (?:the |our )?(?:workshop |signup |registration |booking )?form,? )?(?:please )?(?:add|put|create) (?:an? |the )?optional ${fieldNoun},? (?:labeled |labelled |named |called )?@label,? (?:with |under )?@key(?: ${formPlace})?`;
  const forAttendees = String.raw`give (?:registrants|attendees|participants) an optional ${fieldNoun} (?:labeled |named |called )?@label,? @key`;
  if (!full(statement, syntax) && !full(forAttendees, syntax)) return;
  const offered = selection[1]
    .replace(/[.!]$/u, "")
    .replace(/,?\s+in (?:that|this) (?:order|sequence)$/iu, "")
    .trim();
  // Every accepted alternative denotes a single value per row, in stated order.
  const options = offered
    .replace(/\s+(first|second|third)$/iu, "")
    .split(
      /,\s*(?:then )?|\s+(?:first and|first,? then|then|followed by|before|and|or)\s+/iu,
    )
    .map((s) => s.trim().replace(/\s+(?:first|second|third)$/iu, ""));
  if (
    options.length < 2 ||
    options.length > 12 ||
    options.some(
      (v) =>
        !/^\p{L}[\p{L}\p{N} ’'-]{0,45}$/u.test(v) ||
        /\b(?:then|first and|also|apply|add|after|before|change|delete|except|for|from|if|instead|notify|remove|rename|replace|require|send|unless|until|update|use|when|whenever|only if|with|without)\b/i.test(
          v,
        ),
    )
  )
    return;
  const field: Field = { id, label, kind: "select", required: false, options };
  try {
    validateField(field);
  } catch {
    return;
  }
  if (
    ctx.spec.fields.some(
      (f) => f.id === id || f.label.toLowerCase() === label.toLowerCase(),
    )
  )
    return;
  return { op: { op: "addField", field }, quote };
}

export function workshopAssignment(
  ctx: Context,
  titles?: ReadonlyMap<string, string>,
): Draft | undefined {
  if (
    ctx.thread.length ||
    ctx.previousRequest ||
    ctx.sources.some((s) => !s.id)
  )
    return;
  const scope = selectParts(ctx, titles);
  if (!scope || scope.clauses.length > 5) return;
  // Partition only positively recognized incidental facts. Retain every other
  // clause and verify exactly one assignment before submitting it for review.
  const meaningful = scope.clauses.filter((s) => !background(s));
  if (!meaningful.length) return;
  const field =
    scope.delegated && scope.delegated !== "field"
      ? undefined
      : menuStatements(meaningful, ctx);
  const op =
    field?.op ??
    (meaningful.length === 1 ? scalar(meaningful[0], ctx) : undefined);
  if (!op) return;
  const target =
    op.op === "addField" ? "field" : op.op === "set" ? op.target : undefined;
  if (scope.delegated && scope.delegated !== target) return;
  const quote = field?.quote ?? meaningful[0];
  if (!scope.source.text.includes(quote)) return;
  return {
    kind: "proposal",
    interpretation:
      op.op === "addField"
        ? "Add the requested optional dropdown."
        : "Use the quoted workshop setting.",
    ops: [op],
    refs: [{ sourceId: scope.source.id, quote }],
  };
}
