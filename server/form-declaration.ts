import type { freezeContext, Output } from "./ai.ts";
import { readField } from "./explicit-dropdown-proof.ts";
import { orderedValues } from "./named-form-field.ts";

type Context = ReturnType<typeof freezeContext>;
type Decision = Extract<
  Output,
  { kind: "proposal" | "clarification" | "unsupported" }
>;
const fieldWord = /\b(?:drop[- ]?down|select|question|field)\b/iu;
const form = String.raw`(?:(?:the|this|our) )?(?:workshop(?:['’]s)? (?:sign[- ]?up|registration|booking|enrollment)(?: (?:form|page))?|workshop form|(?:registration|signup|sign-up|booking) (?:form|page))`;
const formNoun = new RegExp(form, "giu");
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ask = (question: string): Decision => ({
  kind: "clarification",
  question,
  choices: [],
});
const fieldQuestion = () =>
  ask(
    "Which optional field should this workshop add? Please confirm its label, storage key and ordered choices in one selected source.",
  );
// Internal grammatical tokens must never be confused with user-provided words.
const slots = /[\uE000-\uE005]/u;
const [doc, local, item, labelMark, keyMark, choicesMark] = Array.from(
  { length: 6 },
  (_, i) => String.fromCharCode(0xe000 + i),
);
function removeHeader(text: string, title: string) {
  let trimmed = text.trim();
  if (
    trimmed.startsWith(title) &&
    /^(?:\.\s+|\r?\n)/u.test(trimmed.slice(title.length))
  )
    trimmed = trimmed
      .slice(title.length)
      .replace(/^(?:\.\s+|\r?\n)/u, "")
      .trim();
  return trimmed;
}

// Consume the three independent slots, then check the entire grammatical remainder.
// Merely finding three strings in a conditional, a rejected option, or a different
// form cannot establish a field. No generated or normalized text becomes evidence.
function sourceField(text: string, title: string) {
  const quote = removeHeader(text, title);
  if (quote.length > 320 || slots.test(quote)) return;
  let value = quote.replace(/\s+/gu, " ").trim();
  let key: string | undefined,
    label: string | undefined,
    options: string[] | undefined;
  let keyCount = 0,
    choiceCount = 0,
    labelCount = 0;
  const keys =
    /\b(?:(?:(?:using|with) (?:the )?)?(?:(?:storage|field) )?(?:ID|key|identifier)(?:\s+(?:is|as))?\s*[:=]?\s+|store (?:it|this field) (?:under|as) )([a-zA-Z][\w-]{0,47})(?![\w-])/giu;
  value = value.replace(keys, (_all, word: string) => {
    keyCount++;
    key = word;
    return keyMark;
  });
  const saveOptions = (word: string, quantity?: string) => {
    choiceCount++;
    options = orderedValues(
      word
        .trim()
        .replace(
          /,?\s+(?:in (?:this|that|the stated|the listed) order|from first to last)$/iu,
          "",
        ),
    );
    if (quantity && options) {
      const counts = [
        "zero",
        "one",
        "two",
        "three",
        "four",
        "five",
        "six",
        "seven",
        "eight",
      ];
      const expected = /^\d+$/u.test(quantity)
        ? Number(quantity)
        : counts.indexOf(quantity.toLowerCase());
      if (expected !== options.length) options = undefined;
    }
    return choicesMark;
  };
  value = value.replace(
    /\bwith ([^.!?;:]+?) as (?:its|the) (?:choices|options)\b/giu,
    (_, list: string) => saveOptions(list),
  );
  const choices =
    /\b(?:(?:the |its )?(?:choices|options)(?: in (?:display|the stated|the listed) order)?\s*(?:are\b|:)\s*|(?:with|and) (?:choices|options)\s*:?\s+|offer(?:ing)?\s+|(?:give|offer) (?:people|attendees|participants|registrants) (?:these |the )?(?:(two|three|four|five|six|seven|eight|[2-8]) )?(?:choices|options)\s*:\s*)([^.!?;]+)/giu;
  value = value.replace(choices, (_, count: string | undefined, list: string) =>
    saveOptions(list, count),
  );
  // The slot boundary is a quote, punctuation, a local form qualifier or another parsed slot.
  const labelEnd =
    "(?=\\s*(?:[.,(;]|$|" +
    keyMark +
    "|" +
    choicesMark +
    "|(?:on|for|to) " +
    form +
    "))";
  const namedLabel = new RegExp(
    '(?:\\b(?:called|named|labelled|labeled)\\s+|\\blabel\\s*:\\s*|,\\s*(?=[“"]))(?:"([^"]+)"|“([^”]+)”|([\\p{L}\\p{N}][\\p{L}\\p{N} &’\'/+_-]{0,79}?))' +
      labelEnd,
    "giu",
  );
  value = value.replace(
    namedLabel,
    (_s, plainQuote: string, smart: string, unquoted: string) => {
      labelCount++;
      label = (plainQuote ?? smart ?? unquoted).trim();
      return labelMark;
    },
  );
  if (
    keyCount !== 1 ||
    choiceCount !== 1 ||
    labelCount !== 1 ||
    !key ||
    !options ||
    !label
  )
    return;
  value = value.replace(
    /\b(?:each (?:attendee|participant|registrant)|people) can (?:leave (?:this|the) (?:question|field) blank|skip (?:it|this (?:question|field)))\b/giu,
    "",
  );
  const rest = value
    .replace(formNoun, local)
    .replace(
      new RegExp(
        "^(?:for " +
          local +
          "[, ]+)?(?:please )?(?:add|create|introduce|give (?:workshop )?(?:registrants|attendees|participants)|" +
          local +
          " (?:gets|should have|will have|needs)) (?:an? |one |the )?(?:new )?optional (?:registration )?(?:dropdown|drop-down|single[- ]choice field|select field|single-select)(?=[ ,;.\\uE003])",
        "iu",
      ),
      item,
    )
    .replace(new RegExp("\\b(?:on|for|to) " + local, "giu"), "")
    .replace(/[\s,;().]/gu, "");
  if (
    !rest.startsWith(item) ||
    [...rest.slice(1)].sort().join("") !==
      [labelMark, keyMark, choicesMark].sort().join("")
  )
    return;
  const field = readField(
    "Add an optional dropdown labeled " +
      JSON.stringify(label) +
      ", ID " +
      key +
      ", ordered options " +
      options.map((x) => JSON.stringify(x)).join(", ") +
      ".",
  );
  if (
    !field ||
    field.id !== key ||
    field.label !== label ||
    field.options.length !== options.length ||
    !field.options.every((o, i) => o === options![i])
  )
    return;
  return { field, quote };
}

// An actionable request supplies a subject, destination, unique source and addition.
// A short companion sentence may constrain the reading to the recorded key/order,
// explicitly allow blank answers, or set aside unrelated inventory. Every clause
// is consumed, so an extra instruction or an unknown condition blocks the proof.
function adopts(request: string, label: string) {
  let added = false,
    authorized = false,
    destination = false,
    field = false;
  for (const part of request.split(/(?<=[.!?])\s+|[;\r\n]+/u)) {
    let t = part
      .trim()
      .replace(/[.!?]$/u, "")
      .replace(/^(?:please |(?:can|could|would) you )+/iu, "");
    if (!t) return false;
    if (
      /^(?:(?:keep|preserve|retain) the (?:option|choice|display) order (?:in|from) (?:the|that) (?:note|card|record)|use the recorded (?:identifier|key),? and let (?:people|attendees) skip it|a missing answer is (?:fine|okay|allowed)|(?:people|attendees) can skip (?:it|the question))$/iu.test(
        t,
      )
    )
      continue;
    if (
      /^(?:(?:ignore|set aside|no need for) (?:the |our )?(?:[\p{L}]+ ){0,2}(?:inventory (?:note|list)|stockroom measurements|packing list)|(?:the |our )?(?:[\p{L}]+ ){0,2}(?:inventory|delivery|packing) (?:list|note) is about (?:packing|inventory|supplies) only|(?:the |our )?(?:[\p{L}]+ ){0,2}(?:volunteer|organizer|coordinator) will read the registration answers)$/iu.test(
        t,
      )
    )
      continue;
    if (
      /^use that (?:card|note|record|document) as the source for the registration (?:question|field)$/iu.test(
        t,
      )
    ) {
      destination = true;
      continue;
    }
    // Role tokens carry meaning. Filler words can disappear only in the closed constructions below.
    t = t
      .replace(formNoun, local)
      .replace(/\bworkshop (?=(?:dropdown|question|field)\b)/giu, local + " ")
      .replace(
        /\b(?:using|with) the (?:exact|recorded) (?:field |storage )?(?:identifier|ID|key)$/iu,
        "",
      )
      .replace(
        new RegExp(
          "(?:\\b(?:from|specified in|approved (?:in|on)|as (?:written|defined|specified) (?:in|on)|in) |(?<=\\buse )the separate )" +
            doc,
          "giu",
        ),
        doc,
      );
    const modifiers = label
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .map(escape);
    const modifier = modifiers.length
      ? "(?:(?:" + modifiers.join("|") + ") )?"
      : "";
    t = t
      .replace(
        new RegExp(
          "(?:\\b(?:a|an|the|our|that|this|its) )?(?:(?:new|next|agreed|optional) )*" +
            modifier +
            "(?:question|field|drop[- ]?down|select)(?![\\p{L}\\p{N}])",
          "giu",
        ),
        item,
      )
      .replace(
        new RegExp(
          "(?:\\b(?:a|an|the|our|that|this|its) )?(?:(?:new|next|agreed|optional) )*(?=[" +
            doc +
            local +
            "])",
          "giu",
        ),
        "",
      )
      .replace(
        new RegExp("\\b(?:on|to|for) (?=[" + local + item + "])", "giu"),
        "",
      )
      .replace(/\s+/gu, " ")
      .trim();
    const decl = t.split(" ").join("");
    const directive =
      /^(?:add|put|create|introduce|adopt|use|goaheadwith)/iu.exec(decl);
    const needs = decl === local + "needs" + item + doc;
    const explicitSource = new RegExp(
      "(?:\\b(?:from|in|on|use|follow|apply) (?:the separate )?" +
        doc +
        "|" +
        doc +
        " (?:question|field|dropdown|is our decision|to add)\\b)",
      "iu",
    ).test(part);
    const selected =
      decl === doc + "isourdecisionfor" + local ||
      decl === doc + "isourdecision" + local;
    if (selected) {
      authorized = true;
      destination = true;
      continue;
    }
    if (!directive && !needs) return false;
    let payload = needs ? local + item + doc : decl.slice(directive![0].length);
    if (directive?.[0].toLowerCase() === "use")
      payload = payload.replace(doc + "toadd", doc);
    if (
      !payload.includes(item) ||
      [...payload].some((x) => ![doc, local, item].includes(x)) ||
      new Set(payload).size !== payload.length
    )
      return false;
    if (payload.includes(doc) && !explicitSource) return false;
    const assignmentOrder = [
      item + doc + local,
      doc + item + local,
      doc + local + item,
      local + item + doc,
      item + doc,
      item,
    ];
    if (!assignmentOrder.includes(payload)) return false;
    field = true;
    added = true;
    authorized ||= payload.includes(doc);
    destination ||= payload.includes(local);
  }
  return added && authorized && destination && field;
}

export function formDeclaration(
  context: Context,
  titles?: ReadonlyMap<string, string>,
): Decision | undefined {
  if (
    context.previousRequest ||
    context.thread.length ||
    !titles ||
    slots.test(context.request)
  )
    return;
  if (
    !context.sources.some(
      (s) =>
        s.id.startsWith("request-") &&
        !s.truncated &&
        s.text === context.request,
    )
  )
    return;
  const candidates = context.sources
    .filter((s) => !s.id.startsWith("request-") && s.id !== "brief")
    .flatMap((s) => {
      const title = titles.get(s.id);
      if (!title || title.length < 2 || slots.test(title) || slots.test(s.text))
        return [];
      const marker = new RegExp(
        "(?<![\\p{L}\\p{N}_])" + escape(title) + "(?![\\p{L}\\p{N}_])",
        "giu",
      );
      return marker.test(context.request) ? [{ source: s, title, marker }] : [];
    });
  if (candidates.length !== 1) {
    if (
      candidates.length > 1 &&
      candidates.every(
        (c) => c.title.toLowerCase() === candidates[0].title.toLowerCase(),
      ) &&
      adopts(context.request.replace(candidates[0].marker, doc), "")
    )
      return ask(
        "Two selected documents have that title. Which one contains the approved registration field?",
      );
    return;
  }
  const { source: record, title, marker } = candidates[0];
  if (record.truncated)
    return adopts(context.request.replace(marker, doc), "")
      ? fieldQuestion()
      : undefined;
  if (
    !fieldWord.test(record.text) ||
    !/\b(?:form|registration|signup|sign-up|answer|drop[- ]?down|question|field)s?\b/iu.test(
      context.request,
    )
  )
    return;
  const request = context.request.replace(marker, doc);
  if (/^(?:archive[d]?|retired|withdrawn|superseded|obsolete)\b/iu.test(title))
    return adopts(request, "") ? fieldQuestion() : undefined;
  const result = sourceField(record.text, title);
  const adoption = adopts(request, result?.field.label ?? "");
  if (!result || !adoption) {
    // Refuse explicit work on another destination, mandates, and retroactive writes.
    if (
      /\b(?:correct|rewrite|overwrite|backfill) (?:all |each |everyone['’]s )?(?:yesterday['’]s|existing|prior|previous|earlier|old) (?:registrations?|answers?|bookings?)\b/iu.test(
        request,
      ) ||
      /\b(?:leave|keep) (?:the |our )?(?:workshop )?(?:registration|sign-up|signup|form) (?:as it is|unchanged|alone)\b|\b(?:don['’]t|do not) add (?:it|this|the field) to (?:the|our) (?:form|sign-up|signup|registration)\b/iu.test(
        request,
      )
    )
      return {
        kind: "unsupported",
        reason:
          "The request leaves the working registration form unchanged or asks to edit past answers.",
      };
    if (
      /\b(?:including|enforce|follow) (?:its |the )?requirement to (?:refuse|reject) blank answers\b/iu.test(
        request,
      )
    )
      return {
        kind: "unsupported",
        reason:
          "This workshop supports new optional dropdowns. Its existing answers are preserved.",
      };
    if (
      /\b(?:decided against|still (?:have|need) to choose|still[- ]unresolved|ask (?:me |the [\p{L}]+ )?(?:which|to choose)|before (?:creating|adding) (?:it|anything))\b/iu.test(
        request,
      ) ||
      /\b(?:final instruction|final decision)\s*:\s*(?:cancel|withdraw|reject) (?:this|the) (?:field|dropdown|question)\b/iu.test(
        record.text,
      )
    )
      return fieldQuestion();
    if (!result && adoption) return fieldQuestion();
    return;
  }
  const { field, quote } = result;
  if (
    context.spec.fields.length >= 12 ||
    context.spec.fields.some(
      (f) =>
        f.id === field.id ||
        f.label.toLowerCase() === field.label.toLowerCase(),
    )
  )
    return fieldQuestion();
  return {
    kind: "proposal",
    interpretation:
      "Add the optional " +
      field.label +
      " question with the recorded key and choices.",
    ops: [{ op: "addField", field }],
    refs: [{ sourceId: record.id, quote }],
  };
}
