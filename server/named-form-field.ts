import type { freezeContext, Output } from "./ai.ts";
import { readField } from "./explicit-dropdown-proof.ts";
type Context = ReturnType<typeof freezeContext>;
type Decision = Extract<
  Output,
  { kind: "proposal" | "clarification" | "unsupported" }
>;
const clarification = (question: string): Decision => ({
  kind: "clarification",
  question,
  choices: [],
});
const needSource = () =>
  clarification(
    "Which complete source version defines the new field’s label, storage key and ordered choices?",
  );
const needField = () =>
  clarification(
    "Please supply one optional dropdown with its exact label, storage key and complete choices in order.",
  );
const normalized = (s: string) => s.normalize("NFC").trim().toLowerCase();
const fieldKind = String.raw`(?:dropdown|drop-down|select(?: field)?|single[- ](?:choice|select)(?: field)?|question)`;
const loc = String.raw`(?:the |this |our )?(?:workshop(?:'s)? )?(?:(?:registration|signup|sign-up|booking|enrollment)(?: form)?|workshop form)`;
const definition = String.raw`(?:the |this )?(?:question|field|dropdown|select|field definition|question definition)(?: exactly)? (?:as (?:written|specified|printed|defined|shown) (?:on|in)|from|in)`;
const named = String.raw`([\p{L}\p{N}][\p{L}\p{N} '&’().:_-]{0,100}?)`;
const readInstruction = new RegExp(
  String.raw`^(?:please )?(?:use|take|adopt|copy) ${definition} ${named} as (?:a |one |the )?(?:new )?optional ${fieldKind} (?:on|to|in|for) (.+)$`,
  "iu",
);
const addInstruction = new RegExp(
  String.raw`^(?:please )?(?:add|create|introduce) (?:a |one |an )?(?:new )?optional ${fieldKind} (?:on|to|in|for) (.+?) (?:from|as (?:written|specified|defined|shown) (?:on|in)) ${named}$`,
  "iu",
);
const included = String.raw`(?:a |an |one |the )?(?:new )?optional ${fieldKind}`;
const adoption = new RegExp(
  String.raw`^(?:please )?(?:add|create|introduce|copy) ${included} (?:specified in|defined in|from|as (?:written|specified|defined|shown) (?:on|in)) ${named} (?:on|to|in|for) (.+)$`,
  "iu",
);
const useDefinition = new RegExp(
  String.raw`^(?:please )?(?:use|follow|apply) ${named} to (?:add|create|introduce) (?:its |a |an |the )?(?:new )?optional ${fieldKind} (?:on|to|in|for) (.+)$`,
  "iu",
);
const localForm = new RegExp("^(?:" + loc + ")$", "iu");
const prior = String.raw`(?:existing|earlier|past|old|historical|previous|prior|already[- ](?:saved|submitted|recorded))`;
const owners = String.raw`(?:(?:all|every|each|the|their|our|everyone's|all attendees'|all applicants') )*`;
const history = new RegExp(
  String.raw`^${owners}(?:${prior} (?:(?:registration|booking|form|field|attendee) )?(?:answers?|responses?)|(?:answers?|responses?) (?:on|in|from|of|for) ${owners}${prior} (?:registrations?|bookings?|records?))\b`,
  "iu",
);
function writesPastAnswers(request: string) {
  return request
    .replace(/[“"][^”"\n]*[”"]/gu, "quoted value")
    .replaceAll("’", "'")
    .split(
      /(?<=[.!?])\s+|[;\n]+|\s+and (?=(?:also )?(?:put|set|save|enter|write|fill|populate|update|replace|overwrite|backfill|copy)\b)/iu,
    )
    .some((part) => {
      const command = part
        .trim()
        .replace(/^(?:(?:please|also|now) |(?:could|can|would) you )+/i, "");
      const verb =
        /^(put|set|save|enter|write|fill|populate|update|replace|overwrite|backfill|copy)\s+(.+)$/i.exec(
          command,
        );
      if (!verb) return false;
      const [, action, argumentsText] = verb;
      const to = /\b(?:into|onto|across|over|in|for|to)\s+(.*)$/i.exec(
        argumentsText,
      );
      if (to && history.test(to[1])) return true;
      return (
        /^(?:set|fill|populate|update|replace|overwrite|backfill)$/i.test(
          action,
        ) && history.test(argumentsText)
      );
    });
}
const quoteValue = String.raw`(?:“([^”\r\n]{1,80})”|"([^"\r\n]{1,80})")`;
const declaration = new RegExp(
  String.raw`^(?:(?:add|create|introduce) )?(?:an? |the )?optional ${fieldKind}(?: labeled| labelled| named| called)? ${quoteValue}\s*[,;]\s*(?:field |storage )?(?:id|key)\s*[:=]?\s*([A-Za-z][\w-]{0,47})\s*[,;]\s*(?:(ordered) )?(?:options|choices)(?: are)?\s*:?\s+(.+?)(?:,?\s+(in (?:this |that |the listed |the stated )?order|from first to last))?[.!]?$`,
  "iu",
);
export function orderedValues(text: string): string[] | undefined {
  // Unquoted conjunctions separate two values or introduce the last comma item.
  // Multiple internal conjunctions require quoting to establish the boundaries.
  if (/^["“]/u.test(text)) {
    const re = new RegExp(quoteValue, "gu"),
      found = [...text.matchAll(re)];
    if (!found.length) return;
    let cursor = 0;
    for (const [i, m] of found.entries()) {
      const between = text.slice(cursor, m.index);
      if (
        i === 0
          ? between !== ""
          : !/^,\s*(?:and\s+)?$|^\s+and\s+$/iu.test(between)
      )
        return;
      cursor = m.index + m[0].length;
    }
    if (text.slice(cursor).trim()) return;
    return found.map((m) => m[1] ?? m[2]);
  }
  if (/^[\p{L}\p{N}][^|]*\|/u.test(text) && !text.includes(",")) {
    const parts = text.split(/\s*\|\s*/u);
    if (parts.some((p) => /\b(?:and|or)\b/iu.test(p))) return;
    text = parts.join(", ");
  }
  if (/[“”"!?$;:{}<>]/u.test(text)) return;
  const comma = text.split(/\s*,\s*/u);
  const last = comma.pop()!;
  if (
    (last.match(/\s+and\s+/giu)?.length ?? 0) > 1 ||
    comma.some((value) => /\b(?:and|or)\b/iu.test(value))
  )
    return;
  const values = [
    ...comma,
    ...last.replace(/^and\s+/iu, "").split(/\s+and\s+/iu),
  ];
  if (
    values.length < 2 ||
    values.length > 12 ||
    values.some(
      (value) =>
        !/^\p{L}[\p{L}\p{N}'’ -]{0,60}$/u.test(value) ||
        /\b(?:or|then|also|if|unless|for|from|on|in|while|only|per|until|except|before|after|update|add|replace|save|send|remove|rename|should|must)\b/i.test(
          value,
        ),
    )
  )
    return;
  return values;
}
// Named schema records use a finite set of labels. Each slot must occur once.
// Slicing the original preserves newlines and the exact cited spelling.
function fieldData(text: string, title: string) {
  const lines = text.trim().split(/\r?\n/u);
  if (lines.length > 1 && normalized(lines[0]) === normalized(title))
    lines.shift();
  let quote = lines.join("\n").trim();
  if (!text.includes(quote)) {
    quote = lines.join("\r\n").trim();
    if (!text.includes(quote)) return;
  }
  if (quote.length > 240) return;
  if (lines.length === 1) {
    const record = declaration.exec(quote);
    if (!record || (!record[4] && !record[6])) return;
    const [, smart, straight, key, , list] = record;
    return {
      quote,
      key,
      label: smart ?? straight,
      options: orderedValues(list),
    };
  }
  const parts = lines.map((line) => line.trim());
  if (
    /^(?:field type:\s*)?optional (?:dropdown|select|single-select)\.?$/iu.test(
      parts[0],
    )
  )
    parts.shift();
  if (parts.length !== 3) return;
  const slots: Record<string, string> = {};
  for (const part of parts) {
    const entry =
      /^(label|(?:storage |field )?(?:key|id)|(?:ordered )?(?:options|choices)(?: \(in order\)| in order)?):\s*(.+)$/iu.exec(
        part,
      );
    if (!entry) return;
    const key = /^label$/iu.test(entry[1])
      ? "label"
      : /\b(?:key|id)$/iu.test(entry[1])
        ? "key"
        : "list";
    if (Object.hasOwn(slots, key)) return;
    slots[key] = entry[2];
  }
  if (!slots.label || !slots.key || !slots.list) return;
  const literal = /^(?:“([^”]+)”|"([^"]+)")$/u.exec(slots.label);
  const label = literal?.[1] ?? literal?.[2] ?? slots.label;
  if (!/^[A-Za-z][\w-]{0,47}$/u.test(slots.key)) return;
  return { quote, key: slots.key, label, options: orderedValues(slots.list) };
}
export function namedFormField(
  context: Context,
  titles?: ReadonlyMap<string, string>,
): Decision | undefined {
  if (context.thread.length || context.previousRequest) return;
  if (writesPastAnswers(context.request))
    return {
      kind: "unsupported",
      reason:
        "This request would rewrite previously submitted registration answers. A new optional field applies to future submissions.",
    };
  const own = context.sources.find(
    (s) =>
      s.id.startsWith("request-") && s.text === context.request && !s.truncated,
  );
  if (!own) return;
  const instruction = context.request.trim().replace(/[.!]$/u, "");
  const from =
      readInstruction.exec(instruction) ??
      adoption.exec(instruction) ??
      useDefinition.exec(instruction),
    to = addInstruction.exec(instruction);
  if (!from && !to) return;
  const [name, destination] = from ? [from[1], from[2]] : [to![2], to![1]];
  if (!localForm.test(destination))
    return clarification(
      "Which new optional field should this workshop’s registration form use?",
    );
  const matched = context.sources.filter(
    (s) =>
      s.id !== own.id &&
      s.id !== "brief" &&
      normalized(titles?.get(s.id) ?? "") === normalized(name),
  );
  if (matched.length !== 1 || matched[0].truncated) return needSource();
  const doc = matched[0];
  const title = titles!.get(doc.id)!;
  const data = fieldData(doc.text, title);
  if (!data?.options) return needField();
  const { quote, key, label, options } = data;
  // The canonical form is used only for the strict existing field validator.
  // The citation always stores the complete untouched sentence from the source.
  const field = readField(
    "Add an optional dropdown labeled " +
      JSON.stringify(label) +
      ", ID " +
      key +
      ", ordered options " +
      options.map((o) => JSON.stringify(o)).join(", ") +
      ".",
  );
  if (
    !field ||
    field.id !== key ||
    field.label !== label ||
    field.options.length !== options.length ||
    !field.options.every((o, i) => o === options[i])
  )
    return needField();
  if (
    context.spec.fields.length >= 12 ||
    context.spec.fields.some(
      (f) => f.id === key || normalized(f.label) === normalized(label),
    )
  )
    return clarification(
      "That field label or storage key already exists, or the form is full. Which field should the workshop keep?",
    );
  return {
    kind: "proposal",
    interpretation:
      "Add the optional " +
      field.label +
      " dropdown with the options in the selected source.",
    ops: [{ op: "addField", field }],
    refs: [{ sourceId: doc.id, quote }],
  };
}
