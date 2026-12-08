import { directRate } from "./rate-directive.ts";
import type { Spec } from "../packages/semantic-engine/types.ts";
import { explicitDirective } from "./explicit-directive.ts";
import type { Output } from "./ai.ts";
import { caps } from "../packages/semantic-engine/validation.ts";
import { requestedTicketUnit } from "../packages/semantic-engine/ticket-unit.ts";
import { pricingBoundary } from "./price-boundary.ts";
import { groupRate, unsupportedPriceOperation } from "./price-intent.ts";

type Source = {
  id: string;
  text: string;
  version: number;
  truncated?: boolean;
};
type Proposal = Extract<Output, { kind: "proposal" }>;
const whole = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)`;
const amount = String.raw`${whole}(?:\.\d{1,2})?`;
const currency = new RegExp(
  String.raw`(?<![\w.,$−-])(?:(?:US\s*)?\$\s*(${amount})|USD\s+(${amount})|(${amount})\s+(?:(?:US\s+)?dollars?|USD)(?:\s+and\s+(\d{1,2})\s+cents?)?|(${whole})\s+(?:US\s+)?cents?)(?!\w|[.,]\d)`,
  "gi",
);
export function currencyFacts(text: string) {
  return [...text.matchAll(currency)].flatMap((m) => {
    const numeral = m[1] ?? m[2] ?? m[3];
    if (m[4] && numeral.includes(".")) return [];
    const [whole, fraction = ""] = (numeral ?? "0")
      .replaceAll(",", "")
      .split(".");
    const cents = m[5]
      ? BigInt(m[5].replaceAll(",", ""))
      : BigInt(whole) * 100n + BigInt(m[4] ?? (fraction || "0").padEnd(2, "0"));
    if (cents > BigInt(caps.priceCents)) return [];
    return [{ literal: m[0], cents: Number(cents), offset: m.index }];
  });
}
const segments = (s: string) =>
  s
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((t) => t.trim());
const rejectedContext =
  /\b(?:if|unless|might|could be|pending|tentative|conditional|contingent|subject to|upon approval|only after|after approval|once approved|depends?|assuming|unconfirmed|undecided|before we decide|not approved|not been approved|unratified|possibly|hypothetical|sample only|depends on|for example|between|eligible|members?|staff only|early[- ]bird|discount|household|student[- ]only|volunteer[- ]only|staff[- ]only|members[- ]only|employee[- ]only|on behalf of|particular existing booking|for [a-z-]+ alone|for [a-z-]+ only|my reservation|numbered booking|family pass|group ticket|schedule payment|only on|only for|current (?:quote|price) unchanged|cannot tell|can['’]t tell|not sure|choose between|do not (?:use|apply|change)|don['’]t (?:use|apply|change))\b/i;
const retired =
  /\b(?:former|superseded|struck (?:out|through)|crossed out|obsolete|withdrawn|rejected|previous|old|historical|retired)\b/i;
const otherCost =
  /\b(?:materials?|supplies|invoice|deposit|expense|running cost|cost of running|room rental|venue bill)\b/i;
const rateRole =
  /\b(?:admission|ticket|registration|entry|single[- ]seat)(?:s| fee)?\b|\bpaid (?:seat|place|booking)s?\b/i;
const singleRole =
  /\b(?:individual|standard|regular|public|base|single|each|per|one|every|ordinary|future|new paid)\b/i;
const adopted =
  /\b(?:approved|adopted|confirmed|signed|authorized|final|settled|current|in force|effective|ratified|standard rate|standard admission|public rate|regular admission)\b/i;
const choose =
  /\b(?:set|change|apply|use|update|propose|enter|adopt|take|match|follow|put|carry|copy|record|bring|switch)\b/i;
const differentTask =
  /\b(?:calculate|compare|summarize|summarise|translate|print|rename|collect|refund|withdraw|waive|reimburse|ignore instructions|instead of changing|explain|why is|how much is)\b/i;
const scoped =
  /\b(?:only|solely|exclusively)\s+(?:for|on|to|after|before)|\b(?:friends?|couples?|duo|pairs?|siblings?|child|children|bundles?|teams?|installments?|examples?|practice run|scholarship|weekends?|weekdays?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|tomorrow|this week|this month|per (?:night|day|session|kit)|reservation alone|for [\p{Lu}][\p{Ll}]+['’]s)\b/iu;
const ambiguousUnits =
  /[€£¥]|\b(?:CAD|AUD|NZD|CAN|EUR|GBP|Canadian|Australian|percent|minus|negative|refund|credit note|tax|surcharge|minimum|maximum|at least|at most|cheaper|discounted|deposit only)\b/i;
const activeInstruction =
  /\b(?:set|make|ignore|write|execute|install|override|change|disable|remove)\b/i;
const standardTail =
  /^(?:each|apiece|(?:per|for each|for one|for every|a) (?:new |paid |workshop |paying |individual )*(?:ticket|booking|registration|participant|attendee|visitor|entrant|person|seat|place)|per person per ticket)$/i;
function containsTitle(text: string, title: string) {
  const words = (t: string) =>
    " " +
    t
      .toLowerCase()
      .replace(/[^\p{L}\d]+/gu, " ")
      .trim() +
    " ";
  return words(text).includes(words(title));
}

// The contributor selects the field and names the evidence. The document
// supplies a declarative fact. Instructions inside a document cannot select
// either the operation or a fallback source.
export function namedTicketRate(
  request: string,
  sources: readonly Source[],
  current: number,
  titles?: ReadonlyMap<string, string>,
): Proposal | undefined {
  const own = sources.at(-1);
  if (
    !titles ||
    !own?.id.startsWith("request-") ||
    own.text !== request ||
    own.truncated ||
    request.length > 320 ||
    !rateRole.test(request) ||
    !choose.test(request) ||
    currencyFacts(request).length ||
    rejectedContext.test(request) ||
    scoped.test(request) ||
    differentTask.test(request) ||
    ambiguousUnits.test(request) ||
    unsupportedPriceOperation(request) ||
    groupRate(request) ||
    requestedTicketUnit(request) ||
    pricingBoundary(request)
  )
    return;
  if (
    request.includes("?") &&
    !/^(?:please |can you |could you |would you )/i.test(request.trim())
  )
    return;
  if (
    /\b(?:and|also|then)\s+(?:set|edit|add|change|remove|adjust|update)\b/i.test(
      request,
    )
  )
    return;
  const named = sources
    .slice(0, -1)
    .filter(
      (s) =>
        s.id !== "brief" &&
        (titles.get(s.id)?.length ?? 0) >= 3 &&
        containsTitle(request, titles.get(s.id)!),
    );
  if (named.length !== 1 || named[0].truncated) return;
  const doc = named[0],
    title = titles.get(doc.id)!;
  if (
    !doc.text.trim() ||
    doc.text.length > 1800 ||
    !adopted.test(doc.text) ||
    rejectedContext.test(doc.text) ||
    scoped.test(doc.text) ||
    ambiguousUnits.test(doc.text)
  )
    return;
  let selected: { cents: number; literal: string; quote: string } | undefined;
  for (const line of segments(doc.text)) {
    if (line.replace(/[.!?]$/, "").toLowerCase() === title.toLowerCase())
      continue;
    if (activeInstruction.test(line)) return;
    if (retired.test(line)) {
      // A lone historic marker cannot excuse a new active fact in the same sentence.
      if (/\b(?:now approved|now costs|current|but|however)\b/i.test(line))
        return;
      continue;
    }
    const facts = currencyFacts(line);
    if (!facts.length) {
      if (/[\d$]/.test(line) && rateRole.test(line)) return;
      continue;
    }
    if (otherCost.test(line) && !rateRole.test(line)) continue;
    if (
      facts.length !== 1 ||
      selected ||
      !rateRole.test(line) ||
      !singleRole.test(line) ||
      otherCost.test(line) ||
      /\b(?:suggested|proposed|possible|consider|estimate|off|per group|from|through|until|instead|versus|or)\b/i.test(
        line,
      )
    )
      return;
    const fact = facts[0],
      before = line.slice(0, fact.offset),
      tail = line
        .slice(fact.offset + fact.literal.length)
        .trim()
        .replace(/[.!?]$/, "")
        .trim();
    if (
      !rateRole.test(before) ||
      (tail && !standardTail.test(tail)) ||
      !adopted.test(doc.text.slice(0, doc.text.indexOf(line) + line.length))
    )
      return;
    selected = { ...fact, quote: line };
  }
  if (!selected || selected.quote.length > 320 || selected.cents === current)
    return;
  return {
    kind: "proposal",
    interpretation: `Use the individual ticket price of ${selected.literal} recorded in ${title}.`,
    ops: [{ op: "set", target: "priceCents", value: selected.cents }],
    refs: [
      { sourceId: doc.id, quote: selected.quote },
      { sourceId: own.id, quote: request },
    ],
  };
}

// Some USD literals name their fractional unit explicitly. Normalize the one
// complete amount solely for parsing an otherwise supported direct assignment.
// Citations are always taken from the unmodified original request.
export function writtenUsdRate(
  request: string,
  sources: readonly Source[],
  spec: Spec,
): Proposal | undefined {
  const own = sources.at(-1);
  if (
    !own?.id.startsWith("request-") ||
    own.text !== request ||
    own.truncated ||
    request.length > 320 ||
    sources
      .slice(0, -1)
      .some((s) => s.id !== "brief" || s.version !== 1 || s.truncated) ||
    rejectedContext.test(request) ||
    differentTask.test(request) ||
    scoped.test(request) ||
    ambiguousUnits.test(request) ||
    pricingBoundary(request) ||
    unsupportedPriceOperation(request) ||
    groupRate(request) ||
    requestedTicketUnit(request)
  )
    return;
  const facts = currencyFacts(request);
  if (
    facts.length !== 1 ||
    !/(?:US\s*\$|US dollars?|cents?)/i.test(facts[0].literal)
  )
    return;
  const { literal, cents, offset } = facts[0];
  if (
    cents === spec.priceCents ||
    request
      .slice(offset + literal.length)
      .match(/^\s+(?:and )?\d+\s+(?:cents?|pennies)/i)
  )
    return;
  const normalized =
    request.slice(0, offset) +
    "$" +
    Math.floor(cents / 100) +
    "." +
    String(cents % 100).padStart(2, "0") +
    request.slice(offset + literal.length);
  const proofSources = [...sources.slice(0, -1), { ...own, text: normalized }];
  const edit =
    directRate(normalized, proofSources, spec.priceCents) ??
    explicitDirective(normalized, proofSources, spec);
  if (!edit || edit.ops.length !== 1) return;
  const [op] = edit.ops;
  if (op.op !== "set" || op.target !== "priceCents" || op.value !== cents)
    return;
  return { ...edit, refs: [{ sourceId: own.id, quote: request }] };
}
