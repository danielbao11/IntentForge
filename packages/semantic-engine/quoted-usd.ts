export const dollars = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?`;
export const money = String.raw`(?:\$\s*${dollars}|USD\s+${dollars}|${dollars}\s+(?:dollars?|USD))`;

export function parseCents(amount: string): bigint {
  const numeric = amount.replace(/[^0-9.]/g, "");
  const [whole, fraction = ""] = numeric.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

// References contain a quotation without an offset. Keep a monetary token
// only if every occurrence of that quotation includes the complete token.
export function citedMoney(text: string, quote: string) {
  if (!quote) return [];
  const tokens = new RegExp(
    `(?<![-−\\w$])(?<!\\d[.,])${money}(?!\\w|[.,]\\d)`,
    "gi",
  );
  const matches = [...text.matchAll(tokens)];
  let common: Set<string> | undefined;
  for (
    let at = text.indexOf(quote);
    at >= 0;
    at = text.indexOf(quote, at + 1)
  ) {
    const end = at + quote.length;
    const present = new Set(
      matches
        .filter((m) => m.index >= at && m.index + m[0].length <= end)
        .map((m) => m[0]),
    );
    if (!common) common = present;
    else
      for (const literal of common)
        if (!present.has(literal)) common.delete(literal);
    if (!common.size) break;
  }
  return [...(common ?? [])].flatMap((literal) => {
    const cents = parseCents(literal);
    return cents <= BigInt(Number.MAX_SAFE_INTEGER)
      ? [{ literal, cents: Number(cents) }]
      : [];
  });
}

// The UI offers the same original passage and complete USD token that the
// server later resolves independently. Never infer which of these is a price.
export function quotedPriceChoices(text: string) {
  return text
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((line) => line.trim())
    .filter((line, i, all) => line && all.indexOf(line) === i)
    .flatMap((quote) => {
      if (
        /(?:[€£¥]|\b(?:CAD|AUD|NZD|EUR|GBP|JPY|SGD|HKD|MXN|Canadian|Australian)\b|(?:CA|AU|NZ|HK|S)\$)/i.test(
          quote,
        )
      )
        return [];
      return citedMoney(text, quote).map((token) => ({ quote, ...token }));
    });
}
