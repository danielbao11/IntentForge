import type { Output } from "./ai.ts";

type Proposal = Extract<Output, { kind: "proposal" }>;
type Source = { id: string; text: string };

const clauses = (text: string) => text.trim().split(/(?<=[.!?;])\s+|\n+/);
const ask = (question: string): Output => ({
  kind: "clarification",
  question,
  choices: [],
});
const decline = (reason: string): Output => ({ kind: "unsupported", reason });
const moneyRoles = [
  /\b(?:admission|tickets?|entrance|entry fee)\b/i,
  /\b(?:kit|supplies|materials|equipment|deposit|donation)\b/i,
];
const openRole =
  /\b(?:might (?:be|mean|cover)|could (?:be|mean|cover)|unclear whether|not sure whether|haven['’]t decided whether)\b/i;
const adoptedPrice =
  /\b(?:approved|settled|confirmed|adopted|set|use)\b[^!?;]*\b(?:standing|ordinary|standard|regular|future|individual)\b[^!?;]*\b(?:price|charge|fee|rate|admission|ticket)\b/i;
const authoredField =
  /^(?:please )?(?:add|create) (?:an? )?optional (?:field |question )?([\p{L}][\p{L}\d '-]{0,46}),\s*(?:storage |field )?(?:key|id) ([a-z][a-z\d_-]{0,46}),\s*as (?:an? )?(?:single[- ]choice|select|drop[- ]?down) (?:menu|field|question) (?:ordered|with choices|with options) ([^.;!?]+)[.!]?$/iu;

export function selectedEditScope(
  output: Proposal,
  request: string,
  source: Source,
  sourceTitle?: string,
): Output {
  const parts = clauses(source.text);
  for (const op of output.ops) {
    if (op.op === "addField" && output.ops.length === 1) {
      const specs = parts
        .map((line) => ({ line, match: authoredField.exec(line) }))
        .filter((s) => s.match);
      if (specs.length !== 1) continue;
      const { line, match } = specs[0];
      const [, label, key, list] = match!;
      const names = list.split(/\s*,\s*(?:and\s+)?/);
      const cited = output.refs.some(
        (r) => r.sourceId === source.id && r.quote.includes(line),
      );
      if (
        !cited ||
        key !== key.toLowerCase() ||
        label !== op.field.label ||
        op.field.required ||
        JSON.stringify(names) !== JSON.stringify(op.field.options) ||
        /\b(?:if|unless|proposed|subject to|might|example only|instead|cancelled|withdrawn|do not add|don['’]t add)\b|\?/i.test(
          source.text,
        ) ||
        parts.some(
          (other) =>
            other !== line &&
            /\b(?:key|identifier|options|choices)\b/i.test(other),
        )
      )
        return ask(
          "Which storage key, label and ordered choices should this dropdown use?",
        );
      if (key !== op.field.id)
        return { ...output, ops: [{ ...op, field: { ...op.field, id: key } }] };
    }
    if (op.op !== "set") continue;
    if (op.target === "title") {
      const changesAsset = parts.some((p) =>
        /^(?:please )?(?:rename|retitle|relabel) (?:the |our |their |this )?(?:[\p{L} '-]{1,40}(?:'s|’s) )?(?:cover |publicity |promo(?:tional)? )?(?:photograph|image|photo|asset|video|file)\b(?! (?:workshop|class|event|session)\b)/iu.test(
          p,
        ),
      );
      if (changesAsset)
        return decline(
          "Renaming a media asset does not change the workshop title.",
        );
      if (
        source.text !== request &&
        sourceTitle &&
        op.value === sourceTitle &&
        output.refs.every(
          (r) =>
            r.sourceId === source.id &&
            r.quote.replace(/[.!]$/, "").trim() === sourceTitle,
        ) &&
        !/\b(?:rename|retitle|(?:title|name) (?:the |our |this )?workshop|(?:as|for) (?:the |our )?workshop(?:'s|’s)? (?:name|title))\b/i.test(
          request,
        )
      )
        return ask(
          "Which workshop setting should change? The cited text is the document's name.",
        );
    }
    if (op.target === "priceCents") {
      if (
        parts.some((p) =>
          /^(?:please )?(?:charge|bill|invoice|quote) (?:just|only) (?:the|this|that|one|our) (?:[\p{L}'-]+ ){0,3}(?:visitor|guest|attendee|person|booking|registrant|reservation)\b/iu.test(
            p,
          ),
        )
      )
        return decline(
          "This quote is for a particular booking. Changing the standing price would affect all future paid registrations.",
        );
      if (
        parts.some(
          (p, index) =>
            openRole.test(p) &&
            /\bor\b/i.test(p) &&
            moneyRoles.every((role) => role.test(p)) &&
            !parts
              .slice(index + 1)
              .some(
                (s) =>
                  adoptedPrice.test(s) &&
                  !openRole.test(s) &&
                  !/\?|\b(?:if|unless|not|might|only)\b/i.test(s),
              ),
        )
      )
        return ask(
          "Which amount is the approved ticket price for one future paid registration, separately from supplies or other charges?",
        );
    }
  }
  return output;
}
