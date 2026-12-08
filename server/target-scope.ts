import type { Field, Op } from "../packages/semantic-engine/types.ts";

type Result =
  | { kind: "unsupported"; reason: string }
  | { kind: "clarification"; question: string; choices: [] };

const clauses = (text: string) =>
  text
    .replace(/"[^"\r\n]*"|“[^”\r\n]*”/g, "quoted text")
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((s) => s.trim());
const stopped =
  /^(?:please )?(?:(?:we|I|the organizer) (?:cannot|can['’]t|must not|will not|do not)|(?:do not|don['’]t|never))\s+(?:yet )?(?:authorize|approve|set|change|alter|edit|rename|publish|add|update|apply|modify)\b/i;
const keep =
  /^(?:please )?(?:leave|keep|retain|preserve)\b.+\b(?:untouched|unchanged|alone|as (?:it|they) (?:is|are))\b/i;
const form =
  /\b(?:live |registration |workshop |current )?(?:form|question|dropdown)\b/i;
const title = /\b(?:name|heading|title)\b/i;
const historic =
  /\b(?:old|older|earlier|past|historic(?:al)?|existing|previously submitted) (?:records|responses|submissions|registrations|answers)\b/i;
const offsite =
  /\b(?:listing|calendar|website|directory|publisher|print shop|printer|press office|publicity office)\b/i;
const distribute =
  /^(?:please )?(?:only |just )?(?:send|submit|deliver|order|publish|distribute|post|mail|forward)\b/i;
const edit = /^(?:please )?(?:only |just )?(?:edit|change|update|rename)\b/i;
const externalReason =
  "The requested publication is outside the workshop. Choose the title in the registration application to propose a local rename.";
const recordReason =
  "The request changes prior answers. Existing registration records keep their original answers.";

export function targetScope(
  text: string,
  target: "capacity" | "title" | "field",
): Result | undefined {
  const lines = clauses(text);
  if (
    target === "capacity" &&
    lines.some(
      (p) =>
        stopped.test(p) &&
        /\b(?:capacity|headcount|seating|attendance|participant limit|room limit)\b/i.test(
          p,
        ),
    )
  ) {
    return {
      kind: "clarification",
      question: "What total attendance limit has the organizer authorized?",
      choices: [],
    };
  }
  if (target === "title") {
    const externalCommand = lines.some(
      (p) =>
        offsite.test(p) &&
        (distribute.test(p) ||
          (edit.test(p) &&
            /\b(?:outside|external|separate|only|just)\b/i.test(p))),
    );
    const localLeave = lines.some(
      (p) =>
        (keep.test(p) || stopped.test(p)) &&
        title.test(p) &&
        /\b(?:workshop|registration|internal|app|room)\b/i.test(p),
    );
    const titleMention = lines.some((p) => title.test(p));
    if (localLeave || (titleMention && externalCommand))
      return { kind: "unsupported", reason: externalReason };
  }
  if (target === "field") {
    const pastOnly = lines.some(
      (p) => historic.test(p) && /\b(?:alone|only|exclusively)\b/i.test(p),
    );
    const deny = lines.some((p) => stopped.test(p) && form.test(p));
    if (
      (deny && pastOnly) ||
      (deny &&
        lines.some(
          (p) =>
            historic.test(p) &&
            /\b(?:put|assign|fill|replace|add|change|set|write|rewrite)\b/i.test(
              p,
            ),
        ))
    )
      return { kind: "unsupported", reason: recordReason };
  }
}

// A literal storage declaration can disambiguate identity in the compact
// dropdown protocol, which encodes the display label and choices only.
// Identity correction neither invents a field nor changes its label/options.
export function nominatedFieldKey(
  request: string,
  field: Field,
  refs: readonly { sourceId: string; quote: string }[],
  sources: readonly { id: string; text: string; truncated?: boolean }[],
) {
  const source = sources.at(-1);
  if (
    !source?.id.startsWith("request-") ||
    source.truncated ||
    source.text !== request ||
    sources.slice(0, -1).some((s) => s.id !== "brief")
  )
    return;
  const lines = clauses(request);
  const prospective =
    /^(?:please )?(?:create|add|enable|include) (?:this |that |the |an? )?(?:optional )?(?:dropdown|question|field|select menu) (?:for|on) (?:all |every )?(?:future|new|upcoming) (?:participants|attendees|registrants|bookings|registrations)(?: and (?:let them leave it blank|make it optional|allow them to skip it))?[.!]?$/i;
  const optionality =
    /^(?:the (?:question|field) is optional|(?:registrants|attendees|participants|they) (?:can|may) skip it|(?:leave|make) (?:it|the field) optional)[.!]?$/i;
  const context =
    /^(?:it|this|that) is (?:an? |the )?(?:proposed |requested )?(?:change|addition) to (?:our |the )?(?:current |live |workshop |registration )?form[.!]?$/i;
  const declarations = lines
    .map((p) =>
      /^(?:please )?(?:use|add|create|include|define) (?:the |our |an? )?(?:registration |workshop |optional )?(?:field|dropdown|question) ([^,;.!?]{1,80}),\s*(?:stored|saved) (?:as|under) (?:the (?:key|id) )?([A-Za-z][A-Za-z0-9_-]{0,47}),\s*(?:with |using )?(?:choices|options|answers)\s+([^.;!?]+)[.!]?$/i.exec(
        p,
      ),
    )
    .filter((m) => m !== null);
  if (declarations.length !== 1) return;
  const [clause, label, key, list] = declarations[0];
  const authority = lines.filter((line) => prospective.test(line));
  if (
    authority.length !== 1 ||
    !lines.every(
      (line) =>
        line === clause ||
        prospective.test(line) ||
        optionality.test(line) ||
        context.test(line),
    ) ||
    !lines.some(
      (line) =>
        optionality.test(line) ||
        (prospective.test(line) &&
          /\b(?:optional|leave it blank|skip it)\b/i.test(line)),
    )
  )
    return;
  const choices = list
    .replace(/\s+in (?:that |this )?(?:sequence|order)$/i, "")
    .split(/\s*[,|]\s*/);
  if (
    label.trim() !== field.label ||
    field.options.length !== choices.length ||
    choices.some((v, i) => v !== field.options[i]) ||
    !refs.some(
      (r) =>
        r.sourceId === source.id &&
        r.quote.includes(clause.replace(/[.!?]$/, "")),
    )
  )
    return;
  return key;
}

export function scopeOfProposal(
  request: string,
  ops: Op[],
  refs: readonly { sourceId: string }[],
  sources: readonly { id: string; text: string; truncated?: boolean }[],
  titles?: ReadonlyMap<string, string>,
) {
  for (const op of ops) {
    const target = op.op === "addField" ? "field" : op.target;
    if (target !== "capacity" && target !== "title" && target !== "field")
      continue;
    const found = targetScope(request, target);
    if (found) return found;
    const delegated = sources.filter(
      (s) =>
        s.id !== "brief" &&
        !s.id.startsWith("request-") &&
        !s.truncated &&
        titles?.get(s.id) &&
        request.toLowerCase().includes(titles.get(s.id)!.toLowerCase()),
    );
    if (
      delegated.length !== 1 ||
      !refs.some((ref) => ref.sourceId === delegated[0].id)
    )
      continue;
    const bound = targetScope(delegated[0].text, target);
    if (bound) return bound;
  }
}
