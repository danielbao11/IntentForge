import type { Output } from "./ai.ts";

type Draft = Extract<Output, { kind: "proposal" }>;
type Refusal = Exclude<Output, Draft>;

const standingPrice =
  /\b(?:posted|regular|standard|published|public|general|default|workshop(?:['’]s)?|class(?:['’]s)?)\s+(?:(?:workshop|class|ticket|registration|admission|booking|entry)\s+){0,2}(?:prices?|fees?|rates?)\b/i;
const roomSeats =
  /\b(?:seat allocation|free[- ](?:seat|place|ticket)s?(?: allocation| count| total)?|complimentary (?:seats?|places?))\b/i;
const privateBooking =
  /\b(?:[\p{L}-]+['’]s|this|one|that|a single)\s+(?:[\p{L}-]+\s+){0,4}(?:booking|reservation|ticket|registration)\s+(?:only|alone)\b/iu;
const bookingQuestion =
  /^(?:please\s+)?(?:add|update|change|use|revise|replace|implement|apply)\s+(?:(?:the|our|this|new|optional|extra|agreed)\s+)*(?:registration|booking|sign[- ]?up|intake|enrol[l]?ment)\s+(?:form\s+)?(?:question|field|drop[- ]?down|selector)\b/i;

// Inspect the object the contributor explicitly preserves. Leaving an issued
// ticket alone is compatible with changing the standing rate for future tickets.
function preservedObject(clause: string, setting: RegExp): boolean {
  const preserve =
    /\b(?:keep|leave|retain|preserve)\s+(.{1,90}?)\s+(?:unchanged|intact|alone|as is|as (?:it is|they are)|as before|the same)\b/i.exec(
      clause,
    );
  const prohibit =
    /\b(?:do not|don't|never|without)\s+(?:change|changing|alter|altering|update|updating|touch|touching)\s+(.{1,90})/i.exec(
      clause,
    );
  const object = (preserve?.[1] ?? prohibit?.[1])?.split(
    /,|\b(?:and|but|instead|while|because)\b/i,
  )[0];
  return (
    !!object &&
    setting.test(object) &&
    !/\b(?:other|separate|previous|old|existing|earlier|issued|neighboring|neighbouring|partner)\b/i.test(
      object,
    )
  );
}

export function proposedSettingScope(
  request: string,
  proposal: Draft,
): Refusal | undefined {
  // Words inside a quoted title, option, or label name the value; they cannot
  // authorize a different operation or impose an instruction on the room.
  const clauses = request
    .replace(/[“"][^”"\n]*[”"]/gu, "quoted text")
    .replaceAll("’", "'")
    .split(/(?<=[.!?])\s+|[;\n]/u)
    .map((s) => s.trim());

  for (const op of proposal.ops) {
    if (op.op !== "set") continue;
    if (
      op.target === "priceCents" &&
      clauses.some(
        (s) =>
          preservedObject(s, standingPrice) ||
          (privateBooking.test(s) &&
            !/^(?:unlike|ignore|excluding|except for|previously)\b/i.test(s)),
      )
    )
      return {
        kind: "unsupported",
        reason:
          "This request keeps the standing price or changes a single booking. A workshop price change applies to every new paid registration.",
      };
    if (
      op.target === "freePlaces" &&
      clauses.some((s) => preservedObject(s, roomSeats))
    )
      return {
        kind: "unsupported",
        reason:
          "The contributor asked to preserve the workshop’s free-seat allocation. A free-place proposal would change it.",
      };
    if (op.target === "title" && clauses.some((s) => bookingQuestion.test(s)))
      return {
        kind: "clarification",
        question:
          "Which registration question, choices and field ID should the form use? The quoted text does not establish a new workshop title.",
        choices: [],
      };
  }
}
