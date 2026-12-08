import type { NumericTarget } from "../packages/semantic-engine/types.ts";
import { currencyFacts } from "./named-ticket-rate.ts";
import type { Output } from "./ai.ts";

type Source = { id: string; text: string };

const units: Record<NumericTarget, RegExp> = {
  priceCents:
    /\b(?:rate|fare|ticket|paid place|fee|price|admission|quote|pay|charge)s?\b/i,
  expenseCents:
    /\b(?:expense|budget|cost|outlay|expenditure|spend|total bill)s?\b/i,
  capacity:
    /\b(?:capacity|headcount|attendance|maximum|ceiling|limit|registration cap|registrants|people|attendees|participants|seats|places)\b/i,
  freePlaces:
    /\b(?:allocation|allotment|quota|free|complimentary|sponsored)\b/i,
};
const labels: Record<NumericTarget, string> = {
  priceCents: "ticket price",
  expenseCents: "planned expense",
  capacity: "capacity",
  freePlaces: "free-place allocation",
};
const months =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const weekdays =
  "(?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|week(?:day|end))s?";
const seasons = "(?:spring|summer|fall|autumn|winter)(?:time)?";
const period =
  "(?:minute|hour|day|night|morning|afternoon|evening|week|weekend|month|quarter|term|semester|season|year|session|phase|period)s?";
const number =
  "(?:\\d{1,4}(?:st|nd|rd|th)?|one|two|three|four|five|six|seven|eight|nine|ten|fourteen|thirty|first|last|next|second|third|opening|closing|initial|final)";
const dates =
  "(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?|(?:the )?\\d{1,2}(?:st|nd|rd|th)(?: of " +
  months +
  ")?)";
const named =
  "(?:" +
  months +
  "(?:\\s+\\d{1,4}(?:st|nd|rd|th)?)?|" +
  weekdays +
  "|" +
  seasons +
  "|" +
  dates +
  "|(?:new year['’]?s(?: day)?|christmas(?: eve)?|thanksgiving|memorial day|labor day|easter|independence day|the holidays|the open house|opening night|launch week))";
const relative =
  "(?:(?:this|next|coming|following|current|last|first|second|final|opening|closing|initial|trial|pilot|introductory|promotional|registration|enrol+lment)\\s+" +
  period +
  "|(?:the )?(?:next |first |last |following )?" +
  number +
  "\\s+" +
  period +
  "|(?:the |our )?(?:registration|introductory|trial|pilot|early[- ]bird|promotional|evening|morning|peak|off[- ]peak|pre[- ]sale) (?:period|window|phase|session|hours|season)|a fortnight|a limited period|a limited time|today|tonight|tomorrow|yesterday)";
const term =
  "(?:(?:the|this|next|last|coming|every|each|both|all|a|an) )?(?:" +
  named +
  "|" +
  relative +
  ")";
const temporal = new RegExp(
  "\\b(?:in|on|for|through|thru|until|during|before|after|from|starting(?: on| in)?|effective(?: on| in)?|as of|between|over|across|throughout|every|each|by)\\s+(" +
    term +
    ")\\b",
  "gi",
);
const calendarLabel = new RegExp(
  "\\b(?:" +
    weekdays +
    "|" +
    months +
    "|" +
    seasons +
    ")[ ’‘'-]*(?:only |public |ticket |paid |standard |workshop |admission |total |free )*(?:rate|fare|price|fee|headcount|limit|capacity|quota|allowance|allocation|budget|spending limit)\\b",
  "i",
);
const datedInterval = new RegExp(
  "\\b" +
    named +
    "\\s*(?:[-–—]|to|through)\\s*(?:" +
    named +
    "|\\d{1,2}(?:st|nd|rd|th)?)\\b",
  "i",
);
const recurrence = new RegExp(
  "\\b(?:" +
    weekdays +
    "|" +
    seasons +
    ")[- ]only\\b|\\b(?:temporarily|temporary|interim|time[- ]limited|limited[- ]time|seasonal|recurring|monthly|quarterly|daily|weekly|hourly|per (?:day|week|month|night)|expires?|expiry|valid (?:until|through|between)|reverts? (?:on|after|to)|as a trial|for now only|for a limited (?:time|period)|for the time being|for part of (?:the|this) (?:event|workshop))\\b",
  "i",
);
const changes =
  /\b(?:enter|apply|change|record|store|set|switch|replace|cap|limit|charge|offer|admit|allow|reserve|use|update|adopt|adjust|make|double|raise|lower|will be|should be|applies?|valid|in force|holds?|takes? effect|runs?)\b/i;
const records =
  /\b(?:was|were|had been|agreed|documented|calculated|computed|reviewed|ratified|signed|issued|notified|reported|sent|published|recorded|wrote|received|met|voted|confirmed|adopted|approved|decided|announced|dated)\b/i;
const activeWindow =
  /\b(?:valid|applicab(?:le|ility)|appl(?:y|ies)|in force|effective|limited|restricted|solely|only|temporar(?:y|ily)|expires?|starts?|ends?|reverts?|will be|should be|to charge|to admit)\b/i;
const operative =
  /^(?:(?:please|now) )?(?:enter|apply|change|record|store|set|switch|replace|cap|limit|charge|offer|admit|allow|reserve|use|update|adopt|adjust|make|raise|lower)\b/i;
const parts = (s: string) =>
  s
    .split(/(?<=[.!?])\s+|[;\n]+/)
    .map((x) => x.trim())
    .filter(Boolean);

function hasWindow(
  line: string,
  target: NumericTarget,
  distinguishMedia: boolean,
) {
  if (
    recurrence.test(line) ||
    datedInterval.test(line) ||
    calendarLabel.test(line)
  )
    return true;
  for (const m of line.matchAll(temporal)) {
    const rest = line.slice(m.index + m[0].length);
    const before = line.slice(0, m.index);
    // The date can identify the board containing a quote. A following qualifier
    // on the setting itself (e.g. “only in June”) is still checked separately.
    if (
      distinguishMedia &&
      /^(?:on|in) /i.test(m[0]) &&
      /^[’']s (?:[\p{L}-]+ ){0,2}(?:board|poster|flyer|sign|leaflet|brochure)\b/iu.test(
        rest,
      )
    )
      continue;
    // The room already distinguishes new registrations from records quoted
    // earlier. A standing price from now on has no separate expiry or schedule.
    if (/^(?:from|as of|starting|effective) today$/i.test(m[0])) continue;
    if (
      /^after today$/i.test(m[0]) &&
      /(?:people joining|(?:new |paid )?(?:registrations|bookings|tickets)(?: made| created| issued| sold)?)\s*$/i.test(
        before,
      )
    )
      continue;
    if (
      /^[’']s (?:[\p{L}-]+ ){0,2}(?:memo|supplement|record|notice|minutes|report|ledger|schedule|brief|handout|instructions?)\b/iu.test(
        rest,
      )
    )
      continue;
    if (
      target === "priceCents" &&
      /^for (?:a|one|this) session$/i.test(m[0]) &&
      /\b(?:ticket|admission|paid place|booking|registration)\s*$/i.test(before)
    )
      continue;
    if (/^for (?:this|our|the current) session$/i.test(m[0])) continue;
    // A named venue or the identity of this single workshop does not create
    // a schedule, e.g. “for this July workshop” or “in May Hall”.
    if (
      /^ (?:Hall|Studio|School|Library|Center|Centre|House|Campus|Room)\b/.test(
        rest,
      )
    )
      continue;
    if (
      /^for (?:this|our|the) /i.test(m[0]) &&
      /^ (?:workshop|event)\b/i.test(rest)
    )
      continue;
    return true;
  }
  return false;
}

function datedSetting(
  text: string,
  target: NumericTarget,
  quotes: readonly string[],
  isRequest: boolean,
  value: number,
  distinguishMedia: boolean,
) {
  const lines = parts(text);
  return lines.some((line, i) => {
    const retiredPriceDisplay =
      distinguishMedia &&
      target === "priceCents" &&
      /\b(?:was|were|has been|have been) (?:wiped off|erased|removed|taken down|retired|discarded|superseded)\b/i.test(
        line,
      ) &&
      !operative.test(line) &&
      !activeWindow.test(line) &&
      lines
        .slice(i + 1)
        .some(
          (next) =>
            /\b(?:from now on|going forward|all future|standing|permanent)\b/i.test(
              next,
            ) &&
            units.priceCents.test(next) &&
            currencyFacts(next).some((f) => f.cents === value),
        );
    if (!hasWindow(line, target, retiredPriceDisplay)) return false;
    const original = units[target].test(line);
    const cited = quotes.some((q) => q.includes(line) || line.includes(q));
    const anaphor =
      /\b(?:it|that|this|these|the (?:figure|change|new total|setting|number|value))\b/i.test(
        line,
      );
    const linked =
      i > 0 &&
      units[target].test(lines[i - 1]) &&
      (isRequest ||
        quotes.some(
          (q) => q.includes(lines[i - 1]) || lines[i - 1].includes(q),
        )) &&
      /^(?:only |just )?(?:for |during |from |until |through |in |on |between |effective |valid |applies )/i.test(
        line,
      );
    if (
      !(
        original ||
        cited ||
        linked ||
        (anaphor &&
          (isRequest || lines.slice(0, i).some((l) => units[target].test(l))))
      )
    )
      return false;
    const past =
      /\b(?:previous|old|former|retired|superseded|historical|withdrawn)\b/i.test(
        line,
      );
    const amounts =
      target === "priceCents" || target === "expenseCents"
        ? currencyFacts(line).map((m) => m.cents)
        : [...line.matchAll(/\b\d+\b/g)].map((m) => Number(m[0]));
    if (
      past &&
      amounts.length &&
      !amounts.includes(value) &&
      lines
        .slice(i + 1)
        .some(
          (l) =>
            units[target].test(l) &&
            /\b(?:standard|now|current|approved|all future|all new|revised|instead)\b/i.test(
              l,
            ),
        )
    )
      return false;
    // A decision signed on a date can still authorize a standing scalar.
    // A date qualifying validity or the requested action remains material.
    if (
      records.test(line) &&
      !activeWindow.test(line) &&
      !calendarLabel.test(line) &&
      ![...line.matchAll(temporal)].some((m) =>
        /^(?:for|during|over|throughout|between|until|through|starting) /i.test(
          m[0],
        ),
      ) &&
      !operative.test(line) &&
      !/\b(?:until|through|between|starting|every (?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i.test(
        line,
      )
    )
      return false;
    if (isRequest && !original && !changes.test(line) && !anaphor && !linked)
      return false;
    return !!(original || changes.test(line) || anaphor || cited || linked);
  });
}

// A scalar workshop setting has no effective date, expiry, or recurrence.
// Inspect only the contributor’s request and sources supporting this draft.
export function reviewSettingApplicability(
  request: string,
  output: Output,
  sources: readonly Source[],
  distinguishMedia = false,
): Output {
  if (output.kind !== "proposal") return output;
  for (const op of output.ops) {
    if (op.op !== "set" || op.target === "title") continue;
    const cited = output.refs;
    const scoped =
      datedSetting(request, op.target, [], true, op.value, distinguishMedia) ||
      sources.some((s) => {
        if (s.text === request) return false;
        const refs = cited
          .filter((r) => r.sourceId === s.id)
          .map((r) => r.quote);
        return (
          !!refs.length &&
          datedSetting(
            s.text,
            op.target,
            refs,
            false,
            op.value,
            distinguishMedia,
          )
        );
      });
    if (scoped)
      return {
        kind: "unsupported",
        reason:
          "This workshop stores one current " +
          labels[op.target] +
          ". A value limited to part of the calendar or event needs a scheduled setting.",
      };
  }
  return output;
}
