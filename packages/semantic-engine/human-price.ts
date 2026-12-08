import { caps } from "./validation.ts";
import { citedTicketUnit } from "./ticket-unit.ts";

// Match the whole printed number first. Invalid grouping and excess precision
// must consume the token too, so that a valid-looking suffix cannot be selected.
const numeral = String.raw`(?:\d+(?:[.,]\d+)*|\.\d+)`;
const amount = new RegExp(
  String.raw`(?<![\p{L}\p{N}_$.,])(?:USD[ \t]+(${numeral})[ \t]+(?:US[ \t]+)?cents?\b|(${numeral})[ \t]+USD[ \t]+cents?\b|(?:(?:US[ \t]*)?\$[ \t]*|USD[ \t]+)(${numeral})(?:[ \t]+(?:US[ \t]+)?dollars?\b)?|(${numeral})[ \t]+(?:(?:US[ \t]+)?dollars?|USD)\b|(${numeral})[ \t]+(?:US[ \t]+)?cents?\b)(?:[ \t]+(?:and[ \t]+)?(${numeral})[ \t]+(?:US[ \t]+)?cents?\b)?(?![\p{L}\p{N}_]|[.,]\d)`,
  "giu",
);
const whole = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/;
const foreign =
  /[€£¥]|\b(?:CAD|AUD|NZD|EUR|GBP|JPY|SGD|HKD|MXN|CHF|CNY|RMB|INR|euros?|pounds?|yen|pesos?|rupees?|Canadian|Australian)\b|\b(?:CA|AU|NZ|HK|S)\$/i;
const negative = /(?:[-−–—]|\b(?:minus|negative))[ \t]*$/i;
const extraFraction =
  /^[ \t]+(?:(?:and|plus)[ \t]+)?(?:[-−+]?\s*\d[\d.,]*|[a-z-]+(?:[ \t]+[a-z-]+)?)[ \t]+(?:US[ \t]+)?(?:cents?|pennies)\b/i;

function tokens(text: string) {
  return [...text.matchAll(amount)].flatMap((match) => {
    const [
      literal,
      currencyCents,
      suffixCents,
      prefix,
      suffix,
      bareCents,
      extra,
    ] = match;
    const centsOnly = currencyCents ?? suffixCents ?? bareCents;
    const before = text.slice(0, match.index);
    const after = text.slice(match.index + literal.length);
    if (
      negative.test(before) ||
      /\d[ \t]+$/.test(before) ||
      /^(?:[.,]{2,}|[ \t]+|[-−])\d/.test(after) ||
      /^[ \t]+(?:(?:US|USD)[ \t]+)?(?:cents?|pennies)\b/i.test(after) ||
      extraFraction.test(after) ||
      (/^\s*\)/.test(after) && /\(\s*$/.test(before))
    )
      return [];
    // A malformed compound cannot yield its detached cents as a second choice.
    if (
      centsOnly &&
      /(?:\bdollars?|\bUSD|\$\s*\d[\d.,]*)\s+(?:(?:and|plus)\s+)?[+−-]?\s*$/i.test(
        before,
      )
    )
      return [];
    const parts = (prefix ?? suffix ?? centsOnly).split(".");
    if (parts[0] === "") parts[0] = "0";
    if (parts.length > 2 || !whole.test(parts[0])) return [];
    const fraction = parts[1];
    if (
      fraction !== undefined &&
      (!/^\d{1,2}$/.test(fraction) || centsOnly || extra)
    )
      return [];
    if (extra && (centsOnly || !/^\d{1,2}$/.test(extra))) return [];
    const integer = BigInt(parts[0].replaceAll(",", ""));
    const cents = centsOnly
      ? integer
      : integer * 100n + BigInt(extra ?? (fraction ?? "0").padEnd(2, "0"));
    return cents <= BigInt(caps.priceCents)
      ? [
          {
            literal,
            cents: Number(cents),
            start: match.index,
            end: match.index + literal.length,
          },
        ]
      : [];
  });
}

export function humanPriceChoices(text: string) {
  const all = tokens(text);
  const passages = new Set(
    text
      .split(/(?<=[.!?])\s+|[;\r\n]+/)
      .map((s) => s.trim())
      .filter(Boolean),
  );
  return [...passages].flatMap((quote) => {
    if (foreign.test(quote)) return [];
    // The wire contract stores a verbatim quote with no offset. A literal is
    // selectable only when it is a complete token in every matching passage.
    let common: Map<string, number> | undefined;
    for (
      let at = text.indexOf(quote);
      at >= 0;
      at = text.indexOf(quote, at + 1)
    ) {
      const found = new Map(
        all
          .filter(
            (token) => token.start >= at && token.end <= at + quote.length,
          )
          .map((token) => [token.literal, token.cents] as const),
      );
      if (!common) common = found;
      else
        for (const literal of common.keys())
          if (!found.has(literal)) common.delete(literal);
      if (!common.size) break;
    }
    return [...(common ?? [])].map(([literal, cents]) => ({
      quote,
      literal,
      cents,
    }));
  });
}

// The existing unit checker reads a monetary token in its own clause. Give it
// an exact decimal spelling of each human-readable token just for that check;
// the original quote and literal are what the authority records.
export function humanTicketUnit(text: string, quote: string, cents: number) {
  function decimalSpelling(value: string) {
    let normalized = "",
      last = 0;
    for (const token of tokens(value)) {
      normalized +=
        value.slice(last, token.start) +
        "$" +
        Math.floor(token.cents / 100) +
        "." +
        String(token.cents % 100).padStart(2, "0");
      last = token.end;
    }
    return normalized + value.slice(last);
  }
  return citedTicketUnit(decimalSpelling(text), decimalSpelling(quote), cents);
}
