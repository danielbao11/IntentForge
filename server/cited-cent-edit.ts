import { caps } from "../packages/semantic-engine/validation.ts";
import {
  citedMoney,
  quotedPriceChoices,
} from "../packages/semantic-engine/quoted-usd.ts";

type Passage = { sourceId: string; quote: string };

// Some providers echo the internal setting name and its integer unit. Convert
// only when the original citation independently supplies exactly that amount.
export function citedCentEdit(
  raw: unknown,
  passages: Record<string, Passage>,
  sources: readonly { id: string; text: string; truncated?: boolean }[],
) {
  if (
    !raw ||
    typeof raw !== "object" ||
    !("edits" in raw) ||
    !Array.isArray(raw.edits) ||
    Object.keys(raw).length !== 1 ||
    raw.edits.length !== 1 ||
    !Array.isArray(raw.edits[0]) ||
    raw.edits[0][0] !== "priceCents"
  )
    return;
  const edit = raw.edits[0];
  if (edit.length !== 3) return;
  const [, value, from] = edit;
  const cents =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^(?:0|[1-9]\d{0,7})$/.test(value)
        ? Number(value)
        : NaN;
  const passageId = Array.isArray(from) && from.length === 1 ? from[0] : from;
  if (
    !Number.isSafeInteger(cents) ||
    cents < 0 ||
    cents > caps.priceCents ||
    typeof passageId !== "string" ||
    !Object.hasOwn(passages, passageId)
  )
    return;
  const passage = passages[passageId];
  const source = sources.find((s) => s.id === passage.sourceId);
  if (!source || source.truncated) return;
  const amounts = citedMoney(source.text, passage.quote);
  const [amount] = amounts;
  if (
    amounts.length !== 1 ||
    amount.cents !== cents ||
    passage.quote.indexOf(amount.literal) !==
      passage.quote.lastIndexOf(amount.literal) ||
    !quotedPriceChoices(passage.quote).some(
      (choice) => choice.literal === amount.literal,
    )
  )
    return;
  return {
    raw: { edits: [["price", amount.literal, passageId]] },
    cents,
    passage,
  };
}
