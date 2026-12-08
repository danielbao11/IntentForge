import { humanPriceChoices } from "../packages/semantic-engine/human-price.ts";
import { caps } from "../packages/semantic-engine/validation.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Passage = { sourceId: string; quote: string };

/** A checked quotation can make a question more specific. It cannot authorize an edit. */
export function citedPriceQuestion(
  raw: unknown,
  passages: Readonly<Record<string, Passage>>,
  sources: readonly Source[],
  titles?: ReadonlyMap<string, string>,
) {
  if (
    !raw ||
    typeof raw !== "object" ||
    Object.keys(raw).length !== 1 ||
    !("edits" in raw) ||
    !Array.isArray(raw.edits) ||
    raw.edits.length !== 1
  )
    return;
  const edit: unknown = raw.edits[0];
  if (!Array.isArray(edit) || edit.length !== 3 || edit[0] !== "priceCents")
    return;
  const [, cents, pointer] = edit;
  if (
    !Number.isSafeInteger(cents) ||
    cents < 0 ||
    cents > caps.priceCents ||
    typeof pointer !== "string" ||
    !Object.hasOwn(passages, pointer)
  )
    return;
  const { sourceId, quote } = passages[pointer];
  const source = sources.find((s) => s.id === sourceId);
  if (!source || source.truncated || source.id === "brief") return;
  // Stored interpreter 22.2 responses must retain their original quotation wording.
  const matches = humanPriceChoices(source.text, {
    policy: "interpreter-22.2",
  }).filter((choice) => choice.quote === quote);
  if (matches.length !== 1 || matches[0].cents !== cents) return;
  const title = titles?.get(source.id);
  const label = source.id.startsWith("request-")
    ? "Your request"
    : title && title.length <= 80
      ? "The document “" + title + "”"
      : "The cited document";
  return {
    kind: "clarification" as const,
    question:
      label +
      " mentions “" +
      matches[0].literal +
      "”. Does that amount set the standing price for one new paid registration?",
    choices: [] as string[],
  };
}
