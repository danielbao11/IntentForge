// The price chooser accepts complete English dollar and cent words from zero to
// ninety-nine. Consume an entire number expression so that a suffix of an
// unsupported larger, mixed or fractional number cannot become a price.
const units =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const values = new Map(units.map((word, value) => [word, value]));
for (const [index, word] of tens.entries()) {
  const value = (index + 2) * 10;
  values.set(word, value);
  for (let single = 1; single <= 9; single++)
    values.set(word + " " + units[single], value + single);
}
const word =
  "(?:" +
  [
    ...units,
    ...tens,
    "hundred",
    "thousand",
    "million",
    "billion",
    "trillion",
    "point",
    "half",
    "quarter",
    "quarters",
    "a",
    "an",
  ].join("|") +
  ")";
const phrase = word + "(?:[ \\t-]+(?:and[ \\t]+)?" + word + ")*";
// “Even” belongs to a quoted amount in “45 dollars even per ticket”, but
// modifies another word in “45 dollars even if a place is unfilled”.
export const exactEvenSuffix = String.raw`[ \t]+even(?=$|[.,;:!?)]|[ \t]+(?:for|per|each|on|as|a[n]? |and\b))`;
const token = new RegExp(
  "(?<![\\p{L}\\p{N}_$.,-])(" +
    phrase +
    ")[ \\t]+(?:US[ \\t]+)?dollars?\\b(?:[ \\t]+and[ \\t]+(" +
    phrase +
    ")[ \\t]+(?:US[ \\t]+)?cents?\\b|" +
    exactEvenSuffix +
    ")?",
  "giu",
);
const previousQuantity = new RegExp(
  "(?:\\b(?:" +
    word +
    "|\\d+)(?:[ \\t]+(?:to|or|and|plus|point|through|over|at least))?|[¼½¾⅐-⅞⁄/±+−-])[ \\t]*$",
  "iu",
);
const addition =
  /^(?:[ \t]+(?:plus|minus|point|to|through|and\s+(?:a\s+|one\s+)?(?:half|quarters?))\b|[ \t]*[¼½¾⅐-⅞⁄/+±−]|[ \t]*-[ \t]*\d)/iu;
const unfinished = new RegExp(
  "^[ \\t]*(?:[,;&]|and\\b|plus\\b|minus\\b)[ \\t]*(?:[.\\d¼½¾⅐-⅞+−-]|(?:" +
    [
      ...units,
      ...tens,
      "half",
      "quarter",
      "quarters",
      "pence",
      "centimes",
    ].join("|") +
    ")\\b|(?:a|one)[ \\t]+(?:half|quarter|third|tenth)\\b)",
  "iu",
);
const fractionOf =
  /(?:\b(?:half|thirds?|quarters?|tenths?|percent|per cent)|[¼½¾⅐-⅞%])[ \t]+of[ \t]*$/iu;
const rangePrefix =
  /(?:\bdollars?(?:[ \t]+even)?[ \t]+(?:to|through)|\b(?:at least|at most|up to|between))[ \t]*$/iu;
const parse = (text: string) =>
  values.get(text.toLowerCase().replace(/[- \t]+/g, " "));

export function spelledDollarTokens(text: string) {
  return Array.from(text.matchAll(token)).flatMap((match) => {
    const [literal, dollars, centWords] = match;
    const before = text.slice(0, match.index),
      after = text.slice(match.index + literal.length);
    if (
      previousQuantity.test(before) ||
      fractionOf.test(before) ||
      rangePrefix.test(before) ||
      addition.test(after) ||
      unfinished.test(after)
    )
      return [];
    const integer = parse(dollars);
    const pennies = centWords === undefined ? 0 : parse(centWords);
    if (integer === undefined || pennies === undefined) return [];
    return [
      {
        literal,
        cents: integer * 100 + pennies,
        start: match.index,
        end: match.index + literal.length,
      },
    ];
  });
}
