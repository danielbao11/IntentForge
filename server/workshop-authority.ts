import type { freezeContext, Output } from "./ai.ts";
import { humanPriceChoices } from "../packages/semantic-engine/human-price.ts";

type Context = ReturnType<typeof freezeContext>;
type Draft = Extract<Output, { kind: "proposal" }>;
type Refusal = Exclude<Output, Draft>;
type Source = Context["sources"][number];
const fragments = (s: string) =>
  s
    .split(/(?<=[.!?])\s+|[;\r\n]+/u)
    .map((t) => t.trim())
    .filter(Boolean);
const outside = (s: string) =>
  s.replace(/[“"][^”"\n]*[”"]/gu, "the quoted value").replaceAll("’", "'");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const noTitle: Refusal = {
  kind: "unsupported",
  reason:
    "That wording belongs to a different destination. Changing this workshop’s registration title would exceed the requested edit.",
};
const whichTitle: Refusal = {
  kind: "clarification",
  question:
    "Which title has been chosen for this workshop’s registration page? Please identify the source of that choice.",
  choices: [],
};
const personalFare: Refusal = {
  kind: "unsupported",
  reason:
    "The cited amount is specific to a booking. A workshop price change would alter the quote for every new paid registration.",
};
const workshop =
  /\b(?:workshop|class|session|event|registration(?:\s+(?:page|form|heading))?|sign[- ]?up|booking (?:form|page)|public listing)\b/i;
const title =
  /\b(?:name|called|titled|listed (?:publicly )?as|titled|title|heading|rename|renamed|retitle|retitled|listed as|call|named|lettering)\b/i;
const negativeRename =
  /\b(?:(?:do|does|did|must|should|will) not|don't|doesn't|didn't|won't|never|without)\s+(?:re-?nam(?:e|ing)|retitl(?:e|ing)|chang(?:e|ing) (?:the |its |our |this )?(?:public |registration )?(?:name|title)(?: of)?)\s+(?:the |our |this |that )?(?:[\p{L}-]+ ){0,2}(?:workshop|session|class|event)\b|\b(?:keep|leave|retain) (?:the |our |this )?(?:workshop|class|event)(?:'s)? (?:public |registration )?(?:title|name) (?:as is|unchanged|alone|intact)\b/iu;
const administrative =
  /\b(?:is|are|was|were|shows?|lists?|details?|contains?|describes?|records?)\b[^.!?;]{0,65}\b(?:cover sheet|attachment|enclosure|inventory|stock list|ledger|funding application|reference file|supporting document|recording)\b/i;
const externalAction =
  /\b(?:engrave|embroider|stamp|inscribe|paint|etch|publish|submit|email|send|file|upload|print|rename|retitle|label)\b/i;
const externalObject =
  /\b(?:album|podcast|handle|handles|tool|tools|merchandise|catalog|brochure|certificate|grant portal|grant application|letterhead|signboard|sleeve|book cover|record jacket|catalogue|photograph|asset library|poster|equipment|recording|storage file|supplier invoice)\b/i;
const unsettled =
  /\b(?:neither|none)\b[^.!?;]{0,65}\b(?:signed off|selected|approved|chosen|settled|decided|confirmed|official|adopted)|\b(?:not|never|haven't|hasn't|didn't|no one has|nobody has)\s+(?:yet )?(?:been )?(?:selected|chosen|approved|settled|decided|confirmed|signed off)|\b(?:undecided|unsettled|not yet final|still open|still (?:considering|choosing|deciding))\b/i;
const adopted =
  /\b(?:approved|adopted|agreed|signed off|selected|finally chose|confirmed|settled|final|official|chose|use|set|rename|retitle)\b/i;
const candidates =
  /\b(?:headings|candidates|alternatives|titles|names|options|shortlist|either|versus)\b/i;
function namedDirective(
  request: string,
  sources: readonly Source[],
  titles?: ReadonlyMap<string, string>,
) {
  if (!titles) return [];
  const selected = new Set<Source>();
  for (const raw of fragments(request)) {
    const line = outside(raw);
    if (
      !/^(?:(?:please|could you|would you|can you) )?(?:apply|follow|read|use|adopt|take|refer to|carry out|check|work from|update|set|look in)\b/iu.test(
        line,
      )
    )
      continue;
    const found = sources.filter(
      (s) =>
        !s.truncated &&
        s.id !== "brief" &&
        !s.id.startsWith("request-") &&
        !!titles.get(s.id) &&
        new RegExp(
          "(?<![\\p{L}\\p{N}])" + esc(titles.get(s.id)!) + "(?![\\p{L}\\p{N}])",
          "iu",
        ).test(line),
    );
    if (found.length === 1) selected.add(found[0]);
  }
  return [...selected];
}
function asProposalTarget(text: string, value: string) {
  // Remove the actual name before classifying its surroundings: a title such as
  // "Don't Rename the Workshop" is data, and cannot veto its own assignment.
  return outside(text.replaceAll(value, "the quoted value"));
}
function roomTitleTarget(line: string) {
  // The receiving object can be named before or after the value. Mask quoted
  // values first so their incidental words cannot supply destination authority.
  return (
    workshop.test(line) &&
    (title.test(line) ||
      /\b(?:show|display|put|appear|replace|listed|use)\b.{0,70}\b(?:booking|registration|signup) (?:form|page|header|heading|screen)\b|\b(?:booking|registration|workshop|signup) form (?:should|will|must) (?:show|display)\b/i.test(
        line,
      )) &&
    !negativeRename.test(line) &&
    !unsettled.test(line)
  );
}
function externalReceiver(text: string) {
  const [receiver] = text.split(
    /\b(?:from|as printed in|as printed on|according to|as listed in)\b/i,
  );
  const physical =
    /\b(?:engrave|embroider|inscribe|etch|carve|emboss|stitch)\b.{0,100}\b(?:into|onto|on|in|across|along|inside|outside)\b/i.test(
      receiver,
    );
  if (physical) return true;
  if (!externalAction.test(receiver) || !externalObject.test(receiver))
    return false;
  return !/\b(?:re-?name|retitle|name|call) (?:the|our|this) (?:workshop|class|session) (?:after|for|to|as|the quoted value)|\bas (?:the|our|this) (?:workshop|class|registration)(?:'s)? (?:official |new |display )?(?:title|heading|name)/i.test(
    receiver,
  );
}
function activeTitle(text: string, value: string) {
  const line = asProposalTarget(text, value);
  return (
    text.includes(value) &&
    roomTitleTarget(line) &&
    !externalReceiver(line) &&
    !candidates.test(line)
  );
}
// “Still open” also describes ordinary opening hours. A complete clock-time
// predicate with an explicit non-decision subject is not a pending title vote.
// Keep the original veto for pronouns, decisions, mixed statements and cases
// where the remaining words do not establish what opens or when.
const clockHour = String.raw`(?:[0-2]?\d(?::[0-5]\d)?(?:\s*[ap]\.?m\.?)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight)`;
const ordinaryOpening = new RegExp(
  String.raw`^\s*((?:the|our|both|these|those) [a-z][a-z '-]{0,55}?) (?:are |is |will |will be )?still opens? (?:at|from|until|by) ${clockHour}(?: (?:today|tomorrow|as usual|each day|in the (?:morning|afternoon|evening)))?[.!]?\s*$`,
  "i",
);
function isTitleUncertainty(line: string, scopeSubject: boolean) {
  if (!unsettled.test(line)) return false;
  if (!scopeSubject) return true;
  const opens = ordinaryOpening.exec(line);
  if (!opens) return true;
  const subject = opens[1];
  return (
    title.test(subject) ||
    candidates.test(subject) ||
    /\b(?:it|they|decision|selection|question|matter|discussion|debate|vote|choice|naming|poll|ballot|review|proposal|issue)\b/i.test(
      subject,
    )
  );
}
function titleRefusal(
  ctx: Context,
  p: Draft,
  value: string,
  selected: Source[],
  titles: ReadonlyMap<string, string> | undefined,
  scopeUncertaintySubject: boolean,
): Refusal | undefined {
  const cited = ctx.sources.filter((s) =>
    p.refs.some(
      (r) =>
        r.sourceId === s.id &&
        s.text.includes(r.quote) &&
        r.quote.includes(value),
    ),
  );
  if (!cited.length) return whichTitle;
  const sources = [...new Set([...cited, ...selected])];
  const facts = [ctx.request, ...sources.map((s) => s.text)];
  const lines = facts.flatMap(fragments);
  // An explicit instruction to leave the local name alone takes precedence over
  // a quote carved on an object or published for another activity.
  if (lines.some((s) => negativeRename.test(asProposalTarget(s, value))))
    return noTitle;
  for (const text of facts) {
    const parts = fragments(text);
    const pending = parts.findLastIndex((s) =>
      isTitleUncertainty(asProposalTarget(s, value), scopeUncertaintySubject),
    );
    if (pending < 0) continue;
    const options = parts.some((s) => {
      const vals = [...s.matchAll(/“([^”]+)”|"([^"]+)"/gu)];
      return vals.length > 1 && (candidates.test(s) || s.includes(value));
    });
    if (options || (title.test(text) && workshop.test(text))) {
      const final = parts.findLastIndex(
        (s) =>
          activeTitle(s, value) && adopted.test(asProposalTarget(s, value)),
      );
      if (final <= pending) return whichTitle;
    }
  }
  // Explicitly choosing a different finalist never authorizes the other one.
  // The newest settled selection in the governing text supersedes an older list.
  for (const text of facts) {
    const parts = fragments(text);
    const choice = parts.findIndex(
      (line) =>
        candidates.test(outside(line)) &&
        line.includes(value) &&
        [...line.matchAll(/“([^”]+)”|"([^"]+)"/gu)].length > 1,
    );
    if (choice < 0) continue;
    const later = parts
      .slice(choice + 1)
      .filter(
        (s) =>
          adopted.test(outside(s)) &&
          !unsettled.test(outside(s)) &&
          !negativeRename.test(outside(s)),
      );
    const settled = later.findLast(
      (s) => [...s.matchAll(/“([^”]+)”|"([^"]+)"/gu)].length === 1,
    );
    if (settled && !settled.includes(value)) return whichTitle;
  }
  const supporting = p.refs
    .filter(
      (r) =>
        r.quote.includes(value) &&
        cited.some((s) => s.id === r.sourceId && s.text.includes(r.quote)),
    )
    .map((r) => r.quote);
  const localAssignment = lines.some((s) => activeTitle(s, value));
  const directsHere = lines.some((s) => {
    const l = asProposalTarget(s, value);
    const publicChange =
      /\b(?:the |our |its )(?:new |official |public |display |approved )+(?:title|name|heading) (?:becomes|is now|to that|in place of|should be)|\b(?:set|replace|update|use|adopt)\b[^.!?;]{0,75}\b(?:as|the) (?:our |the )?(?:new |official |public |display )+(?:title|name|heading)\b/i.test(
        l,
      ) && !externalObject.test(l);
    return (
      (roomTitleTarget(l) || publicChange) &&
      !externalReceiver(l) &&
      !candidates.test(l) &&
      !/^\s*(?:earlier|last year|formerly|prior|in the past)/i.test(l)
    );
  });
  const certifiedValue = cited.some((source) =>
    fragments(source.text).some((s) => {
      const l = asProposalTarget(s, value);
      return (
        s.includes(value) &&
        !unsettled.test(l) &&
        !candidates.test(l) &&
        !administrative.test(l) &&
        !externalReceiver(l) &&
        (title.test(l) ||
          /\b(?:approved|selected|chosen|picked|signed|adopted|vote|winner|decision|released|words|wording|spelling|headed|reads|calls it|replacement)\b/i.test(
            l,
          ))
      );
    }),
  );
  const applied = localAssignment || (directsHere && certifiedValue);
  if (
    !applied &&
    supporting.some((s) => {
      const x = asProposalTarget(s, value);
      return externalReceiver(x);
    })
  )
    return noTitle;
  // If the provider copied a document's *name*, a bibliographic mention is not
  // evidence that the same words have been adopted as the local workshop title.
  const documentName = ctx.sources.some(
    (s) =>
      !s.id.startsWith("request-") &&
      titles?.get(s.id)?.toLocaleLowerCase() === value.toLocaleLowerCase(),
  );
  if (
    documentName &&
    !applied &&
    supporting.some(
      (s) =>
        administrative.test(asProposalTarget(s, value)) ||
        s.trim().replace(/[.?!]$/u, "") === value,
    )
  ) {
    if (
      selected.some(
        (s) => externalAction.test(s.text) && externalObject.test(s.text),
      )
    )
      return noTitle;
    return whichTitle;
  }
  if (
    selected.length === 1 &&
    !cited.some((s) => s.id === selected[0].id) &&
    !applied &&
    supporting.some((s) => administrative.test(asProposalTarget(s, value)))
  )
    return noTitle;
  if (selected.length === 1 && !cited.some((s) => s.id === selected[0].id)) {
    const directAssignment = supporting.some((s) =>
      fragments(ctx.request).some(
        (line) => line.includes(s) && activeTitle(line, value),
      ),
    );
    if (!directAssignment) return whichTitle;
  }
  if (!applied) return whichTitle;
}
const singledBooking =
  /\b(?:(?:their|his|her|my|your|its|this person's|that person's)\s+(?:one |single |existing |individual |specific |own )|(?:this|that) (?:one|single|particular) |(?:just |only )?(?:one|a single) named |[\p{Lu}][\p{L}-]+'s\s+(?:one |own |single |existing |particular ))(?:[\p{L}-]+\s+){0,3}(?:booking|reservation|registration|ticket|seat|place)\b/u;
const allOthers =
  /\b(?:every(?:one|body) else|all other|the other (?:attendees|participants)|everyone who follows)\b.{0,80}\b(?:stay(?:s)? put|remain(?:s)?|keep|keeps|unchanged|same|leave|as is)\b/i;
const rateCommand =
  /\b(?:quote|charge|give|offer|honou?r|adjust|apply|set|price|sell|change|reduce|increase|assign|amend)\b/i;
const negated =
  /^(?:unlike|ignore|previously|for comparison|without|do not|don't|never|leave|keep|preserve|retain|do not change|they used to|earlier)\b/i;
function priceRefusal(
  ctx: Context,
  p: Draft,
  cents: number,
  selected: Source[],
): Refusal | undefined {
  const candidates = new Set([
    ctx.request,
    ...ctx.sources
      .filter(
        (s) => selected.includes(s) || p.refs.some((r) => r.sourceId === s.id),
      )
      .map((s) => s.text),
  ]);
  for (const text of candidates) {
    const units = humanPriceChoices(text).filter((o) => o.cents === cents);
    for (const fact of units) {
      const s = outside(fact.quote);
      if (negated.test(s.trim()) || !rateCommand.test(s)) continue;
      // The actor's own reservation is a different data object from the rate.
      const distributed =
        /\b(?:each|every|any|all) (?:new |paid |paying |future )?(?:participant|attendee|registrant|person|customer|visitor)s?\b/i.test(
          s,
        );
      if (
        !distributed &&
        singledBooking.test(s) &&
        (allOthers.test(outside(text)) ||
          /\b(?:to|for|on|against|charge|adjust)\b/i.test(s))
      )
        return personalFare;
      const limitedPeriod =
        /\b(?:just|only|solely|exclusively) (?:on|during|for|at) (?:the |this |that )?(?:[a-z-]+ ){0,4}(?:session|sitting|shift|evening|morning|afternoon|weekend)\b|\bfor (?:this |that |the )?(?:first |morning |afternoon |evening |weekend |weekday )?(?:session|sitting|shift) (?:only|alone)\b/i;
      if (limitedPeriod.test(s)) return personalFare;
      const individual =
        /\b(?:quote|charge|offer)\s+(?:USD\s+|\$|\d).{0,28}?\s+(?:to|for)\s+([\p{Lu}][\p{L}-]+)\b/u.test(
          s,
        );
      if (
        individual &&
        !distributed &&
        (allOthers.test(outside(text)) ||
          /\b(?:on|for|against) (?:their|her|his|this|that) (?:[\p{L}-]+ ){0,3}(?:reservation|ticket|booking)\b/iu.test(
            s,
          ))
      )
        return personalFare;
    }
  }
}
export function workshopAuthority(
  ctx: Context,
  p: Draft,
  titles?: ReadonlyMap<string, string>,
  scopeUncertaintySubject = false,
): Refusal | undefined {
  const selected = namedDirective(ctx.request, ctx.sources, titles);
  for (const op of p.ops) {
    if (op.op !== "set") continue;
    if (op.target === "title" && typeof op.value === "string") {
      const r = titleRefusal(
        ctx,
        p,
        op.value,
        selected,
        titles,
        scopeUncertaintySubject,
      );
      if (r) return r;
    }
    if (op.target === "priceCents" && typeof op.value === "number") {
      const r = priceRefusal(ctx, p, op.value, selected);
      if (r) return r;
    }
  }
}
