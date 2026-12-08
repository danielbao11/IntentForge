import type { Spec } from "../packages/semantic-engine/types.ts";
import type { Output } from "./ai.ts";
import { readField } from "./explicit-dropdown-proof.ts";

type PinnedSource = { id: string; text: string; truncated?: boolean };
type Proposal = Extract<Output, { kind: "proposal" }>;
const add = /^(?:please )?(?:add|create|introduce|put|ask)\s/iu;
// A list continuation can qualify the field itself. Only these full sentence
// openings are consumed. The key, label and option texts retain their spelling.
const menu =
  /^(?:its menu should read|the (?:choices|options) are|list the (?:choices|options))\s+(.+)$/iu;
const optionalList =
  /^let (?:attendees|participants|applicants) leave it blank or choose one of\s+(.+)$/iu;
const order =
  /,?\s+(?:from first to last|(?:in|in exactly) (?:the (?:agreed|stated)|that|this) (?:order|sequence))[.!]?$/iu;
const risk =
  /[?{}<>$]|\b(?:if|unless|provided|temporary|pending|unconfirmed|hypothetical|suppose|imagine|example|test|demo|draft|mock|except|alternative|instead|sample|might|would|could|maybe|tentative|proposed|suggested|obsolete|withdrawn|postponed?|staff.only|not|never|no|without|do not|must|required|mandatory|waive|ignore|discard|delete|hide|reorder|when|whether|approve|permission|publish|send|invoice|external|survey|profile)\b/iu;
const instruction =
  /\b(?:add|create|insert|ask|record|change|charge|save|set|rename|plan to|drop[- ]?down|selector|question|field|choices?|options?|storage key|form|instead)\b/iu;
const contextVerb =
  /\b(?:prepares?|preparing|assembles?|receives?|organizes?|needs?|provides?|lays? out|lay out|hands? out|distributes?|uses?)\b/iu;

function normalizedDeclaration(statement: string, continuation?: string) {
  let declaration = statement.trim().replace(/[.!]$/, "");
  // Rewrite only a closed relation between the field's label, its key and form.
  const finish = continuation?.trim();
  const optional = finish && optionalList.exec(finish);
  if (optional) {
    const labelFirst =
      /^introduce (.+?) on (?:the |our )?(?:booking|registration) form, keyed ([A-Za-z][\w-]{0,47})$/iu.exec(
        declaration,
      );
    if (!labelFirst) return;
    declaration = `Add an optional dropdown labeled ${labelFirst[1]}, key ${labelFirst[2]}`;
  } else {
    const locative =
      /^put an optional dropdown (.+?) on registration under ([A-Za-z][\w-]{0,47})$/iu.exec(
        declaration,
      );
    if (locative)
      declaration = `Add an optional dropdown labeled ${locative[1]}, key ${locative[2]}`;
  }
  declaration = declaration
    .replace(/^(add|create) one optional\b/iu, "$1 an optional")
    .replace(/\bunder key\b/iu, "with key")
    .replace(/\boffering one selection from\b/iu, "offering")
    .replace(
      /\bas an optional single-select with key\b/iu,
      "as an optional single-select field with key",
    );
  if (finish) {
    const values = optional?.[1] ?? menu.exec(finish)?.[1];
    if (!values || !order.test(values)) return;
    declaration += ", listing " + values.replace(order, "");
  } else {
    declaration = declaration.replace(order, "");
  }
  return readField(declaration);
}

// The caller resolves the contributor's operative source and authorizes a change
// to the registration form. Every tested clause must come from that pinned source.
export function continuedDropdown(
  source: PinnedSource,
  effectiveClauses: readonly string[],
  spec: Spec,
): Proposal | undefined {
  if (
    source.truncated ||
    effectiveClauses.length < 1 ||
    effectiveClauses.length > 5 ||
    spec.fields.length >= 12
  )
    return;
  if (
    effectiveClauses.some(
      (c) => !c.trim() || !source.text.includes(c) || risk.test(c),
    )
  )
    return;
  const first = effectiveClauses.findIndex((c) => add.test(c));
  if (first < 0 || effectiveClauses.length - first > 2) return;
  const before = effectiveClauses.slice(0, first);
  if (
    before.some(
      (c) =>
        !contextVerb.test(c) || instruction.test(c) || /[“”"'\d:]/u.test(c),
    )
  )
    return;
  const start = effectiveClauses[first];
  const final = effectiveClauses[first + 1];
  const field = normalizedDeclaration(start, final);
  if (
    !field ||
    spec.fields.some(
      (f) =>
        f.id === field.id ||
        f.label.toLowerCase() === field.label.toLowerCase(),
    )
  )
    return;
  const began = source.text.indexOf(start);
  if (source.text.indexOf(start, began + 1) >= 0) return;
  let quote = start;
  if (final) {
    const end = source.text.indexOf(final, began + start.length);
    if (end < 0 || source.text.slice(began + start.length, end).trim()) return;
    quote = source.text.slice(began, end + final.length);
  }
  if (
    quote.length > 240 ||
    ![field.id, field.label, ...field.options].every((t) => quote.includes(t))
  )
    return;
  return {
    kind: "proposal",
    interpretation: "Add an optional dropdown for " + field.label + ".",
    ops: [{ op: "addField", field }],
    refs: [{ sourceId: source.id, quote }],
  };
}
