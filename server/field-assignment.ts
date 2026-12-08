import type { Field, Op, Spec } from "../packages/semantic-engine/types.ts";
import { validateOp } from "../packages/semantic-engine/validation.ts";
import { citedMoney } from "../packages/semantic-engine/quoted-usd.ts";
import type { Output } from "./ai.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Proposal = Extract<Output, { kind: "proposal" }>;
type Numeric = "capacity" | "freePlaces" | "expenseCents";
const clauses = (request: string) =>
  request
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((s) => s.trim().replace(/[.!?]$/, ""));
const polite = (s: string) =>
  s.replace(
    /^(?:(?:could|can|would) (?:you|we) (?:please )?|please |let['’]s )/i,
    "",
  );
const unsafe =
  /\b(?:if|unless|might|maybe|whether|instead of updating|withdraw|tentative|pending|hypothetical|unconfirmed|unresolved|do not|don't|never|for example|for instance|for reference only|awaiting|only if|without approval|before approval|not yet|not approved|not final|depending on|provisionally|tentatively|assuming|quote the sentence)\b/i;

function result(op: Op, source: Source, quote: string): Proposal | undefined {
  try {
    validateOp(op);
  } catch {
    return;
  }
  return {
    kind: "proposal",
    ops: [op],
    refs: [{ sourceId: source.id, quote }],
    interpretation:
      op.op === "addField"
        ? "Add the optional " + op.field.label + " dropdown."
        : "Use the requested " +
          {
            capacity: "total capacity",
            freePlaces: "free-place allocation",
            expenseCents: "planned workshop expense",
            priceCents: "ticket price",
            title: "workshop title",
          }[op.target] +
          ".",
  };
}

// Read a supplied identity; deriving a storage key from a display label would
// change the persisted schema. An exact explicit ID also constrains native
// responses if the remaining prose requires model interpretation.
function statedFieldId(text: string, includesSelectQuestions = false) {
  if (
    !/\b(?:dropdown|select field|selector)\b/i.test(text) &&
    !(
      includesSelectQuestions &&
      /\b(?:select question|select menu|select control)\b/i.test(text)
    )
  )
    return;
  const matches = [
    ...text.matchAll(
      /\b(?:field )?(?:ID|identifier|key)(?:\s*(?:=|:)| (?:is|should be|must be))?\s+[`"'“]?([a-z][a-z0-9_-]{0,47})\b|\b([a-z][a-z0-9_-]{0,47}) (?:for|as) (?:its|the) (?:field )?(?:ID|identifier)\b/gi,
    ),
  ];
  if (matches.length === 1) return matches[0][1] ?? matches[0][2];
}
function fieldEdit(text: string): Field | undefined {
  if (
    unsafe.test(text) ||
    /\b(?:required|staff|volunteers|only|existing|remove|rename|replace|edit the)\b/i.test(
      text,
    )
  )
    return;
  const parts = clauses(text);
  const sections = parts.flatMap((s) => s.split(/:\s+(?=(?:give|use) )/i));
  if (sections.length < 2 || sections.length > 3) return;
  const header = polite(sections[0]);
  // An affirmative request or a settled instruction; a sample form, question
  // about the design, historical note or pasted source cannot supply authority.
  if (
    !/^(?:(?:add|create|include|make) (?:an? |one )?(?:new |extra )?(?:(?:optional|registration) )*(?:dropdown|select field|selector)(?: (?:to|on|for) (?:the )?(?:registration|signup)(?: form| page)?)?|the [a-z ]{2,40} approved (?:this|the) (?:new |extra )?(?:optional |registration )*(?:dropdown|select field))$/i.test(
      header,
    )
  )
    return;
  const data = sections
    .slice(1)
    .join(", ")
    .replace(/,? and make (?:the |its )?(?:answer|field) optional$/i, "");
  if (!/\boptional\b/i.test(text)) return;
  const parsed =
    /^(?:(?:use|give it|with) )?(?:field )?(?:ID|identifier)\s*[:=]?\s*([a-z][a-z0-9_-]{0,47})(?:,? (?:and )?|; )(?:the )?label\s*[:=]?\s*([A-Za-z][A-Za-z '\-]{0,49}?),? (?:and )?(?:show|list|offer|(?:the )?(?:options|choices)(?: are)?)\s*[:=]?\s*(.+?)(?:,? in (?:that |this )?(?:order|sequence))?$/i.exec(
      data,
    );
  if (!parsed) return;
  const [, id, label, list] = parsed;
  const options = list.split(/\s*,\s*(?:and )?|\s+and\s+/);
  if (
    options.length < 2 ||
    options.length > 12 ||
    !options.every((s) =>
      /^[\p{L}\p{N}][\p{L}\p{N} '-]{0,35}$/u.test(s.trim()),
    ) ||
    /\b(?:if|unless|only|or|then|also|when|please|change|remove|after|before|choose|options|choices|but|except|for|with|plus|unless|who|please|otherwise|must|should)\b/i.test(
      [label, ...options].join(" "),
    )
  )
    return;
  return {
    id,
    label: label.trim(),
    kind: "select",
    required: false,
    options: options.map((x) => x.trim()),
  };
}

// Some requests state an entire registration schema in named slots. The
// display label, storage identifier and ordered option values are independent.
function declaredSelect(request: string): Field | undefined {
  const line = request.trim().replace(/[.!]$/, "");
  if (
    unsafe.test(line) ||
    /\b(?:draft|example|previous|past|earlier|other|different|only|might|staff|existing|replace|mandatory|not)\b|\?/i.test(
      line,
    )
  )
    return;
  const kind =
    "(?:select (?:question|field|menu|control)|single[- ](?:select|choice) (?:field|dropdown)|selector|dropdown)";
  const action =
    "(?:(?:(?:please )?(?:add|create|include|introduce) |(?:the|our) [\\p{L} -]{2,45} (?:approved|confirmed) )(?:(?:the|a|an|new|optional|registration) )*|optional |(?:my|our|the) (?:extension|addition) to [\\p{L}][\\p{L} '’\\-]{0,70}form is an? optional )";
  const header = new RegExp(
    "^" +
      action +
      kind +
      "(?: (?:on|to|for) (?:the |our )?(?:workshop |registration |signup )?form| (?:agreed|approved) by the [\\p{L} -]{2,45})?\\s*[:;.]\\s*",
    "iu",
  ).exec(line);
  if (!header) return;
  let optional = /\boptional\b/i.test(header[0]);
  const rest = line
    .slice(header[0].length)
    .replace(
      /(?:^|[.;]\s*)(?:people|registrants|attendees) (?:can|may) (?:skip (?:it|this question)|leave (?:it|this question) blank)(?=[.;]|$)/gi,
      () => {
        optional = true;
        return "";
      },
    );
  if (!optional || /\brequired\b/i.test(rest)) return;
  const fields = rest.replace(
    /^(?:give it |use |enter )(?=(?:(?:the|its) )?(?:field )?(?:id|identifier|key|label|options|choices)\b)/i,
    "",
  );
  const markers = [
    ...fields.matchAll(
      /(?:^|(?:,|;|\.)\s*(?:and )?|\s+and )(?:(?:the|its) )?(?:field )?(identifier|ID|key|label|(?:ordered )?(?:answers|choices|options|items)|menu, from top to bottom,)(?=\s|[:=]|$)\s*(?:[:=]\s*|(?:(?:is|are|should be) )?)/gi,
    ),
  ];
  if (markers.length !== 3 || markers[0].index !== 0) return;
  const slots = new Map<string, string>();
  for (const [i, marker] of markers.entries()) {
    const key = /^(?:ID|identifier|key)$/i.test(marker[1])
      ? "id"
      : /^label$/i.test(marker[1])
        ? "label"
        : "options";
    if (slots.has(key)) return;
    const value = fields
      .slice(marker.index + marker[0].length, markers[i + 1]?.index)
      .trim();
    slots.set(key, value);
  }
  const id = slots.get("id"),
    label = slots.get("label"),
    list = slots.get("options");
  if (!id || !/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(id) || !label || !list)
    return;
  const options = list
    .replace(/,? in (?:that |this )?(?:order|sequence)$/i, "")
    .split(/\s*(?:,|\|)\s*/);
  if (
    options.length < 2 ||
    options.length > 12 ||
    ![label, ...options].every(
      (s) =>
        /^[\p{L}\p{N}][\p{L}\p{N} '’\-]{0,44}$/u.test(s) &&
        !/\b(?:and|or|but|then|also|shall|please|keep|set|must|omit|instead|except|for|with)\b/i.test(
          s,
        ),
    )
  )
    return;
  return { id, label, options, required: false, kind: "select" };
}

export function conflictsWithRequestedField(
  request: string,
  field: Field,
  supportsDeclarations = false,
) {
  const expected =
    fieldEdit(request) ??
    (supportsDeclarations ? declaredSelect(request) : undefined);
  if (!expected) {
    if (
      supportsDeclarations &&
      /\b(?:dropdown|select (?:question|field|menu|control)|selector)\b/i.test(
        request,
      )
    ) {
      const keys = [
        ...request.matchAll(
          /(?:^|[,:;.])\s*(?:field )?(?:id|identifier|key)\b\s*(?:[:=]\s*)?([^,;.\n]*)/gi,
        ),
      ];
      if (keys.length > 1) return true;
      if (keys.length === 1) {
        const value = keys[0][1].trim().replace(/^[`"'“]|[`"'”]$/g, "");
        if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(value) || field.id !== value)
          return true;
      }
    }
    const id = statedFieldId(request, supportsDeclarations);
    return id !== undefined && id !== field.id;
  }
  return (
    expected.id !== field.id ||
    expected.label !== field.label ||
    expected.options.length !== field.options.length ||
    expected.options.some((value, index) => value !== field.options[index])
  );
}

const labels: Record<Numeric, RegExp> = {
  capacity:
    /^(?:(?:total|overall|maximum|workshop|session|event|room|attendance|participant|registration|headcount) )*(?:capacity|headcount|attendance limit|headcount limit|registration limit|seat limit|number of (?:seats|places)|attendance|registration)$/,
  freePlaces:
    /^(?:(?:number|allocation|count|quota|allowance) of )?(?:(?:workshop|session|new|total|current) )*(?:free|no-charge|sponsored|complimentary|grant-funded)[ -](?:(?:workshop|registration|ticket) )?(?:places?|seats?|spots?|registrations?|tickets?)(?: (?:allocation|count|quota|allowance|limit))?$|^(?:(?:free|complimentary|sponsored) (?:allocation|quota|allowance))$/,
  expenseCents:
    /^(?:(?:total|overall|entire|whole|combined|all-in|planned|workshop|session|event|new|current|approved|budgeted|full) )*(?:planned[- ]expense|expense|expenses|cost|costs|budget|expenditure)(?: (?:figure|estimate|plan|planning|total))?$/,
};
function fieldLabel(phrase: string): Numeric | undefined {
  const normalized = phrase
    .toLowerCase()
    .trim()
    .replace(/^(?:the|our|this) /, "")
    .replace(/^(?:workshop|session|event)['’]s /, "")
    .replace(/ (?:field|setting)$/, "");
  return (Object.keys(labels) as Numeric[]).find((key) =>
    labels[key].test(normalized),
  );
}
const background: Record<Numeric, RegExp[]> = {
  capacity: [
    /^(?:(?:this|that|the limit) includes (?:both |all )?(?:paid|free|sponsored)(?: and (?:paid|free|sponsored))? (?:places|seats|participants)|(?:both |all )?(?:paid|free|sponsored)(?: and (?:paid|free|sponsored))? (?:places|seats|participants) (?:count|are included)(?: (?:in|towards?) (?:the|that) (?:limit|total))?)$/i,
  ],
  freePlaces: [
    /^(?:(?:keep|leave|without changing) (?:the )?(?:overall |total )?capacity (?:alone|unchanged|fixed)|no one is asking for a larger room)$/i,
    /^the [a-z ]+ (?:is keeping|keeps) (?:its|the) (?:previously agreed |existing )?ticket price (?:for (?:the )?other seats|unchanged)$/i,
    /^the [a-z ]+ (?:approved|agreed to) (?:more |the )?(?:bursaries|sponsored places|grants|free places)$/i,
  ],
  expenseCents: [
    /^(?:this|that|the total|the figure|the amount) (?:already )?(?:includes|covers) (?:the )?(?:room|venue|equipment|supplies|materials|rental|staff|labor)(?:,? (?:and )?(?:the |all the )?(?:room|venue|equipment|supplies|materials|rental|staff|labor))*(?: already)?$/i,
    /^the [a-z ]+ (?:has |have )?(?:summed|totaled|added up) (?:the )?(?:room|venue|materials|equipment|rental)(?:,? (?:and )?(?:all (?:the )?|the )?(?:room|venue|materials|equipment|rental))*$/i,
    /^(?:(?:the|our) (?:earlier|old|draft|previous) (?:planning figure|plan|estimate) (?:is|was) (?:out of date|obsolete|incomplete)|that['’]s the entire workshop bill)$/i,
  ],
};
const genericBackground =
  /^(?:that is (?:the|my) request|nothing else (?:needs (?:revision|changing)|changes)|keep(?:ing)? (?:the )?(?:ticket prices|existing quotes|other settings|registration questions) (?:unchanged|as they are))$/i;

function numericAction(
  sentence: string,
  spec: Spec,
): { op: Extract<Op, { op: "set" }>; target: Numeric } | undefined {
  let line = polite(sentence).replace(
    /^(?:for this workshop|for this session|on the registration form),\s*/i,
    "",
  );
  if (unsafe.test(line)) return;
  const tokens = citedMoney(line, line);
  if (tokens.length > 1) return;
  let marker: string, value: number;
  if (tokens.length === 1) {
    marker = tokens[0].literal;
    value = tokens[0].cents;
  } else {
    const counts = [
      ...line.matchAll(/(?<![.,$\d-])\b(0|[1-9]\d{0,4})\b(?![.,]\d)/g),
    ];
    if (counts.length !== 1) return;
    marker = counts[0][0];
    value = Number(marker);
  }
  if (line.split(marker).length !== 2) return;
  line = line.replace(marker, "@");
  const tail =
    /,?\s+(?:including both (?:paid and free|free and paid) (?:places|seats)|without changing (?:the )?total capacity|after the invoice correction)$/i;
  line = line.replace(tail, "").trim();
  const forms = [
    /^(set|update|change|adjust|raise|increase|reduce|lower|move|record|cap|limit) (.+?) (?:to|at) @$/i,
    /^(replace) (.+?) with @$/i,
    /^(?:use|enter|store|put|set|record) @ (?:as|for|in|into) (.+)$/i,
    /^(?:reserve|allocate|offer|set aside) @ ((?:free|no-charge|sponsored|complimentary) (?:places|seats|spots|tickets))(?: (?:from|within) (?:the |our )?(?:existing|current) (?:workshop )?capacity)?$/i,
  ];
  for (const [index, re] of forms.entries()) {
    const match = re.exec(line);
    if (!match) continue;
    const phrase = match[index < 2 ? 2 : 1];
    const target = fieldLabel(phrase);
    // A bare registration is a record. A request must identify the total,
    // an attendance limit, or explicitly cap registration before editing capacity.
    if (
      target === "capacity" &&
      /^(?:(?:the|our) )?(?:registration|attendance)$/i.test(phrase) &&
      !/^(?:cap|limit)$/i.test(match[1])
    )
      continue;
    if (
      !target ||
      (target === "expenseCents" &&
        !/\b(?:planned|total|overall|whole|full|workshop|event|session|all-in|combined)\b/i.test(
          match[index < 2 ? 2 : 1],
        )) ||
      (target === "expenseCents") !== (tokens.length === 1) ||
      (index === 3 && target !== "freePlaces")
    )
      continue;
    const action = index === 0 ? match[1].toLowerCase() : "";
    if (
      (/^(?:raise|increase)$/.test(action) && value <= spec[target]) ||
      (/^(?:reduce|lower)$/.test(action) && value >= spec[target]) ||
      value === spec[target]
    )
      return;
    return { op: { op: "set", target, value }, target };
  }
}

function quotedTitle(parts: string[]) {
  let title: string | undefined;
  for (const part of parts) {
    const action =
      /^(?:rename (?:this |the |our )?(?:workshop|session|event)(?: to)?|(?:set|change|update|replace) (?:the |our )?(?:public |new )?(?:workshop |session |event )?(?:name|title) (?:to|with))\s+["“]([^"“”\r\n]{1,100})["”]$/i.exec(
        polite(part),
      );
    if (
      action &&
      !title &&
      /\p{L}/u.test(action[1]) &&
      action[1].trim() === action[1]
    )
      title = action[1];
    else if (
      !/^(?:the [a-z ]{1,45} (?:has |have )?(?:confirmed|approved|verified) (?:that |the )?(?:exact )?(?:spelling|wording)|(?:please )?keep the registration questions (?:as they are|unchanged))$/i.test(
        part,
      )
    )
      return;
  }
  return title;
}

export function assignedWorkshopField(
  request: string,
  sources: readonly Source[],
  spec: Spec,
  supportsDeclarations = false,
): Proposal | undefined {
  const original = sources.at(-1);
  if (
    !original?.id.startsWith("request-") ||
    original.truncated ||
    original.text !== request ||
    request.length > 320 ||
    sources.slice(0, -1).some((s) => s.id !== "brief")
  )
    return;
  const field =
    fieldEdit(request) ??
    (supportsDeclarations ? declaredSelect(request) : undefined);
  if (field && !spec.fields.some((f) => f.id === field.id))
    return result({ op: "addField", field }, original, request);
  const parts = clauses(request);
  if (!parts.length || parts.length > 3) return;
  const title = quotedTitle(parts);
  if (title && title !== spec.title)
    return result(
      { op: "set", target: "title", value: title },
      original,
      request,
    );
  const edits = parts.map((part) => numericAction(part, spec));
  const index = edits.findIndex(Boolean),
    edit = edits[index];
  if (!edit || edits.filter(Boolean).length !== 1) return;
  if (
    !parts.every(
      (part, i) =>
        i === index ||
        genericBackground.test(part) ||
        background[edit.target].some((re) => re.test(part)),
    )
  )
    return;
  return result(edit.op, original, request);
}
