// A selected document is only authoritative when the contributor actually
// delegates to it. Resolve a full title before interpreting the document.
import type { Output } from "./ai.ts";
import { currencyFacts } from "./named-ticket-rate.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Proposal = Extract<Output, { kind: "proposal" }>;
const sentences = (text: string) =>
  text
    .trim()
    .split(/(?<=[.!?;])\s+|\n+/)
    .filter(Boolean);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const terminalTitle = /^(?:withdrawn|superseded|obsolete|retired|archived)\b/i;
const retired =
  /\b(?:withdrawn|superseded|obsolete|retired|predates|mistake|canceled session|last term|earlier edition|older quotes|trace the revision)\b/i;

export function controllingSource(
  request: string,
  sources: readonly Source[],
  titles?: ReadonlyMap<string, string>,
) {
  const original = sources.find(
    (s) => s.id.startsWith("request-") && s.text === request,
  );
  if (!original || original.truncated) return;
  if (!titles) return original;
  const docs = sources.filter(
    (s) => s.id !== original.id && s.id !== "brief" && titles.get(s.id),
  );
  const order = docs
    .map((source) => ({ source, title: titles.get(source.id)! }))
    .sort((a, b) => b.title.length - a.title.length);
  // A reference to "Retired allocation" must never select the shorter title
  // "Allocation" whose name is embedded in that same literal.
  const mentioned = new Set<Source>();
  let remains = request;
  for (const { source, title } of order) {
    const name = new RegExp(
      "(?<![\\p{L}\\p{N}])" + escape(title) + "(?![\\p{L}\\p{N}])",
      "giu",
    );
    if (!name.test(remains)) continue;
    remains = remains.replace(name, " ");
    if (!terminalTitle.test(title)) mentioned.add(source);
  }
  if (!mentioned.size) return original;
  if (mentioned.size !== 1) return;
  const doc = [...mentioned][0];
  if (doc.truncated) return;
  const t = titles.get(doc.id)!;
  const active = sentences(request).some(
    (s) =>
      s.toLowerCase().includes(t.toLowerCase()) &&
      /\b(?:according to|from|recorded in|under|in|apply|use|update|follow|read|gives|governs|active record)\b/i.test(
        s,
      ) &&
      (!retired.test(s) ||
        /\b(?:active record is|for this workshop use only)\b/i.test(s)),
  );
  return active ? doc : original;
}

const uncertain =
  /\b(?:still (?:taking|awaiting|undecided)|haven['’]t (?:set|been told)|hasn['’]t told|(?:cannot|can['’]t) tell|do not know|no (?:different|replacement) (?:figure|name|number)|nobody offered another|never gives (?:it|the (?:key|id))|(?:ask|clarify|get) (?:them for |for |what |the |their )?(?:what the final|the exact total|the required id|an authorized limit|intended (?:overall expense|new title)|final public workshop name))\b/i;
const rejected =
  /\b(?:withdraw|withdrew|withdrawn|withdrawing|rejected|rescinded|cancelled|canceled|taken off the table)\b/i;
const settled =
  /\b(?:approved|confirmed|adopted|formally set|replaced with|now (?:our|the)|was set|signed forecast)\b/i;
const explicitReplacement =
  /\b(?:make|set|use|save|adopt) (?:the |our )?(?:one |new |ordinary |standing |regular |current )+(?:price|rate|capacity|budget|title|quota)\b/i;
function openDecision(text: string) {
  const parts = sentences(text);
  // Document titles can name the earlier decision. Test complete clauses,
  // allowing a later affirmative replacement to resolve an earlier withdrawal.
  return parts.some(
    (s, i) =>
      (uncertain.test(s) ||
        (rejected.test(s) &&
          !/\b(?:earlier|former|previous) (?:working entry|estimate|price|rate|forecast)\b/i.test(
            s,
          ))) &&
      !parts
        .slice(i + 1)
        .some(
          (p) =>
            (settled.test(p) || explicitReplacement.test(p)) &&
            !uncertain.test(p) &&
            !rejected.test(p),
        ),
  );
}

const capRole =
  /\b(?:capacity|cap|registration ceiling|headcount|attendance limit|booking limit|allowed count|licensed arrangement|inspection record|upper booking limit)\b/i;
const capAction =
  /\b(?:apply|fix|use|determine|please set|set|select|update|register|implement)\b/i;
const selectedCount =
  /(?<=[^\d]|^)(\d{1,4})\s+(?:(?:confirmed|approved|authorized|total)\s+)?(?:people|seats?|participants?|places?|attendees?)\b/i;
const capAward =
  /\b(?:final authorization|official (?:fire |safety )?clearance|(?:notice|permit|licen[cs]e) (?:licenses|allows|authorizes|permits)|(?:formally|officially) set (?:the |our )?(?:workshop )?capacity|(?:stamped|signed) (?:note|ruling|decision)\b[^.!?;]{0,55}\breplaces)\b/i;
const badAward =
  /\b(?:if|unless|might|pending|proposed|candidate|not yet|would|unconfirmed|refused|staff only|per hour|up to two|temporary|former|earlier|old (?:permit|licen[cs]e))\b/i;

export function signedCount(text: string) {
  const parts = sentences(text);
  const candidates = parts.flatMap((s, i) => {
    const award = capAward.exec(s);
    if (
      !award ||
      badAward.test(s) ||
      rejected.test(s) ||
      /\b(?:not|never|no)\b/i.test(s)
    )
      return [];
    const tail = s.slice(award.index);
    const match =
      selectedCount.exec(tail) ??
      /\b(?:headcount|capacity) (?:at|to|is|of) (\d{1,4})\b/i.exec(tail);
    if (
      !match ||
      [...tail.matchAll(/\b\d+\b/g)].length !== 1 ||
      /\b(?:except|provided|subject to|staff|volunteer|each hour|per (?:hour|day)|for the next|during|only on|weekdays?)\b/i.test(
        tail,
      )
    )
      return [];
    // A later open question, withdrawal, alternate count or outstanding
    // condition supersedes the alleged award. An earlier speculative limit
    // cannot undo a subsequent, independently signed standing decision.
    if (
      parts
        .slice(i + 1)
        .some(
          (line) =>
            /\b\d+\b/.test(line) ||
            badAward.test(line) ||
            rejected.test(line) ||
            uncertain.test(line),
        )
    )
      return [];
    return [{ value: Number(match[1]), quote: s }];
  });
  return candidates.length === 1 && candidates[0].value > 0
    ? candidates[0]
    : undefined;
}

export function licensedCapacity(
  request: string,
  sources: readonly Source[],
  titles?: ReadonlyMap<string, string>,
): Proposal | undefined {
  const doc = controllingSource(request, sources, titles);
  if (!doc || !capRole.test(request) || !capAction.test(request)) return;
  // A literal headcount can describe another room, a subgroup, a funder’s
  // condition, or an example. Each needs a different setting or follow-up.
  if (
    /\b(?:another|other|next|previous) (?:workshop|session|event)|\b(?:for (?:staff|members|volunteers|children|sponsors|students) only|temporary|staff-only|per group|per hour|as an example|example only|but not this workshop)\b/i.test(
      doc.text,
    )
  )
    return;
  if (
    !/\b(?:capacity|layout|arrangement|headcount|seating|attendance|workshop-wide maximum|confirmed seats|participants total)\b/i.test(
      doc.text,
    )
  )
    return;
  if (
    !/\b(?:set|fix|update|adopt|apply|register up to|use (?:that|the) (?:confirmed|approved|licensed))\b/i.test(
      request + " " + doc.text,
    )
  )
    return;
  if (
    /\b(?:also|and then) (?:add|change|increase|reduce|set|rename|remove|update|publish|pay)\b/i.test(
      request,
    )
  )
    return;
  const proof = signedCount(doc.text);
  if (!proof || openDecision(doc.text)) return;
  // Only delegation to the adjudicated record may lift an old interval;
  // never synthesize a numeric edit from an unresolved branch or comparison.
  if (
    doc.text === request &&
    !/\b(?:please set|set that cap|update (?:the |our )?(?:workshop )?(?:capacity|registration ceiling)|use (?:the |that )?(?:confirmed|approved|licensed) (?:headcount|limit|capacity))\b/i.test(
      request,
    )
  )
    return;
  if (
    /\b(?:instead of (?:setting|updating)|what if|only if|do not (?:set|use|change)|without changing|compare|simulat\w*)\b/i.test(
      request,
    )
  )
    return;
  return {
    kind: "proposal",
    interpretation: "Use the issued workshop capacity of " + proof.value + ".",
    ops: [{ op: "set", target: "capacity", value: proof.value }],
    refs: [{ sourceId: doc.id, quote: proof.quote }],
  };
}

const question = (text: string): Output => ({
  kind: "clarification",
  question: text,
  choices: [],
});
const standalone = (text: string, value: string) =>
  new RegExp(
    "(?<![\\p{L}\\p{N}_])" + escape(value) + "(?![\\p{L}\\p{N}_])",
    "u",
  ).test(text);
const units = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const tens = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];
function spoken(n: number): string {
  if (n < 20) return units[n];
  if (n < 100)
    return tens[Math.floor(n / 10)] + (n % 10 ? " " + units[n % 10] : "");
  if (n < 1000)
    return (
      units[Math.floor(n / 100)] +
      " hundred" +
      (n % 100 ? " " + spoken(n % 100) : "")
    );
  return (
    spoken(Math.floor(n / 1000)) +
    " thousand" +
    (n % 1000 ? " " + spoken(n % 1000) : "")
  );
}
function supportsMoney(text: string, cents: number) {
  // Interpret all printed minor units together, including a comma separator.
  const complete = text.replace(
    /(\b\d+ (?:US )?dollars?),\s*(\d{1,2} cents?\b)/gi,
    "$1 and $2",
  );
  if (currencyFacts(complete).some((f) => f.cents === cents)) return true;
  const dollar = Math.floor(cents / 100),
    cent = cents % 100;
  const form =
    spoken(dollar) +
    " dollars?" +
    (cent ? "(?: and)? " + spoken(cent) + " cents?" : "");
  const normalized = text
    .replaceAll("-", " ")
    .replace(/hundred and /gi, "hundred ");
  const tokens = [
    ...units,
    ...tens.filter(Boolean),
    "hundred",
    "thousand",
    "million",
    "billion",
    "minus",
    "negative",
  ];
  const numericLeft = new RegExp(
    "\\b(?:" + tokens.join("|") + ") (?:and )?$",
    "i",
  );
  const extraRight =
    /^(?:,? (?:and |plus )?)?(?:\d|[a-z-]+(?: [a-z-]+){0,3} cents?\b)|^ (?:million|billion|percent)\b/i;
  return [
    ...normalized.matchAll(new RegExp("(?<![a-z])" + form + "(?![a-z])", "gi")),
  ].some(
    (m) =>
      !numericLeft.test(normalized.slice(0, m.index)) &&
      !extraRight.test(normalized.slice(m.index + m[0].length)),
  );
}
export function reviewDelegated(
  request: string,
  output: Proposal,
  source: Source,
): Output {
  const delegated = source.text !== request;
  const text = source.text;
  if (
    (delegated ||
      /\b(?:ask for|ask me for) (?:the |our )?(?:required|exact) (?:id|key)\b/i.test(
        request,
      )) &&
    openDecision(text)
  )
    return question(
      "Which final workshop setting and value were authorized? Please identify a passage that records the decision.",
    );
  if (!delegated) return output;
  const quotes = output.refs
    .filter((r) => r.sourceId === source.id)
    .map((r) => r.quote);
  const op = output.ops.length === 1 ? output.ops[0] : undefined;
  if (!op) return output;
  if (op.op === "addField") {
    const explicit =
      /\b(?:question|field|label) ([\p{L}][\p{L} -]{0,60}),\s*(?:storage )?key\s+([a-z][\w-]*)\b/u.exec(
        text,
      );
    if (
      !explicit ||
      (op.field.id === explicit[2] && op.field.label === explicit[1])
    )
      return output;
    if (
      !op.field.options.every((option) => text.includes(option)) ||
      !text.includes(op.field.options.join(", ")) ||
      !/\boptional\b/i.test(text)
    )
      return question(
        "Which field key, label and ordered options should the workshop save?",
      );
    return {
      ...output,
      ops: [
        { ...op, field: { ...op.field, id: explicit[2], label: explicit[1] } },
      ],
      refs: [
        {
          sourceId: source.id,
          quote: sentences(text).find((s) => s.includes(explicit[0]))!,
        },
        ...output.refs,
      ].slice(0, 4),
    };
  }
  if (op.target === "title") {
    if (quotes.some((q) => q.includes(op.value as string))) return output;
    return question(
      "What exact workshop title appears in the approved passage?",
    );
  }
  const value = op.value as number;
  const money = op.target === "priceCents" || op.target === "expenseCents";
  const holds = (s: string) =>
    money ? supportsMoney(s, value) : standalone(s, String(value));
  if (quotes.some(holds)) return output;
  // A model-selected value does not authorize linking it to an arbitrary
  // passage. Only a complete scalar assigned the *same workshop role* can
  // supply a missing evidence link. Otherwise keep the question open.
  const role =
    op.target === "expenseCents"
      ? /\b(?:total expense|complete signed forecast|one planned expense|full expense|whole[- ]event cost)\b/i
      : op.target === "freePlaces"
        ? /\b(?:total complimentary pool|total (?:free|complimentary) (?:places|seats)|free allocation)\b/i
        : undefined;
  const facts = role
    ? sentences(text).filter(
        (s) =>
          role.test(s) &&
          holds(s) &&
          !uncertain.test(s) &&
          !rejected.test(s) &&
          !/\b(?:if|unless|might|may|former|old|earlier|only a part)\b/i.test(
            s,
          ),
      )
    : [];
  if (facts.length === 1)
    return { ...output, refs: [{ sourceId: source.id, quote: facts[0] }] };
  return question(
    "Please identify the passage in the selected record that gives the complete value for this workshop setting.",
  );
}
