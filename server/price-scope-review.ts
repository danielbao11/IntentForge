import { citedMoney } from "../packages/semantic-engine/quoted-usd.ts";

type Reference = { sourceId: string; quote: string };
type Source = { id: string; text: string };

// A literal amount in a source can still describe someone else's rate,
// an exception, or an instruction the contributor has withdrawn.
const particularAudience =
  /\b(?:for|to) (?:just |only )?(?:(?:the|a|an|one|our) )?(?:(?:staff|employees?|volunteers?|members?|students?|scholarship recipients?|sponsors?|instructors?)\b|(?:people|attendees?|children|guests?) (?:under|aged|over)\b|[\p{L}-]+['’]s (?:guest|friend|companion)\b)/iu;
const specialProduct =
  /\b(?:per|for|covers?|includes?|admits?) (?:the |a |an |each |every )?(?:kits?|materials? (?:pack|kit)|(?:two|three|four|\d+)[- ](?:person|seat|admission) (?:passes|pass|tickets?|bundle)|(?:two|three|four|[2-9]) (?:seats|people|admissions|tickets))\b/i;
const restrictedApplication =
  /\b(?:on|to|for) (?:the |all )?(?:already[- ]issued|already[- ]sold|previously[- ]issued|previously[- ]sold) (?:tickets?|bookings?|reservations?|registrations?)\b|\b(?:sample|example|mock|preview|printed) (?:screen|form|draft|copy) only\b|\b(?:only|just) (?:the |our )?(?:sample|example|mock|printed) (?:screen|form|draft|copy)\b|\bnot this (?:one|workshop|event|session)\b/i;
const quotedInstruction =
  /^(?:we (?:declined|refused|were told|were asked) to |it (?:was|has been) suggested (?:that )?|would it be (?:legal|possible|wise|sensible) to |(?:previous|old|draft) (?:meeting )?(?:minutes|instructions|notes)\s*[:–—-]|in (?:our|the) (?:other|previous|different) (?:program|workshop|event)\s*[,;])/i;
const withdrawn =
  /^(?:please )?(?:keep|leave|retain) (?:the |our )?(?:current|existing|accepted) (?:public |ticket )?(?:price|rate|quote)(?: (?:unchanged|for now|as is))?[.!]?\s*$|\b(?:was|is) (?:just |only )?a suggestion\b|\b(?:before (?:I|we) decide|still (?:need|have) to (?:choose|decide) (?:what|which|whether))\b|\b(?:translation|transcription) of (?:that|this|the) (?:sentence|instruction|text)\b/i;
const adoption =
  /^(?:please )?(?:use|adopt|apply|set|confirm) (?:that|this|the approved) (?:amount|price|rate|quote) (?:for|as|on)\b/i;
const scopeQuestion =
  "What final USD price should apply to every new individual paid ticket for this workshop?";

export function priceScopeClarification(
  request: string,
  cents: number,
  refs: readonly Reference[],
  sources: readonly Source[],
): string | undefined {
  const clauses = request.trim().split(/(?<=[.!?])\s+|[;\r\n]+/);
  if (clauses.some((clause) => withdrawn.test(clause))) return scopeQuestion;

  const endorsesRate = clauses.some((clause) => adoption.test(clause));
  if (!endorsesRate && quotedInstruction.test(request.trim()))
    return scopeQuestion;

  // Examine the actual price-bearing clause, plus any explicit limitation
  // immediately following it. An unrelated historical mention in another
  // selected document cannot change the meaning of the contributor's request.
  const qualified = (line: string) =>
    particularAudience.test(line) ||
    specialProduct.test(line) ||
    restrictedApplication.test(line);
  for (const { text, citations } of [
    { text: request, citations: [] as string[] },
    ...sources
      .filter(
        (source) =>
          source.text !== request &&
          refs.some((ref) => ref.sourceId === source.id),
      )
      .map((source) => ({
        text: source.text,
        citations: refs
          .filter((ref) => ref.sourceId === source.id)
          .map((ref) => ref.quote),
      })),
  ]) {
    const parts = text.trim().split(/(?<=[.!?])\s+|[;\r\n]+/);
    for (const [index, part] of parts.entries()) {
      if (
        citations.length &&
        !citations.some(
          (quote) => quote && (part.includes(quote) || quote.includes(part)),
        )
      )
        continue;
      if (!citedMoney(text, part).some((amount) => amount.cents === cents))
        continue;
      if (qualified(part)) return scopeQuestion;
      if (
        index > 0 &&
        /^(?:staff|members?|students?|volunteers?)[- ]only(?: (?:rate|tickets?|offer))?[:.]?$/i.test(
          parts[index - 1].trim(),
        )
      )
        return scopeQuestion;
      const next = parts[index + 1]?.trim();
      if (
        next &&
        /^(?:this |that |the (?:price|quote|amount) |match only |apply (?:it|this) only )/i.test(
          next,
        ) &&
        qualified(next)
      )
        return scopeQuestion;
    }
  }
}
