import type { Output, freezeContext } from "./ai.ts";
import { countValue } from "./passage-interpretation.ts";

const attendees =
  "(?:neighbors|neighbours|attendees|participants|people|families|visitors|students|community members)";
const accessBackground = new RegExp(
  "^(?:(?:some|several|many|a few)(?: of (?:our|the))?|our|local) " +
    attendees +
    " (?:want to (?:attend|come|join us) but )?(?:cannot|can't|can’t|are unable to|struggle to) (?:afford|pay for|cover the cost of) (?:a |the )?(?:ticket|tickets|admission|registration)(?: price| fee)?[.!]$",
  "i",
);
const count = "(?<count>[0-9]{1,5}|[a-z]+(?:[ -][a-z]+)?)";
const seats =
  "(?:free|complimentary|no[- ]charge|no[- ]cost) (?:places?|spots?|seats?)";
const workshop = "(?:the|our|this) workshop";
const total =
  "(?:in total|overall|altogether|across (?:the|our|this) (?:whole )?workshop|for (?:the|our|this) (?:entire|whole) workshop)";
const allocate =
  "(?:have|offer|reserve|hold|allocate|provide|set aside|make available)";
const polite = "(?:(?:could|would|can) (?:you|we) (?:please )?|please )";
const scope =
  "(?:the |our |(?:(?:the|this|our) )?workshop['’]s )?(?:(?:overall |total )(?:number of |allocation of )?" +
  seats +
  "|(?:number of |allocation of )?" +
  seats +
  " (?:allocation|total))";
const patterns = [
  // The workshop is the beneficiary. An individual beneficiary cannot occupy this slot.
  "(?:could|would|can) " +
    workshop +
    " (?:please )?" +
    allocate +
    " (?:a total of )?" +
    count +
    " " +
    seats +
    "(?: " +
    total +
    ")?",
  polite +
    allocate +
    " a total of " +
    count +
    " " +
    seats +
    "(?: " +
    total +
    ")?",
  polite + allocate + " " + count + " " + seats + " " + total,
  polite +
    "(?:set|change|update|raise|increase|lower|reduce|make) " +
    scope +
    " (?:to |at )?" +
    count,
].map(
  (body) =>
    new RegExp(
      "^(?:" +
        body +
        ")(?: so (?:that )?(?:they|everyone|more " +
        attendees +
        ") can (?:join us|attend|participate|take part)(?: too| as well)?)?[, ]*(?:please)?[.?!]?$",
      "i",
    ),
);

export function politeAllocation(
  context: ReturnType<typeof freezeContext>,
): Output | undefined {
  if (context.previousRequest || context.thread.length) return;
  const original = context.sources.find(
    (s) =>
      s.id.startsWith("request-") && !s.truncated && s.text === context.request,
  );
  if (
    !original ||
    context.sources.some(
      (s) =>
        s !== original && s.id !== "brief" && !s.id.startsWith("decision-"),
    )
  )
    return;
  const sentences = context.request.trim().split(/(?<=[.!?])\s+/);
  if (
    sentences.length > 2 ||
    (sentences.length === 2 && !accessBackground.test(sentences[0]))
  )
    return;
  const quote = sentences.at(-1)!;
  if (quote.length > 320) return;
  for (const pattern of patterns) {
    const word = pattern.exec(quote)?.groups?.count;
    if (!word) continue;
    const value = countValue(word);
    if (value === undefined) return;
    if (value === context.spec.freePlaces || value > context.spec.capacity)
      return {
        kind: "clarification",
        question:
          value === context.spec.freePlaces
            ? "That is already the workshop’s free-place allocation. Which total should change?"
            : "The requested free-place total exceeds the workshop capacity. How many free places should the workshop reserve?",
        choices: [],
      };
    return {
      kind: "proposal",
      interpretation:
        "Set the workshop’s total free-place allocation to " + value + ".",
      ops: [{ op: "set", target: "freePlaces", value }],
      refs: [{ sourceId: original.id, quote }],
    };
  }
}
