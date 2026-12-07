import { citedMoney } from "./money-request.ts";
import type { Output } from "./ai.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Proposal = Extract<Output, { kind: "proposal" }>;

export function unsupportedFormChange(request: string) {
  const text = request.replace(
    /"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<!\w)'[^'\n]+'(?!\w)/g,
    "quoted value",
  );
  return (
    /^(?:(?:please|could you|can you) )?(?:add|create|require|include) (?:an? |the )?(?:required |optional )?(?:signature (?:pad|box)|file upload|file attachment)\b/i.test(
      text,
    ) ||
    /^(?:please )?(?:let|allow) (?:people|registrants|attendees|participants) (?:to )?(?:leave|submit) (?:the |their )?(?:existing |built-in )?(?:name|email) (?:field |input )?(?:blank|empty)\b/i.test(
      text,
    ) ||
    /^(?:i (?:only )?want to |please )?(?:rename|relabel|remove|hide) (?:the )?(?:existing|built-in) [\w -]{1,60} (?:label|field|control)\b/i.test(
      text,
    )
  );
}

function optionalDropdown(request: string) {
  return (
    /\b(?:optional|non-required|skippable|(?:let|allow) \w+ (?:to )?skip)\b/i.test(
      request,
    ) &&
    /\b(?:dropdown|selector|menu|select field)\b/i.test(request) &&
    !/\b(?:mandatory|must answer|cannot skip|change the existing|rename the existing)\b/i.test(
      request,
    )
  );
}

// A provider can serialize the same optional selector as a JSON object. Keep
// only the exact public operation's information, and reject any additional key.
export function fieldEnvelope(
  value: unknown,
  request: string,
): string[] | undefined {
  if (!optionalDropdown(request)) return;
  if (Array.isArray(value)) {
    if (
      value.length >= 3 &&
      value.length <= 13 &&
      value.every((v) => typeof v === "string")
    )
      return value;
    return;
  }
  if (typeof value !== "string" || value.length > 1600) return;
  let field: unknown;
  try {
    field = JSON.parse(value);
  } catch {
    return;
  }
  if (Array.isArray(field) && field.length === 1) [field] = field;
  if (!field || typeof field !== "object" || Array.isArray(field)) return;
  const data = field as Record<string, unknown>;
  if (
    !Object.keys(data).every((k) =>
      ["type", "label", "options", "required", "optional"].includes(k),
    ) ||
    !["dropdown", "select"].includes(String(data.type)) ||
    typeof data.label !== "string" ||
    ("optional" in data && data.optional !== true) ||
    ("required" in data && data.required !== false) ||
    !Array.isArray(data.options) ||
    data.options.length < 2 ||
    data.options.length > 12 ||
    !data.options.every((v) => typeof v === "string")
  )
    return;
  return [data.label, ...data.options];
}

// For the alternate encoding, require all listed options. When its list cannot
// be identified precisely, ask the contributor instead of dropping an option.
export function listedOptionsMatch(quote: string, options: readonly string[]) {
  const list =
    /\b(?:lists?|choices (?:should read|are)|options are|with)\s+(.+?)(?:, in that order| as the choices)?[.!]?$/i.exec(
      quote,
    );
  if (!list) return false;
  const tokens = list[1].split(/\s*,\s*(?:and\s+)?|\s+(?:then|and|or)\s+/i);
  return (
    tokens.length === options.length && tokens.every((v, i) => v === options[i])
  );
}

function escape(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
// Bind a document noun to a unique selected source. In a room the visible
// title can differ from the database id; fixtures can use a readable id.
export function lookupSource(
  request: string,
  sources: readonly Source[],
  titles?: ReadonlyMap<string, string>,
) {
  if (!/\b(?:specified|printed|using|from|according to)\b/i.test(request))
    return;
  const docs = sources
    .slice(0, -1)
    .filter(
      (s) =>
        !s.truncated &&
        [s.id.replace(/[-_]/g, " "), titles?.get(s.id)].some(
          (label) =>
            label &&
            new RegExp(
              "\\b(?:in|on|from|using|to) (?:the |our )?" +
                escape(label) +
                "\\b",
              "i",
            ).test(request),
        ),
    );
  return docs.length === 1 ? docs[0] : undefined;
}

export function confirmedExpense(
  request: string,
  proposal: Proposal,
  sources: readonly Source[],
  titles?: ReadonlyMap<string, string>,
) {
  if (proposal.ops.length !== 1 || proposal.refs.length !== 1) return false;
  const [op] = proposal.ops,
    [ref] = proposal.refs;
  if (op.op !== "set" || op.target !== "expenseCents") return false;
  const source = sources.find((s) => s.id === ref.sourceId);
  if (!source || source.truncated) return false;
  const amounts = citedMoney(source.text, ref.quote);
  if (amounts.length !== 1 || amounts[0].cents !== op.value) return false;
  const marked = ref.quote.replace(amounts[0].literal, "AMOUNT");
  if (source === sources.at(-1)) {
    return (
      ref.quote === request &&
      /^(?:please )?(?:enter|set|record|use) AMOUNT as (?:the |our )?(?:(?:total|forecast|planned|workshop|approved) )*(?:cost|expense)[.!]?$/i.test(
        marked,
      )
    );
  }
  const doc = lookupSource(request, sources, titles);
  if (
    doc !== source ||
    !/^(?:please )?(?:update|set|record) (?:the |our )?(?:workshop |planned )?(?:expense|cost) (?:using|from) (?:the )?(?:approved |final |total )+(?:figure|amount|cost|expense) (?:on|in|from) (?:the |our )?[\w -]+[.!]?$/i.test(
      request,
    )
  )
    return false;
  const parts = doc.text
    .split(/(?<=[.!?])\s+|[;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    parts.filter((p) => p === ref.quote).length === 1 &&
    /^(?:the )?(?:(?:approved|final|total) )+(?:workshop )?(?:expense|cost) (?:is|was) AMOUNT[.!]?$/i.test(
      marked,
    ) &&
    parts
      .filter((p) => p !== ref.quote)
      .every((p) => {
        const values = citedMoney(doc.text, p);
        return (
          values.length === 1 &&
          /^(?:the )?(?:original|previous|old) (?:forecast|estimate|cost|expense) was AMOUNT[.!]?$/i.test(
            p.replace(values[0].literal, "AMOUNT"),
          )
        );
      })
  );
}
