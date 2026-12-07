// These classifiers describe relationships around a model's price nomination.
// They never create a monetary value. The decoder still needs the verbatim
// token, immutable source, original passage and single-registration unit.
const person =
  "(?:person|participant|attendee|visitor|guest|registrant|customer|buyer)";
const seat = "(?:place|seat|spot|entry|ticket|admission|reservation)";
const descriptors =
  "(?:(?:new|incoming|future|single|individual|solo|ordinary|standard|regular|workshop|attending|paying|paid|one|each|every)[- ]+)";
const individual = new RegExp(
  "\\b" +
    descriptors +
    "+(?:" +
    person +
    "|" +
    seat +
    ")s?\\b(?=\\s*(?:[.,:;!?$—–-]|$|(?:USD|is|are|was|were|will|should|must|paid|pays?|costs?|fees?|prices?|rates?|goes|at|from|to|with|for|of|on|in|as|each|apiece|only|ticket)\\b))",
  "gi",
);

export function registrationLanguage(text: string) {
  return text
    .replace(individual, (value) =>
      /\b(?:new|incoming|future)\b/i.test(value)
        ? "future paid seat"
        : "paid seat",
    )
    .replace(
      /\b(?:we(?:'ve| have)? settled on|we settled on)\b/gi,
      "we agreed on",
    )
    .replace(/\b(?:please record|record (?:it|that) as)\b/gi, "set")
    .replace(
      /\bfrom (?:the |our )?(?:current|existing|accepted) (?=(?:\$|USD\b))/gi,
      "from ",
    );
}

const amount = "(?:\\$[ \\t]*[\\d,.]+|USD [\\d,.]+|[\\d,.]+ (?:USD|dollars?))";
const originalRate = new RegExp(
  "^(?:the |our )?(?:old|original|previous|prior|superseded) (?:paid |workshop )?(?:ticket|admission|seat|place|rate|price)(?: (?:rate|price|fee))? (?:was |cost |at )?" +
    amount +
    "[.!]?$",
  "i",
);
const rejectedRate = new RegExp(
  "^(?:we|I) (?:changed (?:our|my) mind(?:s)? about|voted (?:against|down)|passed on|rejected) " +
    amount +
    "[.!]?$",
  "i",
);
export function retiredRate(text: string) {
  return originalRate.test(text.trim()) || rejectedRate.test(text.trim());
}

const privateCommitment = new RegExp(
  "^(?:I|we) (?:personally |already )?(?:promised|paid|owed) (?:the |our )?(?:room|venue|hall|studio|equipment) (?:owner|manager|supplier|vendor) " +
    amount +
    "[.!]?$",
  "i",
);
export function personalExpense(text: string) {
  return privateCommitment.test(text.trim());
}
export function preservesCapacity(text: string) {
  return /^(?:please )?(?:keep|leave) (?:the |our )?(?:total |workshop |participation |registration |attendance )?(?:capacity|attendance cap|participant limit|limit|headcount) (?:unchanged|where it is|as (?:it is|agreed)|intact|alone)[.!]?$/i.test(
    text.trim(),
  );
}

export function privateContext(text: string) {
  return (
    personalExpense(text) ||
    /^(?:that(?:'s| is)|it(?:'s| is)) between (?:us|ourselves)[.!]?$/i.test(
      text.trim(),
    )
  );
}

export function unrelatedExpense(text: string) {
  return /\b(?:instructor|trainer|host|organizer|teacher|speaker)(?:['’]s)? (?:travel|lodging|accommodation|expenses?|hotel|transport)|\b(?:souvenir|merchandise|stationery) (?:guides?|books?|kits?|posters?|bags?|badges?)|\b(?:kits?|boxes?|packs?|sets?) of (?:[a-z\d]+ )?(?:brushes|tools|pens|pencils|markers|paints|notebooks)\b/i.test(
    text,
  );
}

const normal = (s: string) =>
  " " +
  s
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/\b(?:the|a|an)\b/g, " ")
    .replace(/[^a-z\d]+/g, " ")
    .trim() +
  " ";
function labelNames(
  source: { id: string; text: string },
  titles: ReadonlyMap<string, string>,
) {
  const heading = source.text.split(/[.:;\r\n]/, 1)[0].trim();
  return [
    source.id,
    titles.get(source.id) ?? "",
    ...(!/[\d$€£¥]/.test(heading) && heading.length <= 60 ? [heading] : []),
  ]
    .map(normal)
    .filter((n) => n.length > 3);
}
export function designatedDocuments(
  clauses: string[],
  sources: readonly { id: string; text: string }[],
  titles: ReadonlyMap<string, string>,
) {
  const docs = sources.slice(0, -1);
  const excluded = new Set<string>();
  // In a negated reference, only a positively identified document can be
  // excluded. An unresolved "don't use that" always keeps its veto.
  const positive = clauses.filter((c) => {
    if (
      !/^(?:(?:please )?(?:don't use|do not use|disregard|ignore) |(?:the |our ).+ (?:predates|is from before) (?:the|our) (?:meeting|vote|decision)\b)/i.test(
        c,
      )
    )
      return true;
    if (
      /[?]|\b(?:if|once|until|unless|maybe|except|or|and|then|but|also|depending)\b/i.test(
        c,
      )
    )
      return true;
    const names = docs.filter((d) =>
      labelNames(d, titles).some((n) => normal(c).includes(n)),
    );
    if (names.length !== 1) return true;
    excluded.add(names[0].id);
    return false;
  });
  const named = positive.map(normal);
  const candidates = docs.filter((doc) => !excluded.has(doc.id));
  // A compound title such as "session brief" contains the entire word "brief".
  // Disambiguate only overlapping aliases: a second, separate mention of the
  // standing brief must remain a genuine second possible source.
  const docsWithoutShadow = candidates.filter((doc) => {
    if (doc.id !== "brief") return true;
    const phrases = candidates
      .filter((d) => d.id !== "brief")
      .flatMap((d) => labelNames(d, titles))
      .filter((n) => n.includes(" brief ") && n.trim() !== "brief");
    if (
      !phrases.length ||
      !phrases.some((n) => named.some((c) => c.includes(n)))
    )
      return true;
    return named.some((c) =>
      phrases.reduce((t, n) => t.replaceAll(n, " "), c).includes(" brief "),
    );
  });
  return {
    positive,
    sources: [...docsWithoutShadow, sources.at(-1)!],
    excluded,
  };
}

// Negated decisions and applicability conditions retain their veto even when
// a nearby participant noun is a valid single-registration unit.
export function rateNotFinal(text: string) {
  return /\b(?:not (?:yet )?(?:approved|agreed|final|decided)|haven['’]t (?:yet )?(?:approved|decided|agreed)|(?:requires?|needs?|pending) (?:the |final )?(?:approval|membership|permission)|(?:not for|only for|available only to|restricted to) (?:all |ordinary |new )?(?:attendees|staff|members|students)|a pass is (?:needed|required)|for eligibility)\b/i.test(
    text,
  );
}

// "Go with $N for a ticket" is an election. A settled, unpriced budget
// remark has no requested operation; a changed budget still participates.
export function affirmativeTicketElection(clause: string) {
  return clause.replace(/^(?:please )?go with (?=(?:\$|USD )\s*\d)/i, "set ");
}
export function settledBackgroundSetting(clause: string) {
  return /^(?:the |our )?(?:[a-z]+ )?(?:budget|expense|cost|capacity|limit) (?:is|was) already (?:settled|sorted|agreed|approved|fixed)[.!]?$/i.test(
    clause.trim(),
  );
}
