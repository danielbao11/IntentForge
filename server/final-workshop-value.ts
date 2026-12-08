import type { Op, Spec } from "../packages/semantic-engine/types.ts";
import { citedMoney } from "../packages/semantic-engine/quoted-usd.ts";
import { validateOp } from "../packages/semantic-engine/validation.ts";
import type { Output } from "./ai.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Proposal = Extract<Output, { kind: "proposal" }>;
type Target = "capacity" | "freePlaces" | "expenseCents" | "title";

// These are semantic slots of the workshop schema. A bare number, invoice line,
// seat subset, idea, or title in running prose does not constitute a final row.
const field: Record<Target, RegExp> = {
  capacity:
    /^(?:(?:overall|total|workshop|session|room) )*(?:capacity|headcount|attendance limit|seat limit)$/,
  freePlaces:
    /^(?:(?:count|number|allocation) of )?(?:free|complimentary|sponsored|no-charge)[ -](?:workshop )?(?:seats|places|registrations|allocation)(?: (?:count|allocation))?$/,
  expenseCents:
    /^(?:(?:total|planned|full|whole|combined|overall|workshop|event|session)[ -])+(?:costs?|expenses?|expenditure|budget)(?: total)?$|^(?:cost|expense) total$/,
  title: /^(?:public |workshop |session |event )+(?:title|name)$/,
};
const fieldName = (s: string) =>
  (Object.keys(field) as Target[]).find((k) =>
    field[k].test(
      s
        .trim()
        .toLowerCase()
        .replace(/^(?:the |our )/, ""),
    ),
  );
const split = (s: string) =>
  s
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((c) => c.trim());
const clean = (s: string) => s.replace(/[.!?]$/, "").trim();

function cell(
  target: Target,
  value: string,
  line: string,
  spec: Spec,
): Extract<Op, { op: "set" }> | undefined {
  let op: Extract<Op, { op: "set" }>;
  if (target === "title") {
    if (
      !/^[\p{L}][\p{L}\p{N} &'’-]{0,89}$/u.test(value) ||
      /\b(?:conditional|if|unless|provisional|withdrawn|only|tentative|draft|maybe)\b/i.test(
        value,
      )
    )
      return;
    op = { op: "set", target, value };
  } else if (target === "expenseCents") {
    const tokens = citedMoney(line, line);
    if (tokens.length !== 1 || tokens[0].literal !== value) return;
    op = { op: "set", target, value: tokens[0].cents };
  } else {
    if (!/^\d{1,5}$/.test(value)) return;
    op = { op: "set", target, value: Number(value) };
  }
  try {
    validateOp(op);
  } catch {
    return;
  }
  if (op.value === spec[target]) return;
  return op;
}

// Resolve a reference only when the request commands one registered field from
// one explicitly named source, and the selected document contains one final
// declaration for that field. Documents cannot request edits on their own.
export function namedFinalValue(
  request: string,
  sources: readonly Source[],
  spec: Spec,
  titles?: ReadonlyMap<string, string>,
): Proposal | undefined {
  const original = sources.at(-1);
  if (
    !titles ||
    !original?.id.startsWith("request-") ||
    original.text !== request ||
    original.truncated ||
    request.length > 320
  )
    return;
  const parts = split(request).map(clean);
  if (
    parts.length > 2 ||
    /\b(?:if|unless|maybe|pending|may|might|assuming|staff|discount|student|per (?:attendee|seat|day)|only if)\b/i.test(
      request,
    )
  )
    return;
  const named = sources
    .slice(0, -1)
    .filter(
      (s) =>
        s.id !== "brief" &&
        titles.get(s.id) &&
        parts[0].toLowerCase().includes(titles.get(s.id)!.toLowerCase()),
    );
  if (named.length !== 1 || named[0].truncated) return;
  const source = named[0],
    title = titles.get(source.id)!;
  const text = parts[0]
    .toLowerCase()
    .replace(title.toLowerCase(), "@")
    .replace(/^please /, "");
  const action =
    /^(?:use|enter|record|take|set|apply) (?:the )?(?:(?:signed,? |final |approved |confirmed )+)?(.+?) (?:from|on|in) (?:the )?@(?: (?:as (?:the |our )?(.+)|for (?:this|our) workshop))?$/.exec(
      text,
    );
  const rename =
    /^rename (?:the|our|this) workshop to the (?:approved|final) (?:title|name) (?:recorded |printed |listed )?(?:on|in) (?:the )?@$/.test(
      text,
    );
  const target = rename ? "title" : action && fieldName(action[1]);
  if (!target || (action?.[2] && fieldName(action[2]) !== target)) return;
  if (
    parts[1] &&
    !/^(?:the (?:old|former) (?:name|title|range|estimate) (?:appears as|is) background|the (?:preliminary|old) (?:range|estimate) (?:on the sheet )?is obsolete|don['’]t add the already included deposit again)\b[.]?$/i.test(
      parts[1],
    )
  )
    return;
  let selected: { op: Extract<Op, { op: "set" }>; quote: string } | undefined;
  for (const literal of split(source.text)) {
    const line = clean(literal);
    if (line.toLowerCase() === title.toLowerCase()) continue;
    if (
      /^(?:withdrawn (?:earlier |old )?(?:working )?(?:entry|name|estimate): [\p{L}\p{N} $.,-]{1,70}|those (?:possibilities|options|figures) are obsolete|initially considered the range \d{1,5} (?:to|through|[-–]) \d{1,5} while awaiting (?:approval|inspection))$/iu.test(
        line,
      )
    )
      continue;
    const record =
      /^(?:final|approved|confirmed|authorized|signed) (.+?)\s*:\s*(.+)$/i.exec(
        line,
      );
    if (!record || fieldName(record[1]) !== target || selected) return;
    const value = record[2].trim();
    const op = cell(target, value, line, spec);
    if (!op) return;
    selected = { op, quote: literal };
  }
  if (!selected) return;
  return {
    kind: "proposal",
    interpretation:
      "Use the final " +
      (target === "expenseCents"
        ? "planned expense"
        : target === "freePlaces"
          ? "free-place count"
          : target) +
      " in the selected source.",
    ops: [selected.op],
    refs: [
      { sourceId: original.id, quote: request },
      { sourceId: source.id, quote: selected.quote },
    ],
  };
}

// The source row and the actor's request each supply one half of the
// assignment. Resolve a titled record only if both halves select one field.
const roles: Record<Target, RegExp> = {
  expenseCents:
    /\b(?:planned|combined|running|total|overall|session|workshop|event|whole)[ -](?:running )?(?:costs?|expenses?|expenditure|budget)|\bexpense (?:plan|estimate)|\bwhat (?:the|this|our) workshop costs\b/i,
  capacity:
    /\b(?:capacity|headcount|attendance limit|total (?:places|seats)|seat limit)\b/i,
  freePlaces:
    /\b(?:free|complimentary|sponsored|funded|no-charge)[ -](?:(?:place|seat)[ -])?(?:places?|seats?|tickets?|quota|count|allocation|allowance)\b/i,
  title:
    /\b(?:(?:workshop|session|event|public|new) (?:title|name)|rename (?:the|this|our) workshop)\b/i,
};
const recordLabel = (label: string): Target | undefined => {
  const normalized = label.trim().toLowerCase();
  const base = fieldName(normalized);
  if (base) return base;
  if (
    /^(?:total|overall|maximum) registration (?:capacity|limit)$/.test(
      normalized,
    )
  )
    return "capacity";
  if (
    /^(?:full|total|combined|overall) cost (?:to (?:run|hold)|of (?:running|holding)) (?:the |our )?(?:entire |whole )?(?:workshop|event|session)$/.test(
      normalized,
    )
  )
    return "expenseCents";
};
export function adoptedRecordValue(
  request: string,
  sources: readonly Source[],
  spec: Spec,
  titles?: ReadonlyMap<string, string>,
): Proposal | undefined {
  const original = sources.at(-1);
  if (
    !titles ||
    !original?.id.startsWith("request-") ||
    original.text !== request ||
    original.truncated ||
    request.length > 320
  )
    return;
  const docs = sources.slice(0, -1).filter((s) => s.id !== "brief");
  if (docs.length !== 1 || docs[0].truncated) return;
  const [doc] = docs;
  const title = titles.get(doc.id);
  const words = (x: string) =>
    " " +
    x
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim() +
    " ";
  if (!title || !words(request).includes(words(title))) return;
  const clauses = split(request);
  if (
    clauses.length > 3 ||
    /[0-9$€£?"“”]|\b(?:if|unless|also|additionally|later|consider|never|not approved|only after|hold off|calculate|compare|explore|summarize|why|not yet|would it|could be|may|example|illustration|merely|reference only|ignore|do not|don't|wait until|withdraw|staff only|tentative|unapproved|unresolved|possibly|pending)\b/i.test(
      request,
    )
  )
    return;
  const action = clauses.filter((line) =>
    /^(?:please )?(?:set|adopt|apply|use|update|enter|record|revise|take|rename|bring)\b/i.test(
      line,
    ),
  );
  if (
    action.length !== 1 ||
    /\band (?:then )?(?:change|set|update|remove|offer|enable|disable|increase|decrease|add|send)\b/i.test(
      request,
    ) ||
    /\b(?:email|export|send|invite|charge|print|create|delete|remove|add|show|ask|compare|preview)\b/i.test(
      request,
    )
  )
    return;
  // An ordinary correction can explicitly preserve another field. Ignore
  // only a self-contained unchanged-field statement, not a second edit.
  const operative = clauses
    .filter(
      (c) =>
        !/^the (?:room limit|ticket price|total capacity) (?:is|remains) (?:unchanged|unaffected)[.!]?$/i.test(
          c,
        ),
    )
    .join(" ");
  const targets = (Object.keys(roles) as Target[]).filter((t) =>
    roles[t].test(operative),
  );
  if (
    targets.length !== 1 ||
    !/\b(?:from|in|on|using|recorded|marked|signed|approved|adopted|gives|confirms|reported|according to|into line with)\b/i.test(
      operative,
    )
  )
    return;
  const [target] = targets;
  const rows = split(doc.text);
  let selected: { op: Extract<Op, { op: "set" }>; quote: string } | undefined;
  for (const [i, quote] of rows.entries()) {
    const line = clean(quote);
    if (
      words(line) === words(title) ||
      /^(?:final|approved|adopted|confirmed) (?:decision|resolution|figure|total|value)$/i.test(
        line,
      )
    )
      continue;
    if (
      /^(?:former proposal, now struck out|withdrawn earlier working entry|obsolete estimate|superseded estimate): [\p{L}\p{N} $.,’'-]{1,70}$/iu.test(
        line,
      )
    )
      continue;
    const attribution =
      /^prepared for the ([\p{L} '’-]{2,65}) (?:class|session|workshop) by (?:the|our) [\p{L} -]{2,50}$/iu.exec(
        line,
      );
    if (attribution) {
      // A different class's signed total may be perfectly valid for that
      // class. It cannot silently become a fact about the current workshop.
      if (!words(request + " " + spec.title).includes(words(attribution[1])))
        return;
      continue;
    }
    const receipt =
      /^(?:(?:approved|adopted|confirmed|signed|ratified|authorized)(?: by (?:the|our) [\p{L} -]{2,42}?)?(?: for (?:this|the current) (?:workshop|session|class|event))?:\s*)(.+)$/iu.exec(
        line,
      );
    const heading =
      i > 0 &&
      /^(?:final|approved|adopted|confirmed) (?:decision|resolution|figure|total|value)$/i.test(
        clean(rows[i - 1]),
      );
    if (!receipt && !heading) return;
    const assignment = /^(.+?)(?:\s*:\s*|\s+(?:is|stands at)\s+)(.+)$/.exec(
      receipt ? receipt[1] : line,
    );
    if (!assignment || recordLabel(assignment[1]) !== target || selected)
      return;
    const op = cell(target, assignment[2].trim(), line, spec);
    if (!op) return;
    selected = { op, quote };
  }
  if (!selected) return;
  return {
    kind: "proposal",
    interpretation: "Use the adopted workshop setting from " + title + ".",
    ops: [selected.op],
    refs: [
      { sourceId: original.id, quote: request },
      { sourceId: doc.id, quote: selected.quote },
    ],
  };
}
