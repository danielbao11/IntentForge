import type { Op } from "../packages/semantic-engine/types.ts";
import type { Output } from "./ai.ts";

// A source can supply a spelling, a set of choices or a price without granting
// permission to store it in this room. Check the destination of the change the
// contributor requested, using only their request. Model text grants no scope.
const localPlace =
  /\b(?:this workshop|our workshop|the workshop|registration (?:form|page|app)|local (?:form|question|field))\b/i;
const externalPlace =
  /\b(?:external(?:ly)?|third[- ]party|off[- ]site|partner['’]s|venue['’]s|library['’]s|corporate registry|legal name of (?:the |our |a )?(?:company|business|organization))\b/i;
const publishedObject =
  /\b(?:surveys?|forms?|sites?|websites?|galler(?:y|ies)|catalog(?:ue)?s?|platforms?|calendars?|translator|software|listing|registry|company|business|organization)\b/i;
const issuedRecord =
  /\b(?:old|past|earlier|previous(?:ly)?|already|original|existing|issued|submitted|historic(?:al)?|specific attendee['’]s)\b[^.!?;]{0,55}\b(?:answers?|invoices?|certificates?|records?|responses?|submissions?)\b/i;
const mutate =
  /^(?:(?:please|now|then)\s+|(?:we|i) (?:need|want|ask) (?:you to )?)*(?:copy|transfer|send|reissue|recode|patch|translate|rename|change|replace|overwrite|save over|update|edit|correct|publish|post|put|apply|write|set|add|move|use)\b/i;
const referringWrite =
  /^(?:please )?(?:put|save|publish|post|change|update|replace) (?:it|them|that|the title|the name|the question) (?:there|on it|in it|on that (?:site|page|form))\b/i;
const sourceUse =
  /^(?:please )?(?:use|copy|read|take|get|transfer|send)\b.*?\b(?:as|for|into|to)\s+(.+)$/i;
const explicitlyPreserved =
  /\b(?:keep(?:ing)?|leav(?:e|ing)|preserv(?:e|ing)|retain(?:ing)?)\b.{0,75}\b(?:unchanged|intact|alone|as (?:it|they) (?:is|are)|as before|exactly as)\b/i;
const noChange =
  /\b(?:no (?:change|addition|update) to|without (?:changing|altering|adding|updating)|do not (?:add|change|alter|update))\b/i;
const referenceOnly =
  /^(?:do not|don't|without|instead of|rather than|never|ignore|leave|keep|preserve|retain)\b/i;

function localTarget(line: string, op: Op) {
  if (op.op === "addField")
    return /\b(?:form|question|dropdown|field)\b/i.test(line);
  if (op.target === "title")
    return /\b(?:name|title|heading|registration page)\b/i.test(line);
  if (op.target === "priceCents")
    return /\b(?:regular|default|general|standard|public|standing|workshop[- ]wide)\b.{0,25}\b(?:rate|price|fare|ticket)\b/i.test(
      line,
    );
  return false;
}

function protectedRoomTarget(line: string, op: Op) {
  // Read the object of the negation, not another object earlier in the same
  // sentence (e.g. “change our title without changing their external site”).
  const start = line.search(noChange);
  const tail = start < 0 ? line : line.slice(start);
  if (
    !localTarget(tail, op) &&
    !/\b(?:this|our|the) workshop[.!?]?$/i.test(tail)
  )
    return false;
  if (externalPlace.test(tail) || issuedRecord.test(tail)) return false;
  return (
    (start >= 0 || explicitlyPreserved.test(tail)) &&
    (localPlace.test(tail) ||
      (op.op === "set" && op.target === "priceCents") ||
      (op.op === "addField" && /\b(?:form|local)\b/i.test(tail)))
  );
}

function destination(request: string, op: Op) {
  if (op.op === "set" && !["title", "priceCents"].includes(op.target)) return;
  const lines = request
    .toLowerCase()
    .replace(/[“"][^”"\n]+[”"]/g, "quoted wording")
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const forbidden = lines.some((l) => protectedRoomTarget(l, op));
  if (op.op === "set" && op.target === "priceCents") {
    const restricted = lines.some(
      (l) =>
        !referenceOnly.test(l) &&
        /\b(?:exception|concession|special rate|personal rate)\b/.test(l) &&
        /\b(?:only|alone|solely|exclusively)\b/.test(l) &&
        /\b(?:identified|named|that|specific|this|one|their)\b.{0,24}\b(?:ticket|booking|reservation|registrant|participant)\b/.test(
          l,
        ),
    );
    const shared = lines.some(
      (l) =>
        !referenceOnly.test(l) &&
        /\b(?:buys?|covers?|admits?|includes?|entry|admission)\b/.test(l) &&
        /\b(?:whole|entire)\s+(?:family|team|group|household|party)\b|\b(?:under|on|with) (?:one|a single|the same) (?:family|team|group|household|shared) (?:booking|ticket|reservation|pass)\b/.test(
          l,
        ) &&
        !/\b(?:each|separately|per person|per attendee)\b/.test(l),
    );
    if (shared)
      return "Each registration reserves one paid place. A ticket admitting a household or group requires a different ticket type.";
    if (restricted || forbidden)
      return "The proposed price would apply to every new paid registration. This request keeps that price in place or applies only to one booking.";
    return;
  }
  const label = op.op === "addField" ? "registration form" : "workshop title";
  if (forbidden)
    return `The request preserves this workshop’s ${label}. A proposal here would change it.`;
  let priorExternal = false;
  let priorRecord = false;
  for (const line of lines) {
    // Conditions and negated imperatives cannot authorize the external action.
    const command = line.split(
      /,?\s+\b(?:without|instead of|rather than|while (?:leaving|keeping)|but do not)\b/i,
    )[0];
    const external =
      externalPlace.test(command) && publishedObject.test(command);
    const historic: boolean =
      issuedRecord.test(command) ||
      (priorRecord &&
        /^(?:reissue|rewrite|correct|amend|change|replace) (?:their|its|the|that) (?:issued |saved )?(?:certificate|invoice|answer|record|submission)\b/.test(
          command,
        ));
    if (mutate.test(command) && !referenceOnly.test(command)) {
      const [destination, source] = command.split(
        /\s+\b(?:from|based on|according to|as shown on)\b/i,
        2,
      );
      const receiver = sourceUse.exec(command)?.[1];
      const localCopy =
        (receiver &&
          localPlace.test(receiver) &&
          localTarget(receiver, op) &&
          !externalPlace.test(receiver)) ||
        (source !== undefined &&
          localPlace.test(destination) &&
          localTarget(destination, op) &&
          !externalPlace.test(destination));
      if (
        !localCopy &&
        (external ||
          historic ||
          (priorExternal && referringWrite.test(command)))
      )
        return historic
          ? "The requested destination is an existing record. This room preserves issued records and their original answers."
          : `The requested destination is outside this room. A proposal here would only change its ${label}.`;
    }
    priorExternal = external;
    priorRecord = historic;
  }
}

export function reviewProposalDestination(
  request: string,
  output: Output,
): Output {
  if (output.kind !== "proposal") return output;
  for (const op of output.ops) {
    const reason = destination(request, op);
    if (reason) return { kind: "unsupported", reason };
  }
  return output;
}
