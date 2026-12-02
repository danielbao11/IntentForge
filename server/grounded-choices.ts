import type { NumericTarget } from "../packages/semantic-engine/types.ts";
import { caps } from "../packages/semantic-engine/validation.ts";

type Source = { id: string; text: string };
export type GroundedChoice = {
  text: string;
  op: { op: "set"; target: NumericTarget; value: number };
  ref: { sourceId: string; quote: string };
};

const count = String.raw`(?:0|[1-9]\d{0,4})`;
const amount = String.raw`\$(?:\d{1,3}(?:,\d{3})+|0|[1-9]\d{0,6})(?:\.\d{1,2})?`;
const seats = String.raw`(?:places?|seats?|tickets?)`;
const action = String.raw`(?:set|update|change|revise|adjust|raise|lower|increase|reduce|decrease)`;
const qualifier = String.raw`(?:(?:planned|updated|revised|new|total|workshop|event)\s+)*`;

type Pattern = { target: NumericTarget; pattern: RegExp };
function form(
  target: NumericTarget,
  prefix: string,
  unit: string,
  suffix = "",
): Pattern {
  const values = `(?<values>${unit}(?:\\s+or\\s+${unit}){0,2})`;
  return { target, pattern: new RegExp(`^${prefix}${values}${suffix}$`, "i") };
}

// Match whole affirmative sentences. Numbers in other clauses, examples,
// dates, policy text and comparisons cannot become an operation by proximity.
const formSubject = String.raw`(?:${action}\s+)?(?:the\s+|our\s+)?`;
const assignment = String.raw`\s*(?:to|at|is|are|equals|=|:)\s*`;
const forWorkshop = String.raw`(?:\s+for\s+(?:this|the|our)\s+(?:workshop|event))?`;
const forms: Pattern[] = [
  form(
    "freePlaces",
    String.raw`(?:reserve|allocate|offer|provide|set\s+(?:the\s+)?(?:workshop|event)\s+to)\s+`,
    count,
    String.raw`\s+free\s+${seats}${forWorkshop}`,
  ),
  form(
    "freePlaces",
    formSubject +
      String.raw`(?:free\s+(?:allocation|${seats}(?:\s+(?:allocation|count))?))` +
      assignment,
    count,
    String.raw`(?:\s+(?:free\s+)?${seats})?`,
  ),
  form(
    "capacity",
    formSubject +
      String.raw`(?:${qualifier}(?:capacity|seat\s+limit))` +
      assignment,
    count,
    String.raw`(?:\s+(?:total\s+)?(?:seats?|places?))?`,
  ),
  form(
    "capacity",
    String.raw`(?:(?:this|the|our)\s+(?:workshop|event)\s+has|set\s+(?:the\s+)?(?:workshop|event)\s+to)\s+`,
    count,
    String.raw`\s+total\s+(?:seats?|places?)`,
  ),
  form(
    "priceCents",
    formSubject +
      String.raw`(?:${qualifier}(?:(?:paid\s+)?ticket\s+(?:price|quote)|paid\s+tickets?))` +
      assignment,
    amount,
    String.raw`(?:\s+(?:each|per\s+(?:paid\s+)?ticket))?`,
  ),
  form(
    "priceCents",
    String.raw`charge\s+`,
    amount,
    String.raw`\s+(?:per|for\s+each|a)\s+(?:paid\s+)?ticket`,
  ),
  form(
    "expenseCents",
    formSubject +
      String.raw`(?:${qualifier}(?:expenses?|costs?)(?:\s+estimate)?)` +
      assignment,
    amount,
  ),
];
const directives =
  /^(?:set|update|change|revise|adjust|raise|lower|increase|reduce|decrease|reserve|allocate|offer|provide|charge)\s/i;
const sourceInstruction =
  /[.!]\s*cite (?:the )?(?:supporting|relevant) (?:sentence|passage|quote) from (?:the )?([a-z0-9][a-z0-9_.:-]{0,95}) source[.!]?$/i;
const qualified =
  /\b(?:not|never|avoid|cancelled|canceled|withdrawn|superseded|ignore|obsolete|formerly|previously|hypothetical|unless|if|maybe|might|perhaps|example)\b|n['’]t\b/i;

function parse(sentence: string) {
  const clause = sentence
    .replace(/[.!]$/, "")
    .replace(/^please\s+/i, "")
    .trim();
  for (const { target, pattern } of forms) {
    const values = pattern.exec(clause)?.groups?.values;
    if (!values) continue;
    const parsed = values.split(/\s+or\s+/i).map((token) => {
      if (!token.startsWith("$")) return Number(token);
      const [whole, fraction = ""] = token
        .slice(1)
        .replaceAll(",", "")
        .split(".");
      return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    });
    if (
      parsed.some(
        (n) =>
          !Number.isSafeInteger(n) ||
          n > caps[target] ||
          (target === "capacity" && n === 0),
      )
    )
      return;
    return { target, values: [...new Set(parsed)] };
  }
}

const labels: Record<NumericTarget, string> = {
  freePlaces: "Free places",
  capacity: "Total capacity",
  priceCents: "Paid ticket price",
  expenseCents: "Planned expense",
};
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function buildGroundedChoices(
  request: string,
  sources: readonly Source[],
): GroundedChoice[] {
  if (
    typeof request !== "string" ||
    request.length > 800 ||
    !Array.isArray(sources) ||
    sources.length > 8
  )
    return [];
  const input = request.trim();
  const citation = sourceInstruction.exec(input);
  const instruction = (
    citation ? input.slice(0, citation.index) : input
  ).trim();
  if (!directives.test(instruction.replace(/^please\s+/i, ""))) return [];
  const wanted = parse(instruction);
  if (!wanted) return [];

  const seenIds = new Set<string>();
  const choices = new Map<number, GroundedChoice>();
  for (const source of sources) {
    if (
      !source ||
      typeof source.id !== "string" ||
      !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(source.id) ||
      seenIds.has(source.id)
    )
      return [];
    seenIds.add(source.id);
    // The authority creates request-* sources for attribution. This menu needs
    // a second, versioned source; the initial request cannot corroborate itself.
    if (
      source.id.startsWith("request-") ||
      (citation && citation[1] !== source.id)
    )
      continue;
    if (
      typeof source.text !== "string" ||
      source.text.length > 1600 ||
      qualified.test(source.text)
    )
      continue;
    for (const piece of source.text.split(/(?<=[.!?])\s+|[\r\n]+/)) {
      const quote = piece.trim();
      if (quote.length > 320) continue;
      const readback = parse(quote);
      if (!readback || readback.target !== wanted.target) continue;
      for (const value of readback.values) {
        if (!wanted.values.includes(value) || choices.has(value)) continue;
        const dollars =
          wanted.target === "expenseCents" || wanted.target === "priceCents";
        choices.set(value, {
          text:
            labels[wanted.target] +
            " — " +
            (dollars ? usd.format(value / 100) : String(value)),
          op: { op: "set", target: wanted.target, value },
          ref: { sourceId: source.id, quote },
        });
      }
    }
  }
  // Do not silently narrow a request that explicitly offers several values.
  if (choices.size !== wanted.values.length) return [];
  return wanted.values.map((value) => choices.get(value)!);
}
