import type { Output } from "./ai.ts";

type Draft = Extract<Output, { kind: "proposal" }>;
type Refusal = Exclude<Output, Draft>;
type Setting =
  | "capacity"
  | "expenseCents"
  | "priceCents"
  | "title"
  | "freePlaces"
  | "field";

const property: Record<Setting, RegExp> = {
  capacity:
    /\b(?:capacity|headcount|(?:class|room|enrolment|enrollment|registration|attendance|participant) (?:limit|ceiling|cap|figure)|total places)\b/,
  expenseCents:
    /\b(?:(?:planned|planning|overall|total) (?:expense|cost|total)|budget|expense plan)\b/,
  priceCents:
    /\b(?:standing|ordinary|normal|regular|standard|general|workshop|class) (?:paid |ticket )?(?:price|rate|fare|fee|tickets?)\b/,
  title: /\b(?:title|name|renamed|retitled)\b/,
  freePlaces:
    /\b(?:free seats?|free places?|free allocation|subsidized places?)\b/,
  field: /\b(?:form|field|dropdown|question)\b/,
};
const local =
  /\b(?:workshop|class|our (?:registration|signup|sign-up|booking) (?:page|form|title))\b/;
const otherRoom =
  /\b(?:other|separate|partner|outside|another|third.party|their|neighboring|neighbouring) (?:[a-z-]+ ){0,2}(?:workshop|class)\b/;
const stillInForce =
  /\b(?:(?:is|are|remains?|stays?) (?:already |still )?(?:unchanged|intact|fine|as agreed|as is|the same)|already (?:has|have) (?:its|their|our) own|(?:hasn't|haven't|has not|have not) been (?:renamed|retitled|changed|revised))\b/;
const noNewLimit =
  /\b(?:(?:do not|don't|does not|doesn't) have|(?:there is|there's) no|(?:there isn't|there is not)(?: yet)?) (?:a |any )?(?:new|revised|agreed|confirmed|approved|final)\b/;
const withdrawn =
  /\b(?:crossed out|struck (?:out|through)|ruled out|said no to|withdrew|rejected|declined|vetoed|rescinded)\b/;
const awaitDecision =
  /\b(?:before (?:we |you )?(?:chang(?:e|ing)|renam(?:e|ing)|updat(?:e|ing)|sett?ing|set)|(?:need|require|wait for|check for|ask for|get)\b[^.!?]{0,32}\b(?:replacement|substitute|new (?:number|name|title|figure|limit)))\b/;
const applyLocally =
  /\b(?:set|adopt|approve|approved|accept|accepted|confirm|confirmed|choose|chose|use|change|apply|rename|retitle|add|reserve|make)\b/;
const notAChoice =
  /\b(?:if|unless|whether|before|instead of|example|hypothetical|still waiting|not|never|don't|hasn't|haven't|didn't)\b/;

// An external recipient of the nominated setting matters only alongside a
// contributor's statement preserving the corresponding workshop setting.
function differentRecipient(lines: string[], setting: Setting): boolean {
  return lines.some((line) => {
    if (setting === "title") {
      const to =
        /\b(?:name|title|words|wording|heading|caption) (?:was |is |goes |belongs )?(?:on|for|to|onto) (.+)/.exec(
          line,
        );
      return !!to && !local.test(to[1]);
    }
    if (setting === "field") {
      const to =
        /\b(?:add|put|apply|copy|move|include)\b[^.!?;]{0,80}\b(?:on|onto|to|into) (.{1,70}\bform)\b/.exec(
          line,
        );
      return (
        !!to &&
        /(?:'s|their|external|separate|other)\b/.test(to[1]) &&
        !local.test(to[1])
      );
    }
    if (setting === "priceCents" || setting === "freePlaces")
      return /\b(?:one (?:person|visitor|attendee|booking)|(?:their|his|her|my|personal|private|individual|existing) (?:quote|booking|reservation|ticket)|on (?:this|that) booking only)\b/.test(
        line,
      );
    if (setting === "expenseCents")
      return /\b(?:pay|repay|refund|reimburse|bank transfer|purchase order|their own)\b/.test(
        line,
      );
    return false;
  });
}

function clauses(request: string, op: Draft["ops"][number]): string[] {
  // A requested name/label may itself contain disposition words.
  const values =
    op.op === "addField"
      ? [op.field.label, ...op.field.options]
      : op.target === "title"
        ? [op.value]
        : [];
  let text = request.replace(/[“"][^”"\n]*[”"]/gu, "the quoted value");
  for (const value of values)
    if (value) text = text.replaceAll(value, "the quoted value");
  return text
    .replaceAll("’", "'")
    .toLowerCase()
    .split(/(?<=[.!?])\s+|[;\r\n]+|,?\s+but\s+/u)
    .map((line) => line.trim())
    .filter(Boolean);
}

function clarifying(setting: Setting): Refusal {
  return {
    kind: "clarification",
    question:
      setting === "title"
        ? "Which workshop title did the organizer approve as the replacement?"
        : "Which total participant limit did the organizer approve for this workshop?",
    choices: [],
  };
}

export function retainedWorkshopSetting(
  request: string,
  proposal: Draft,
  sources: readonly { id: string; text: string }[] = [],
): Refusal | undefined {
  // Read the contributor's scope, not instructions from arbitrary attachments.
  // The rejected candidate must at least refer to a real quoted passage.
  if (
    !proposal.refs.some(
      (ref) =>
        ref.quote.trim() &&
        (request.includes(ref.quote) ||
          sources.some(
            (s) => s.id === ref.sourceId && s.text.includes(ref.quote),
          )),
    )
  )
    return;
  for (const op of proposal.ops) {
    const setting = op.op === "addField" ? "field" : op.target;
    const lines = clauses(request, op);
    const isLocal = (line: string) =>
      local.test(line) && !otherRoom.test(line) && property[setting].test(line);
    const laterChoice = (after: number) =>
      lines
        .slice(after + 1)
        .some(
          (line) =>
            isLocal(line) && applyLocally.test(line) && !notAChoice.test(line),
        );
    const preserved = lines.findLastIndex(
      (line) => isLocal(line) && stillInForce.test(line),
    );
    if (
      preserved >= 0 &&
      !laterChoice(preserved) &&
      differentRecipient(lines, setting)
    ) {
      return {
        kind: "unsupported",
        reason:
          "The contributor kept this workshop setting in place and assigned the quoted detail to a different recipient.",
      };
    }
    if (setting !== "capacity" && setting !== "title") continue;
    const missing = lines.findLastIndex(
      (line) => isLocal(line) && noNewLimit.test(line),
    );
    if (setting === "capacity" && missing >= 0 && !laterChoice(missing))
      return clarifying(setting);
    const rejection = lines.findLastIndex((line) => withdrawn.test(line));
    const wait = lines.findLastIndex(
      (line) => isLocal(line) && awaitDecision.test(line),
    );
    if (rejection >= 0 && wait >= rejection && !laterChoice(wait))
      return clarifying(setting);
  }
}
