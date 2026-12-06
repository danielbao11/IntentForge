import { citedMoney } from "./money-request.ts";
import type { NumericTarget, Op } from "../packages/semantic-engine/types.ts";
import { caps } from "../packages/semantic-engine/validation.ts";

type Source = { id: string; text: string; truncated?: boolean };
export type GroundedChoice = {
  text: string;
  op: { op: "set"; target: NumericTarget; value: number };
  ref: { sourceId: string; quote: string };
};

const count = String.raw`(?:0|[1-9]\d{0,4})`;
const decimal = String.raw`(?:\d{1,3}(?:,\d{3})+|0|[1-9]\d{0,6})(?:\.\d{1,2})?`;
const amount = String.raw`(?:\$${decimal}|USD\s+${decimal}|${decimal}\s+(?:dollars?|USD))`;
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
    String.raw`(?:reserve|allocate|offer|provide|set\s+aside|set\s+(?:the\s+)?(?:workshop|event)\s+to)\s+`,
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

function numericValue(token: string) {
  if (/^\d+$/.test(token)) return Number(token);
  const [whole, fraction = ""] = token.replace(/[^0-9.]/g, "").split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

function parse(sentence: string) {
  const clause = sentence
    .replace(/[.!]$/, "")
    .replace(/^please\s+/i, "")
    .trim();
  for (const { target, pattern } of forms) {
    const values = pattern.exec(clause)?.groups?.values;
    if (!values) continue;
    const parsed = values.split(/\s+or\s+/i).map(numericValue);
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

function facts(source: Source) {
  if (
    typeof source.text !== "string" ||
    source.text.length > 1600 ||
    qualified.test(source.text)
  )
    return [];
  const parts = source.text.split(/(?<=[.!?])\s+|[\r\n]+/);
  // A truncation can cut a number or omit a condition that follows it.
  if (source.truncated) parts.pop();
  return parts.flatMap((piece) => {
    const quote = piece.trim();
    const fact = quote.length <= 320 && parse(quote);
    return fact ? [{ ...fact, quote }] : [];
  });
}

function quoteHasValue(text: string, target: NumericTarget, value: number) {
  const unit =
    target === "priceCents" || target === "expenseCents" ? amount : count;
  const tokens = new RegExp(
    String.raw`(?<![\w$.,−-])${unit}(?!\w|[.,]\d)`,
    "gi",
  );
  return [...text.matchAll(tokens)].some(
    ([token]) => numericValue(token) === value,
  );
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

export function numericRequest(request: string) {
  if (typeof request !== "string" || request.length > 800) return;
  const input = request.trim();
  const citation = sourceInstruction.exec(input);
  const instruction = (
    citation ? input.slice(0, citation.index) : input
  ).trim();
  if (!directives.test(instruction.replace(/^please\s+/i, ""))) return;
  const parsed = parse(instruction);
  if (parsed) return { ...parsed, sourceId: citation?.[1] };
}

function choiceText(target: NumericTarget, value: number) {
  const amount =
    target === "expenseCents" || target === "priceCents"
      ? usd.format(value / 100)
      : String(value);
  return labels[target] + " — " + amount;
}

// The UI submits the exact visible clarification label as an editable reply.
function requestedValues(request: string, clarifiedRequest?: string) {
  if (clarifiedRequest) {
    const prior = numericRequest(clarifiedRequest);
    if (prior && prior.values.length > 1) {
      const selected = prior.values.find(
        (n) => choiceText(prior.target, n) === request,
      );
      if (selected !== undefined) return { ...prior, values: [selected] };
    }
  }
  return numericRequest(request);
}

export function buildGroundedChoices(
  request: string,
  sources: readonly Source[],
  originalRequestId?: string,
  clarifiedRequest?: string,
): GroundedChoice[] {
  const wanted = requestedValues(request, clarifiedRequest);
  if (!wanted || !Array.isArray(sources) || sources.length > 8) return [];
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
    // Prefer a separate source when available. An immutable original request
    // can establish what the contributor asked for, but cannot stand in for a
    // source they explicitly required or for independent corroboration.
    if (
      source.id.startsWith("request-") ||
      (wanted.sourceId && wanted.sourceId !== source.id)
    )
      continue;
    for (const readback of facts(source)) {
      if (readback.target !== wanted.target) continue;
      for (const value of readback.values) {
        if (!wanted.values.includes(value) || choices.has(value)) continue;
        choices.set(value, {
          text: choiceText(wanted.target, value),
          op: { op: "set", target: wanted.target, value },
          ref: { sourceId: source.id, quote: readback.quote },
        });
      }
    }
  }
  const original = sources.find((s) => s.id === originalRequestId);
  if (
    !wanted.sourceId &&
    original?.id.startsWith("request-") &&
    original.text === request &&
    request.length <= 320
  ) {
    for (const value of wanted.values) {
      if (!choices.has(value))
        choices.set(value, {
          text: choiceText(wanted.target, value),
          op: { op: "set", target: wanted.target, value },
          ref: { sourceId: original.id, quote: original.text },
        });
    }
  }
  // Do not silently narrow a request that explicitly offers several values.
  if (choices.size !== wanted.values.length) return [];
  return wanted.values.map((value) => choices.get(value)!);
}

// A direct request to copy a price or expense can name a document without
// repeating its number. Check an unambiguous quoted fact before offering a
// numeric edit, including when the provider returned integer cents.
function checkCopiedSetting(
  request: string,
  sources: readonly Source[],
  ops: Op[],
  refs: { sourceId: string; quote: string }[],
) {
  const instruction =
    /^(?:please\s+)?(?:use|copy|apply|match|adopt)\s+(?:the\s+)?(?:(?:updated|revised|new|planned|paid|workshop)\s+)*(ticket price|ticket quote|price|expense|cost)\s+(?:from|in|on)\s+(?:the\s+)?(?:(?:attached|updated|revised)\s+)?(?:invoice|estimate|quote|brief|note|document|source)[.!]?$/i.exec(
      request.trim(),
    );
  if (!instruction) return;
  const target = /price|quote/i.test(instruction[1])
    ? "priceCents"
    : "expenseCents";
  const amounts = new Set<number>();
  for (const ref of refs) {
    const source = sources.find((s) => s.id === ref.sourceId);
    if (!source) continue;
    for (const { cents } of citedMoney(source.text, ref.quote))
      amounts.add(cents);
  }
  const [op] = ops;
  if (
    amounts.size === 1 &&
    ops.length === 1 &&
    op.op === "set" &&
    op.target === target &&
    typeof op.value === "number" &&
    amounts.has(op.value)
  )
    return;
  return {
    question:
      "Which final amount should the workshop use for " +
      labels[target].toLowerCase() +
      "? The proposed change and its source need confirmation.",
    choices: [],
    code: "money_clarification",
  };
}

// A provider without a menu, or a free-form revision, may return any structurally
// valid edit. For a complete, recognized numeric directive the server can also
// verify the exact operation and the sentence that supports it.
export function checkNumericProposal(
  request: string,
  sources: readonly Source[],
  originalRequestId: string | undefined,
  ops: Op[],
  refs: { sourceId: string; quote: string }[],
  clarifiedRequest?: string,
) {
  const wanted = requestedValues(request, clarifiedRequest);
  if (!wanted) return checkCopiedSetting(request, sources, ops, refs);
  let question: string | undefined;
  let choices: string[] = [];
  if (wanted.values.length > 1) {
    question = "Which of these values should the workshop use?";
    choices = wanted.values.map((n) => choiceText(wanted.target, n));
  } else {
    const [op] = ops;
    const [value] = wanted.values;
    if (
      ops.length !== 1 ||
      op.op !== "set" ||
      op.target !== wanted.target ||
      op.value !== value
    ) {
      question =
        "The interpretation did not match the requested change. Please confirm " +
        choiceText(wanted.target, value) +
        ".";
    } else if (
      !refs.some((ref) => {
        const source = sources.find((s) => s.id === ref.sourceId);
        if (!source || (wanted.sourceId && wanted.sourceId !== source.id))
          return false;
        if (source.id.startsWith("request-"))
          return (
            !wanted.sourceId &&
            source.id === originalRequestId &&
            source.text === request &&
            ref.quote === request
          );
        return (
          quoteHasValue(ref.quote, wanted.target, value) &&
          facts(source).some(
            (fact) =>
              fact.target === wanted.target &&
              fact.values.includes(value) &&
              fact.quote.includes(ref.quote),
          )
        );
      })
    ) {
      question = wanted.sourceId
        ? "Which sentence in " + wanted.sourceId + " supports this change?"
        : "Which source sentence supports " +
          choiceText(wanted.target, value) +
          "?";
    }
  }
  return {
    question,
    choices,
    code:
      wanted.target === "priceCents" || wanted.target === "expenseCents"
        ? "money_clarification"
        : "numeric_clarification",
  };
}
