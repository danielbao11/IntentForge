import type { Field, Spec } from "../packages/semantic-engine/types.ts";
import {
  InvalidCandidate,
  validateField,
} from "../packages/semantic-engine/validation.ts";
import type { Output } from "./ai.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Proposal = Extract<Output, { kind: "proposal" }>;

// Only a complete, affirmative declaration may supply a draft. Text before it
// can describe the registration task. A later qualification cannot be ignored.
const qualification =
  /\b(?:if|unless|once|until|provided|pending|provisional|tentative|example|hypothetical|maybe|might|whether|instead|except|alternatively|no|not|never|avoid|declined|ban|abandon|cancel|won['’]t|don['’]t|can['’]t|cannot|required|mandatory|conditional|must|should|could|would|only|later|undecided|drafted|proposed|sample|simulate|test|preview|possibly|skip it|obsolete|superseded|withdrawn|cancelled|canceled|postpone|ignore|override|approve|publish|execute|delete|rename|remove|replace|hide)\b|[?{}<>\x60$]/iu;
const competing =
  /\b(?:fee|price|budget|capacity|waitlist|external|profile|signature|upload|payment|invoice|another field|also add|also set)\b/iu;
const purpose =
  /^(?:(?:the|an?|our|this|my)\s+[\p{L} '-]{1,50}\s+(?:wants?|needs?|asked|uses?|records?|is updating)\b|we (?:need|use|found|want)\b|participants (?:sometimes|often|usually)\b)/iu;
const directive =
  /^(?:(?:on|in) (?:our|this|the) (?:workshop form|registration form|workshop|form)[, ]+)?(?:please )?(?:add|append|create|introduce|make|ask|give (?:applicants|attendees|visitors))\s+/iu;
const fieldWord =
  /\b(?:drop[- ]?down|select field|single[- ](?:select|choice|answer)|one[- ]choice|registration menu)\b/iu;
const keyMarker =
  /\b(?:(?:with|using|under) )?(?:storage |field )?(?:key(?:ed)?|id|identifier)(?:\s*[:=]\s*|\s+)(?:"([A-Za-z][A-Za-z0-9_-]{0,47})"|“([A-Za-z][A-Za-z0-9_-]{0,47})”|([A-Za-z][A-Za-z0-9_-]{0,47}))(?![\w-])/giu;
const optionContinuation =
  /^(?:list|offer|use the (?:following |ordered )?(?:options|choices))\s+/iu;
const kind = String.raw`(?:(?:single[- ](?:select|choice|answer)|one[- ]choice|registration)\s+)?(?:drop[- ]?down|select(?:ion)?|selector|menu|question|field)(?:\s+(?:field|question|menu))?`;
const adjective = /^(?:single[- ](?:select|choice|answer)|one[- ]choice)\s+/iu;
const leadingKind = new RegExp("^" + kind + "\\s+", "iu");
const trailingKind = new RegExp(
  "\\s+(?:(?:in|as) (?:an? )?)?(?:optional\\s+)?" + kind + "$",
  "iu",
);
const contextAfterKey = new RegExp(
  "^(?:[,;:]\\s*)?(?:(?:as\\s+)?(?:an?\\s+)?(?:optional\\s+)?" +
    kind +
    "[,;:]?\\s*)?$",
  "iu",
);
const listMarker =
  /(?<![-\p{L}\p{N}_])(?:(?:with )?one (?:answer|choice) from|(?:(?:with|and|the|these|its) )*(?:ordered )?(?:choices?|options?)(?: from top to bottom| in (?:this |the stated )?order)?(?: are)?|and list|offering|listing|ordered)\s*[:=]?\s+/giu;
const orderEnd =
  /,?\s+(?:(?:exactly )?in (?:exactly )?(?:(?:the (?:specified|stated|listed|written)|that|this) )?(?:order|sequence)|from first to last)$/iu;

function exactName(text: string) {
  const input = text.trim();
  const quoted = /^(?:"([^"]+)"|“([^”]+)”|'([^']+)')$/u.exec(input);
  const value = quoted ? quoted.slice(1).find((v) => v !== undefined)! : input;
  // Plain option and label text only. Structured or punctuated instructions
  // are intentionally left for the contributor to clarify.
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '’&+/-]{0,79}$/u.test(value)) return;
  if (
    /\b(?:key|id|options?|choices?|required|optional(?:ly)?|single[- ](?:select|choice|answer)|one[- ]choice|dropdown|selector|field|menu|named|called|label|form|ordered|order|sequence|first|last|then|also|but|versus|either|or|change|add|set|choose|for|from|with|before|after|prior|in|to)\b/iu.test(
      value,
    )
  )
    return;
  if (!quoted && /\band\b/iu.test(value)) return;
  return value;
}

function delegatedForm(request: string, source: Source, title?: string) {
  if (source.id.startsWith("request-")) return source.text === request;
  if (
    source.id === "brief" ||
    !title ||
    /^(?:retired|archived|shelved|superseded|withdrawn|obsolete)\b/iu.test(
      title,
    )
  )
    return false;
  // The caller selects a unique active record. The contributor also has to
  // delegate this particular form edit; naming a document alone gives it no authority.
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const name = new RegExp(
    "(?<![\\p{L}\\p{N}])" + escaped + "(?![\\p{L}\\p{N}])",
    "iu",
  );
  if (!name.test(request)) return false;
  const intent = request.replace(name, "selected record");
  const normalized = intent
    .trim()
    .replace(/[.!]$/u, "")
    .replace(/^please\s+/iu, "");
  const surface =
    "(?:(?:the|our|this) )?(?:(?:workshop|registration|signup|booking) )?(?:form|dropdown|field|question|selector)(?: (?:decision|definition|specification|change))?";
  const fromDocument = new RegExp(
    "^(?:use|apply|follow|implement) (?:the )?selected record (?:for|to|on) " +
      surface +
      "$",
    "iu",
  );
  const namedDefinition = new RegExp(
    "^(?:implement|add|create|draft|prepare|use|apply) " +
      surface +
      " (?:as (?:specified|defined|recorded) in|from|in|according to) (?:the )?selected record$",
    "iu",
  );
  return fromDocument.test(normalized) || namedDefinition.test(normalized);
}

function declaration(source: Source, title?: string) {
  let text = source.text.trim();
  if (
    !source.id.startsWith("request-") &&
    title &&
    text.startsWith(title + ". ")
  )
    text = text.slice(title.length + 2);
  if (qualification.test(text) || competing.test(text)) return;
  const lines = text.split(/(?<=[.!])\s+|\r?\n/u);
  let quote = lines.pop()?.trim();
  if (!quote) return;
  if (optionContinuation.test(quote)) {
    const definition = lines.pop()?.trim();
    if (!definition) return;
    quote = text.slice(text.lastIndexOf(definition));
  }
  if (quote.length > 320 || !directive.test(quote)) return;
  if (
    lines.some(
      (line) =>
        !purpose.test(line) ||
        /\b(?:add|create|make|apply|dropdown|field|key|identifier|choices?|options?|order|only)\b/iu.test(
          line,
        ),
    )
  )
    return;
  return quote;
}

export function readField(quote: string): Field | undefined {
  const statement = quote
    .replace(directive, "")
    .replace(/[.!]$/u, "")
    .replace(
      /[.!]\s+(?:list|offer|use the (?:following |ordered )?(?:options|choices))\s+/iu,
      ", listing ",
    )
    .trim();
  const keys = [...statement.matchAll(keyMarker)];
  if (keys.length !== 1) return;
  const key = keys[0];
  const beforeKey = statement.slice(0, key.index).trim();
  const afterKey = statement.slice(key.index + key[0].length).trim();
  if (beforeKey.endsWith("(") !== afterKey.startsWith(")")) return;
  const left = beforeKey.replace(/[,;(]\s*$/u, "").trim();
  const right = afterKey.replace(/^\)\s*/u, "");
  const markers = [...right.matchAll(listMarker)];
  if (markers.length !== 1) return;
  const marker = markers[0];
  const descriptor = right.slice(0, marker.index).trim();
  const postLabel = /^,?\s*label(?:ed|led)?\s*(?:[:=]\s*|\s+)(.+?),?$/iu.exec(
    descriptor,
  );
  if (!postLabel && !contextAfterKey.test(descriptor)) return;
  const form = left + " " + (postLabel ? "" : descriptor);
  if (!fieldWord.test(form) || !/\boptional\b/iu.test(form)) return;
  let labelText = left.replace(
    /^(?:an? |one |the )?(?:new )?(?:single )?(?:optional )?/iu,
    "",
  );
  if (postLabel) {
    if (!new RegExp("^" + kind + "$", "iu").test(labelText)) return;
    labelText = postLabel[1];
  } else {
    labelText = labelText
      .replace(leadingKind, "")
      .replace(adjective, "")
      .replace(/^(?:named|called|labelled|labeled|with label)\s+/iu, "")
      .replace(trailingKind, "")
      .trim();
    if (/\bwith label\b/iu.test(left))
      labelText = labelText.replace(/\s+and$/iu, "");
  }
  const label = exactName(labelText);
  if (!label) return;
  const list = right
    .slice(marker.index + marker[0].length)
    .replace(orderEnd, "")
    .trim();
  const options: string[] = [];
  const items = list.split(/,\s*/u);
  for (const [index, item] of items.entries()) {
    // Free-form trailing prose is ambiguous. Quotes delimit multiword values;
    // in an unquoted list, accept multiword option names written as a title.
    const rawItem =
      index === items.length - 1 ? item.replace(/^and\s+/iu, "") : item;
    if (
      /\s/u.test(rawItem) &&
      !/^["“']/u.test(rawItem) &&
      !rawItem.split(/\s+/u).every((word) => /^[\p{Lu}\p{N}]/u.test(word))
    )
      return;
    const option = exactName(rawItem);
    if (!option) return;
    options.push(option);
  }
  const field: Field = {
    id: key[1] ?? key[2] ?? key[3],
    label,
    kind: "select",
    required: false,
    options,
  };
  try {
    validateField(field);
  } catch (err) {
    if (err instanceof InvalidCandidate) return;
    throw err;
  }
  return field;
}

export function explicitDropdownProof(
  request: string,
  source: Source,
  sourceTitle: string | undefined,
  spec: Spec,
): Proposal | undefined {
  if (
    source.truncated ||
    !delegatedForm(request, source, sourceTitle) ||
    spec.fields.length >= 12
  )
    return;
  const quote = declaration(source, sourceTitle);
  if (!quote) return;
  const field = readField(quote);
  if (
    !field ||
    spec.fields.some(
      (f) =>
        f.id === field.id ||
        f.label.toLowerCase() === field.label.toLowerCase(),
    )
  )
    return;
  return {
    kind: "proposal",
    interpretation: "Add an optional dropdown for " + field.label + ".",
    ops: [{ op: "addField", field }],
    refs: [{ sourceId: source.id, quote }],
  };
}
