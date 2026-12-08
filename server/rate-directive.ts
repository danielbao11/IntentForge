import { citedMoney } from "../packages/semantic-engine/quoted-usd.ts";
import { caps } from "../packages/semantic-engine/validation.ts";
import type { Output } from "./ai.ts";

type Source = {
  id: string;
  version: number;
  text: string;
  truncated?: boolean;
};
type Proposal = Extract<Output, { kind: "proposal" }>;
type Amount = ReturnType<typeof citedMoney>[number];
type Reading = {
  cents: number;
  role: "command" | "fact" | "value";
  direction?: string;
};

// Price-field names are compositional. A product and a measure, or an
// unqualified admission product itself, identify the one editable fare.
// Unknown modifiers cannot be discarded: staff tickets and ticket deposits
// both refer to tickets, but neither is the public price for a registration.
const product = new Set(
  "ticket tickets ticketing admission admissions entry entrance registration registrations booking bookings reservation reservations enrollment enrolment entry signup".split(
    " ",
  ),
);
const place = new Set("seat seats place places spot spots".split(" "));
const unit = new Set(
  "entrant entrants registrant registrants attendee attendees person participant participants visitor visitors guest guests".split(
    " ",
  ),
);
const measure = new Set(
  "price pricing rate fee fare quote charge amount cost".split(" "),
);
const modifiers = new Set(
  "the our a an one each every all individual single regular standard general public flat paid paying future new incoming subsequent next workshop per of for on".split(
    " ",
  ),
);
function words(phrase: string) {
  return phrase
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[-‐‑–]/g, " ")
    .trim()
    .split(/\s+/);
}
function rateField(phrase: string) {
  const terms = words(
    phrase
      .replace(
        /(?:^| )(?:the |our )?(?:registration |signup )?form['’]s /i,
        " ",
      )
      .replace(/ (?:setting|field)$/i, "")
      .trim(),
  );
  if (!terms.length || terms.length > 13 || terms.includes("next"))
    return false;
  if (
    !terms.every(
      (w) =>
        product.has(w) ||
        place.has(w) ||
        unit.has(w) ||
        measure.has(w) ||
        modifiers.has(w),
    )
  )
    return false;
  // A single named/particular booking is a record, never the standing fare.
  if (
    /\b(?:for|on) (?:the|this|our|a|an) (?:new |paid |single |individual )*(?:guest|attendee|person|reservation|booking|ticket|seat)\b/i.test(
      phrase,
    )
  )
    return false;
  const admission = terms.some((w) => product.has(w)),
    paidPlace = terms.includes("paid") && terms.some((w) => place.has(w));
  const priced = terms.some((w) => measure.has(w));
  if (priced)
    return (
      admission ||
      paidPlace ||
      (terms.includes("paid") && terms.some((w) => unit.has(w)))
    );
  if (["a", "an", "one"].includes(terms[0])) return false;
  return (
    paidPlace ||
    (admission &&
      (terms.includes("paid") ||
        terms.some((w) =>
          ["ticket", "tickets", "admission", "admissions", "entry"].includes(w),
        )))
  );
}
const perSeat =
  /^(?:each|apiece|(?:per|a|for (?:one|each|every)|to (?:each|every)) (?:new |individual |regular |paying |paid |workshop )*(?:person|individual|registrant|attendee|participant|visitor|entrant|guest|head|seat|place|booking|reservation|registration|ticket))$/i;
const future =
  /^(?:(?:for|on|to) (?:(?:all|every|each) )?(?:new|future|incoming|subsequent|newly issued) (?:individual |paid |workshop )*(?:bookings?|tickets?|registrations?|reservations?|attendees?|entrants?|places?|seats?)|from now on|going forward)$/i;
function qualifier(phrase: string) {
  const text = phrase.replace(/^[, ]+|[, ]+$/g, "");
  return !text || perSeat.test(text) || future.test(text);
}
const absolute =
  /^(set|change|update|revise|adjust|move|raise|increase|lower|reduce|decrease|make|price|quote) (.+)$/i;
const valueFirst =
  /^(?:use|adopt|apply|enter|put|record|write|mark|set|charge|quote) @ (.+)$/i;
const subjectLine =
  /^(.+?) (?:should (?:now )?(?:be|cost)|must (?:be|cost)|will (?:be|cost)|is now|are now|now costs?) @(.*)$/i;
const assertion = /^(.+?) (?:is|are|costs?|=) @(.*)$/i;
const polite =
  /^(?:(?:can|could|would|will) (?:we|you) (?:please )?|please |let['’]s |(?:i['’]d|we['’]d) like to )/i;
function clean(sentence: string) {
  return sentence
    .trim()
    .replace(/[.!?]$/, "")
    .replace(/, please$/i, "")
    .replace(polite, "")
    .replace(
      /^(?:on (?:the|our) (?:registration|signup) form|for (?:this|our) workshop|from now on|going forward)[,:]? /i,
      "",
    )
    .trim();
}
function fieldAndAudience(subject: string) {
  const tail =
    / (for (?:new|incoming|future|all|every|each) [a-z -]+|on (?:the|our) (?:registration |signup )?form)$/i.exec(
      subject,
    );
  if (
    tail &&
    (future.test(tail[1]) ||
      /^(?:on (?:the|our) (?:registration |signup )?form)$/i.test(tail[1]))
  )
    subject = subject.slice(0, tail.index);
  return rateField(subject);
}
function readAmount(
  text: string,
  amounts: Amount[],
  current: number,
): Reading | undefined {
  let form = clean(text).replace(/\s*:\s*/g, " = ");
  for (const a of amounts) {
    if (form.indexOf(a.literal) !== form.lastIndexOf(a.literal)) return;
    form = form.replace(a.literal, "@");
  }
  const action = absolute.exec(form);
  if (action) {
    const term = action[2],
      from = term.match(/^(.+?) from @ (?:up |down )?to @(.*)$/i);
    if (
      amounts.length === 2 &&
      from &&
      amounts[0].cents === current &&
      fieldAndAudience(from[1]) &&
      qualifier(from[2])
    )
      return { cents: amounts[1].cents, role: "command", direction: action[1] };
    const one = /^(.+?)(?: (?:to|at|as|for)|\s*[:=])? @(.*)$/i.exec(term);
    if (
      amounts.length === 1 &&
      one &&
      fieldAndAudience(one[1]) &&
      qualifier(one[2])
    )
      return { cents: amounts[0].cents, role: "command", direction: action[1] };
  }
  if (amounts.length !== 1) return;
  const cents = amounts[0].cents;
  const forward = valueFirst.exec(form);
  if (forward) {
    const target = forward[1].replace(
      /^(?:(?:on|in) (?:the|our) (?:registration |signup )?form )?(?:as |in |for |on |to )?/i,
      "",
    );
    if (fieldAndAudience(target)) return { cents, role: "command" };
    const by = forward[1].match(/^(.+?) as (.+)$/i);
    if (
      by &&
      perSeat.test(by[1]) &&
      (fieldAndAudience(by[2]) ||
        (/^(?:per|a) (?:paid )?ticket$/i.test(by[1]) &&
          /^(?:the |our )?(?:standard|public|flat) (?:individual )?(?:fee|price|rate|quote) (?:for|on) (?:new|future|incoming) (?:bookings|registrations|tickets)$/i.test(
            by[2],
          )))
    )
      return { cents, role: "command" };
  }
  for (const [pattern, role] of [
    [subjectLine, "command"],
    [assertion, "fact"],
  ] as const) {
    const m = pattern.exec(form);
    if (m && fieldAndAudience(m[1]) && qualifier(m[2])) return { cents, role };
  }
  const decided =
    /^(?:we (?:agreed on|approved)|the organizer (?:chose|approved)|(?:the |our )?(?:approved|agreed) (?:amount|price|rate) (?:is|was)) @(.*)$/i.exec(
      form,
    );
  if (decided && perSeat.test(decided[1].trim()))
    return { cents, role: "fact" };
  if (/^(?:use|apply|quote|enter|set it to|make it) @$/i.test(form))
    return { cents, role: "value" };
}
function adoption(clause: string) {
  const c = clean(clause)
    .replace(/ (?:to|at) (?:that|this) (?:amount|figure|price|rate)$/i, "")
    .replace(/ to match$/i, "");
  if (
    /^(?:put|use|apply) (?:that|this) (?:ticket price|admission rate|ticket rate) (?:on|for|to) (?:all )?(?:new|future|incoming) (?:workshop |paid )?(?:bookings|registrations|tickets|reservations)$/i.test(
      c,
    )
  )
    return true;
  const relative =
    /^(?:use|apply|put|make) (?:this|that|it|that ticket price) (?:as |on |for )?(.+)$/i.exec(
      c,
    );
  const a = relative ?? /^(?:set|update|change|revise|apply) (.+)$/i.exec(c);
  return a !== null && fieldAndAudience(a[1]);
}
function topic(clause: string) {
  const t =
    /^(?:i(?:['’]m| am)|we(?:['’]re| are)) (?:updating|changing|setting|editing) (.+)$/i.exec(
      clean(clause),
    );
  return t !== null && fieldAndAudience(t[1]);
}
function background(clause: string) {
  const c = clean(clause);
  if (
    /^(?:this|that|this amount|the quoted amount) is /i.test(c) &&
    perSeat.test(
      c.replace(/^(?:this|that|this amount|the quoted amount) is /i, ""),
    )
  )
    return true;
  return (
    /^(?:(?:earlier|prior|existing|original|previous|confirmed|past) (?:paid )?(?:tickets|bookings|registrations|receipts) (?:keep|retain) their original (?:quotes|prices)|(?:keep|leave|preserve) (?:all )?(?:earlier|existing|previous|confirmed|past|old) (?:paid )?(?:ticket )?(?:bookings|tickets|registrations|quotes|prices) (?:unchanged|as quoted|at their original amounts)|(?:actual|planned|workshop) (?:costs|expenses) (?:remain|stay|are) unchanged)$/i.test(
      c,
    ) ||
    /^(?:(?:even )?(?:relatives|companions|guests|attendees|participants|everyone|each attendee|each person) (?:book|books|register|registers) (?:separately|individually)|(?:the |our )?workshop (?:will )?(?:still )?(?:issue|reserve)s? (?:just )?one (?:seat|place|ticket) per (?:registrant|person|attendee))$/i.test(
      c,
    ) ||
    /^(?:(?:get|prepare|draft) (?:that|this|the) (?:proposal|change)(?: ready)? for (?:my|our|organizer) review|(?:we|the organizer) (?:already )?(?:agreed on|approved) the (?:amount|rate|price))$/i.test(
      c,
    )
  );
}

export function directRate(
  request: string,
  sources: readonly Source[],
  current: number,
): Proposal | undefined {
  const original = sources.at(-1);
  if (
    !original?.id.startsWith("request-") ||
    original.version !== 1 ||
    original.text !== request ||
    original.truncated ||
    request.length > 320 ||
    request.includes("@") ||
    sources.length > 2 ||
    sources
      .slice(0, -1)
      .some((s) => s.id !== "brief" || s.version !== 1 || s.truncated)
  )
    return;
  const clauses = request
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((s) => s.trim());
  if (
    !clauses.length ||
    clauses.length > 3 ||
    clauses.some(
      (c) =>
        !c ||
        (c.endsWith("?") && !/^(?:can|could|will|would) (?:we|you) /i.test(c)),
    )
  )
    return;
  let fact: Reading | undefined,
    selected = false,
    subject = false,
    historical = false;
  for (const clause of clauses) {
    const amounts = citedMoney(request, clause);
    if (amounts.length) {
      const old =
        amounts.length === 1 &&
        /^(?:our |the )?(?:existing|earlier|previous|old|confirmed|already issued) (?:paid )?(?:tickets|bookings|registrations|quotes|ticket price|ticket rate) (?:were (?:quoted )?at|were quoted|were|was|cost) @(?: each| per (?:person|ticket|seat))?$/i.test(
          clean(clause).replace(amounts[0].literal, "@"),
        );
      if (old && !historical) {
        historical = true;
        continue;
      }
      if (fact) return;
      fact = readAmount(clause, amounts, current);
      if (!fact) return;
    } else if (topic(clause)) subject = true;
    else if (adoption(clause)) selected = true;
    else if (!background(clause)) return;
  }
  if (
    !fact ||
    (fact.role === "value" && !subject) ||
    (fact.role === "fact" && !selected) ||
    fact.cents === current ||
    fact.cents > caps.priceCents ||
    (/^(?:raise|increase)$/i.test(fact.direction ?? "") &&
      fact.cents <= current) ||
    (/^(?:lower|reduce|decrease)$/i.test(fact.direction ?? "") &&
      fact.cents >= current)
  )
    return;
  return {
    kind: "proposal",
    interpretation:
      "Future paid ticket → " +
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
      }).format(fact.cents / 100) +
      ".",
    ops: [{ op: "set", target: "priceCents", value: fact.cents }],
    refs: [{ sourceId: original.id, quote: request }],
  };
}
