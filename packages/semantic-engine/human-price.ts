import { caps } from "./validation.ts";
import {
  amountLabels,
  type AmountLabelPolicy,
  spelledDollarTokens,
} from "./human-spelled-price.ts";
import { citedTicketUnit } from "./ticket-unit.ts";

// Match the whole printed number first. Invalid grouping and excess precision
// must consume the token too, so that a valid-looking suffix cannot be selected.
const numeral = String.raw`(?:\d+(?:[.,]\d+)*|\.\d+)`;
const centUnit = String.raw`(?:[ \t]*¢|[ \t]+(?:US[ \t]+)?cents?\b)`;
const compoundJoin = String.raw`(?:[ \t]+(?:and[ \t]+)?|[ \t]*[,\u0026][ \t]*)`;
const amount = new RegExp(
  String.raw`(?<![\p{L}\p{N}_$.,])(?:USD[ \t]+(${numeral})${centUnit}|(${numeral})[ \t]+USD[ \t]+cents?\b|(?:(?:US[ \t]*)?\$[ \t]*|USD[ \t]+)(${numeral})(?:[ \t]+(?:US[ \t]+)?dollars?\b)?|(${numeral})[ \t]+(?:(?:US[ \t]+)?dollars?|USD)\b|(${numeral})${centUnit})(?:${compoundJoin}(${numeral})${centUnit})?(?![\p{L}\p{N}_]|[.,]\d)`,
  "giu",
);
const whole = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/;
const foreign =
  /[€£¥]|\b(?:CAD|AUD|NZD|EUR|GBP|JPY|SGD|HKD|MXN|CHF|CNY|RMB|INR|euros?|pounds?|yen|pesos?|rupees?|Canadian|Australian)\b|\b(?:CA|AU|NZ|HK|S)\$/i;
const negative = /(?:[-−–—]|\b(?:minus|negative))[ \t]*$/i;
const partialNumberBefore = /\d[\p{Zs}\t/'’⁄._]+$/u;
const partialNumberAfter = /^(?:[.,]{2,}|[\p{Zs}\t/'’⁄_]+|[-−])\d/u;
const extraFraction =
  /^[ \t]*\(?[ \t]*(?:(?:and|plus)[ \t]+|[,&][ \t]*)?(?:[-−+]?\s*\d[\d.,¼½¾⅐-⅞]*|[a-z-]+(?:[ \t]+[a-z-]+)?)(?:[ \t]+(?:US[ \t]+)?(?:cents?|pennies)\b|[ \t]*¢)/i;
const scaleOrFraction =
  /^[ \t]+(?:hundred|thousand|million|billion|trillion|(?:and|plus) (?:a |one |three )?(?:half|quarters?))\b/i;
// Keep the accepted currency deterministic across browser and authority ICU
// versions. These ISO currency identifiers also cover regional dollar labels.
const nonUsdCodes = new Set(
  "AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HRK HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX UYU UZS VES VND VUV WST XAF XCD XCG XDR XOF XPF XSU YER ZAR ZMW ZWG ZWL".split(
    " ",
  ),
);
function nonUsdLabel(before: string, after: string) {
  const left = /\b([A-Z]{3})[\p{Zs}\t:=(]*$/u.exec(before);
  const right = /^[\p{Zs}\t(]+([A-Z]{3})(?=$|[\s,)\];.!?])/u.exec(after);
  return (
    (left && nonUsdCodes.has(left[1])) ||
    (right && nonUsdCodes.has(right[1])) ||
    /\b(?!US\$)[A-Za-z]{1,3}\$[\p{Zs}\t]*$/u.test(before)
  );
}

function hasUnsafeBoundary(before: string, after: string) {
  return (
    negative.test(before) ||
    partialNumberBefore.test(before) ||
    partialNumberAfter.test(after) ||
    nonUsdLabel(before, after) ||
    /^(?:\.?[-−]|[ \t]+CR)(?=$|[\s,;.!?])/.test(after) ||
    scaleOrFraction.test(after) ||
    /^[ \t]+(?:(?:US|USD)[ \t]+)?(?:cents?|pennies)\b/i.test(after) ||
    extraFraction.test(after) ||
    (/^\s*\)/.test(after) && /\(\s*$/.test(before))
  );
}

function tokens(
  text: string,
  allowOlderLabels = false,
  policy: AmountLabelPolicy = "contributor",
) {
  const numeric = [...text.matchAll(amount)].flatMap((match) => {
    const [, currencyCents, suffixCents, prefix, suffix, bareCents, extra] =
      match;
    const centsOnly = currencyCents ?? suffixCents ?? bareCents;
    const before = text.slice(0, match.index);
    const after = text.slice(match.index + match[0].length);
    if (hasUnsafeBoundary(before, after)) return [];
    // A malformed compound cannot yield its detached cents as a second choice.
    if (
      centsOnly &&
      /(?:\bdollars?|(?:\bUSD|\bUS\$|\$)\s*[-−+]?\s*\d[\d.,]*|\bUSD)\s*\(?\s*(?:,|&|and|plus)\s*[-−+]?\s*$/i.test(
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
    if (cents > BigInt(caps.priceCents)) return [];
    const literal = match[0];
    const token = {
      literal,
      cents: Number(cents),
      start: match.index,
      end: match.index + literal.length,
    };
    const even =
      !centsOnly &&
      fraction === undefined &&
      !extra &&
      amountLabels[policy].numericEven.exec(after);
    if (!even) return [token];
    const extended = {
      ...token,
      literal: literal + even[0],
      end: token.end + even[0].length,
    };
    if (hasUnsafeBoundary(before, text.slice(extended.end))) return [];
    // The server still recognizes a shorter label shown by a previously opened client.
    return allowOlderLabels ? [extended, token] : [extended];
  });
  const spelled = spelledDollarTokens(text, allowOlderLabels, policy).filter(
    (token) =>
      !hasUnsafeBoundary(text.slice(0, token.start), text.slice(token.end)),
  );
  return [...numeric, ...spelled].sort((a, b) => a.start - b.start);
}

export function humanPriceChoices(
  text: string,
  options?: { allowOlderLabels?: true; policy?: AmountLabelPolicy },
) {
  const all = tokens(text, options?.allowOlderLabels, options?.policy);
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
    // A fare labelled “pair admission is …” describes the same entitlement
    // as a group ticket. Keep the original label and citation in the draft.
    return (normalized + value.slice(last)).replace(
      /\b(?:pair|couple|household|family) admission(?= (?:is|costs|at|will cost)\b)/gi,
      "group ticket",
    );
  }
  return citedTicketUnit(decimalSpelling(text), decimalSpelling(quote), cents);
}
