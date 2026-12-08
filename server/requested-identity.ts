import type { Field } from "../packages/semantic-engine/types.ts";
import type { Output } from "./ai.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Ref = { sourceId: string; quote: string };
const starts =
  /^(?:the |our )?[\p{L}][\p{L} '-]{1,52} (?:approved|authorized|signed off on|adopted) (?:one |an? |the )?(?:extra |new )?optional (?:dropdown|menu|select field|question)\s*[:,]\s*(.+)$/iu;
const choiceList =
  /^(?:ordered )?(?:answers|options|choices)(?: (?:first to last|in order))?(?: are)?\s*[:=]?\s+(.+)$/i;
const key = "[A-Za-z][A-Za-z0-9_-]{0,47}";
const storage = new RegExp(
  "^(?:stored|saved) (?:as|under) (?:(?:the )?(?:field |storage )?(?:key|id) )?(" +
    key +
    ")$",
  "i",
);
const declared = new RegExp(
  "^(?:(?:field|storage) (?:key|id)|key|id|field)\\s*[:=]?\\s+(" + key + ")$",
  "i",
);
const code = (s: string) => s.trim().replace(/[.!]$/, "");

// Bind identity to distinct slots. Passing native label and option checks does
// not entitle a model to replace a contributor's storage key with a label slug.
export function approvedFieldIdentity(
  request: string,
  field: Field,
  refs: readonly Ref[],
  sources: readonly Source[],
) {
  const original = sources.at(-1);
  if (
    !original?.id.startsWith("request-") ||
    original.truncated ||
    original.text !== request ||
    field.required
  )
    return;
  const lines = request.split(/(?<=[.!?])\s+/);
  if (
    lines.length > 2 ||
    (lines[1] &&
      !/^(?:please )?(?:add|enable|include) this (?:selectable |optional )?(?:question|field|dropdown) (?:to|in|on) (?:this|the) (?:workshop|registration form) for (?:new|incoming|future) (?:participants|registrants|attendees)[.!]?$/i.test(
        lines[1],
      ))
  )
    return;
  const head = starts.exec(code(lines[0]));
  if (
    !head ||
    /\b(?:not|never|if|pending|unless|rejected|formerly|previously|once)\b/i.test(
      lines[0],
    )
  )
    return;
  const slots = head[1].split(/[,;]/).map((s) => s.trim());
  const listAt = slots.findIndex((s) => choiceList.test(s));
  if (listAt !== 2) return;
  const options = [choiceList.exec(slots[2])![1], ...slots.slice(3)];
  const label = /^(?:(?:visible|display) )?label\s*[:=]?\s+(.+)$/i.exec(
    slots[1],
  );
  const id = label ? declared.exec(slots[0])?.[1] : storage.exec(slots[1])?.[1];
  const visible = label?.[1] ?? slots[0];
  if (!id) return;
  if (
    visible !== field.label ||
    options.length !== field.options.length ||
    options.some((v, i) => field.options[i] !== v) ||
    !refs.some(
      (r) => r.sourceId === original.id && r.quote.includes(code(lines[0])),
    )
  )
    return {
      question:
        "Which label and ordered choices should the explicitly named field use? Please confirm the complete field specification.",
    };
  return { id };
}

const location =
  /\b(?:hall|cent(?:er|re)|studio|schoolhouse|library|campus|auditorium|pavilion|theat(?:er|re)|gallery|room)\b/i;
// An unquoted "for ... " can be either a dedication in the actual title or
// the destination of a supplied spelling. Both readings are shown for review.
export function titleBoundary(
  request: string,
  value: string,
  refs: readonly Ref[],
  sources: readonly Source[],
): Exclude<Output, { kind: "proposal" }> | undefined {
  const source = sources.at(-1);
  if (
    !source?.id.startsWith("request-") ||
    source.truncated ||
    source.text !== request ||
    /["“”]/.test(request)
  )
    return;
  const head = request.split(/(?<=[.!?])\s+/, 1)[0];
  const received =
    /^(?:the |our )?[\p{L}][\p{L} '-]{0,55} (?:sent|supplied|provided|gave us) (?:the |a )?(?:spelling|wording) (.+? for .+?)[.!]?$/iu.exec(
      head,
    );
  if (
    !received ||
    received[1] !== value ||
    !/\b(?:workshop|event) (?:name|title)|\btitle (?:at|on|visitors)\b/i.test(
      request,
    ) ||
    !refs.some((r) => r.sourceId === source.id && r.quote.includes(value))
  )
    return;
  const pivot = value.lastIndexOf(" for ");
  const venue = value.slice(pivot + 5);
  if (!location.test(venue) || !/^[\p{Lu}][\p{L} -]{1,60}$/u.test(venue))
    return;
  return {
    kind: "clarification",
    question:
      "Does the workshop title include the venue wording? Choose the exact title to show at registration.",
    choices: [value.slice(0, pivot), value],
  };
}
