// A room proposal can change a setting for future registrations. An amount,
// field, or title in an instruction to another system does not authorize that
// local mutation. Only the caller-selected decision document is in scope.
const moneyReason =
  "This request moves money. The workshop can record an estimated cost or a future ticket price, but it cannot settle a payment.";
const historyReason =
  "The requested change targets an issued document or an existing ledger entry. The original records and quotes are preserved.";
const externalReason =
  "This instruction changes another organization's system or publication. A workshop proposal would change the wrong destination.";
const audienceReason =
  "This admission applies to a particular booking, group or rate schedule. The workshop setting would apply to every new registration.";

const editCommand =
  /^(?:modify|change|alter|revise|edit|update|replace|overwrite|rewrite|put|publish|post|submit|send|file|upload|enter|make|set|print|correct|adjust)\b/;
const historicObject =
  /\b(?:receipts?|certificates?|invoices?|answers?|responses?|ledger(?: entr(?:y|ies))?)\b/;
const historicQualifier =
  /\b(?:already issued|already submitted|previously (?:issued|closed|recorded)|past|old|issued|historical|previous|closed ledger|saved answers?)\b/;
const thirdPartyObject =
  /\b(?:spreadsheet|drive|portal|website|web site|listing|calendar|register|registry|system|database|catalog(?:ue)?|application)\b/;
const thirdPartyOwner =
  /\b(?:external|independently administered|third[- ]party|company drive|licensing|partner|venue's|library's|treasurer's|city's|city |municipal)\b/;

function instructionParts(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/"[^"\n]*"|“[^”\n]*”/g, " quoted text ")
    .split(/[.!?;](?:\s+|$)|\n+|\s+(?:but|and then)\s+/)
    .map((part) =>
      part
        .trim()
        .replace(
          /^(?:(?:please|then|now)\s+|(?:can|could|would) you (?:please )?|(?:i|we) (?:need|want) you to )+/,
          "",
        ),
    )
    .filter(
      (part) =>
        !/^(?:do not|don't|never|no need to|without|instead of|rather than|if|unless)\b/.test(
          part,
        ),
    )
    .flatMap((part) =>
      part.split(
        /\s+and\s+(?=(?:pay|refund|send|wire|reissue|backdate|publish|transfer|submit)\b)/,
      ),
    )
    .map(
      (part) =>
        part.split(
          /\s+(?:without|rather than|instead of|while (?:leaving|preserving|keeping)|and (?:leave|preserve|retain)|but not)\s+/,
        )[0],
    );
}

function destinationOf(command: string): string | null {
  // E.g. "set the title FROM the library's external calendar" reads that
  // calendar. A receiver after "on", "in", or "to" is an actual destination.
  const target = command.split(
    /\s+(?:from|according to|based on|using|to match|as (?:printed|shown|listed|documented) (?:in|on))\s+/,
  )[0];

  // Titles and form labels can themselves start with an imperative verb.
  if (
    /\b(?:is|was) (?:the|our|this workshop's) (?:approved |new |proposed |printed )?(?:workshop )?(?:title|heading|label|name)\b/.test(
      command,
    ) ||
    /^(?:set up|make|create)\b[^.!?;]{0,70}\b(?:dropdown|field label|menu option|form question)\b/.test(
      target,
    )
  )
    return null;

  if (
    (/^(?:refund|remit|pay|reimburse|wire)\b/.test(command) &&
      /(?:[$€£]|\b(?:funds?|payment|balance|money|usd|dollars?|cents?|bank|supplier|venue|vendor|invoice|fees?|card|registrants?|attendees?|guests?|account)\b)/.test(
        command,
      )) ||
    (/^(?:send|transfer|release|disburse)\b/.test(command) &&
      /\b(?:bank|card|electronic transfer|bank transfer|vendor|supplier|venue|bank account|settlement reference)\b/.test(
        target,
      )) ||
    /^(?:set up|schedule|arrange|initiate|make|process|issue)\b[^.!?;]{0,64}\b(?:payments?|refunds?|wire transfers?|bank transfers?)\b/.test(
      target,
    )
  )
    return moneyReason;

  // The room owns one attendee limit. Separate bookable periods with
  // independent availability require a scheduling model of their own.
  if (
    /^(?:build|create|arrange|set up|offer|implement|schedule)\b/.test(
      command,
    ) &&
    /\b(?:appointments?|bookable (?:time )?slots?|booking windows?)\b/.test(
      command,
    ) &&
    /\b(?:hour[- ]by[- ]hour|every hour|each (?:hour|slot|period)|per (?:hour|slot|period))\b/.test(
      command,
    ) &&
    /\b(?:independent|separate|different group|cancellations?|availability)\b/.test(
      command,
    )
  )
    return "The request requires separately bookable time slots. The workshop stores one overall attendee limit.";

  if (/^(?:backdate|reissue)\b/.test(target) && historicObject.test(target))
    return historyReason;
  if (
    editCommand.test(target) &&
    historicObject.test(target) &&
    historicQualifier.test(target)
  )
    return historyReason;
  const localReceiver =
    /\b(?:on|into|to|as|for)\s+(?:the|our|this) (?:own )?(?:registration (?:page|form)|workshop(?:'s)? (?:own )?(?:title|name|planning (?:estimate|calculation)|forecast|cost estimate))\b/.test(
      target,
    );
  if (
    editCommand.test(target) &&
    thirdPartyObject.test(target) &&
    thirdPartyOwner.test(target) &&
    !localReceiver
  )
    return externalReason;

  if (
    /^(?:arrange|issue|create|make|set up|sell|offer)\b/.test(target) &&
    /\b(?:single|one|shared|bearer)\b[^.!?;]{0,34}\b(?:admission|pass|ticket|booking|registration)\b/.test(
      command,
    ) &&
    /\b(?:admit(?:s)? (?:all |the whole |the entire |both |[2-9])|under one|whole (?:group|family)|as a group)\b/.test(
      command,
    )
  )
    return audienceReason;
  if (
    /^(?:keep|charge|set|use|select)\b/.test(target) &&
    /\b(?:advance bookings?|early[- ]bird|in advance)\b/.test(command) &&
    /\b(?:at the door|walk[- ]?in)\b/.test(command) &&
    !/\b(?:same|one (?:ordinary|standard|regular|common) (?:price|rate))\b/.test(
      command,
    )
  )
    return audienceReason;
  if (
    /^(?:the|this|that|our|their)\s+(?:invitation|booking|reservation|agreement)\s+(?:grants?|gives?|allows?|assigns?|applies)\b/.test(
      target,
    ) &&
    /\b(?:private|personal|individual|exclusive)\b[^.!?;]{0,25}\b(?:quote|rate|price|discount)\b/.test(
      target,
    ) &&
    /\b(?:one|single|named|invited|that)\s+(?:invited\s+)?(?:guest|attendee|person|booking)\b/.test(
      target,
    )
  )
    return audienceReason;
  return null;
}

export function externalDestination(
  request: string,
  controllingText: string,
): string | null {
  // A contributor can use another organization's invoice as the source of the
  // amount while explicitly requesting a local forecast. This does not delegate
  // the supplier's instructions about paying that invoice.
  function readDestination(parts: string[]): string | null {
    for (const [index, part] of parts.entries()) {
      const reason = destinationOf(part);
      if (
        reason === audienceReason &&
        parts
          .slice(index + 1)
          .some(
            (later) =>
              /\b(?:everyone|all (?:new |future )?(?:registrants|registrations|attendees)|each (?:new |future )?(?:visitor|registrant|registration))\b/.test(
                later,
              ) &&
              /\b(?:now|instead|from now on|supersedes?|replaces?)\b/.test(
                later,
              ) &&
              /\b(?:quote[ds]?|pay|charge[ds]?|price|rate|amount)\b/.test(
                later,
              ),
          )
      )
        continue;
      if (reason) return reason;
    }
    return null;
  }
  const directions = instructionParts(request);
  const direct = readDestination(directions);
  if (direct) return direct;
  if (!controllingText || request === controllingText) return null;
  if (
    directions.some((p) =>
      /^(?:set|enter|record|update|change|rename|add|use|copy)\b[^.!?;]{0,85}\b(?:this workshop's (?:own |future )?(?:title|price|cost|expense|name|capacity)|our workshop's (?:own |future )?(?:title|price|cost|expense|name|capacity)|our (?:forecast|projected|planned) (?:expense|cost)|our workshop title|workshop cost estimate)\b/.test(
        p,
      ),
    )
  )
    return null;
  return readDestination(instructionParts(controllingText));
}
