import type { Output } from "./ai.ts";
import { permittedCapacityDecision } from "./capacity-decision.ts";

type Source = { id: string; text: string; truncated?: boolean };
type Proposal = Extract<Output, { kind: "proposal" }>;

const lines = (text: string) =>
  text
    .trim()
    .split(/(?<=[.!?])\s+|[;\n]+/)
    .map((s) => s.trim());
const count = "(\\d{1,5})";
const unit = "(?:seats|places|participants|registrants|people|attendees)";
const end = "[.!]?$";
const expression = (pattern: string) => new RegExp("^" + pattern + end, "iu");
const pastRange =
  /\b(?:early|earlier|first|former|previous|old|original(?:ly)?|past)\b/i;
const range = /\b\d{1,5}\s*(?:to|through|[-–—])\s*\d{1,5}\b/i;
const stillOpen =
  /\b(?:might|unless|still|tentative|pending|draft|may|if|but|however|reopen|subject to|not|never|only|excluding|except|after|for staff)\b|[?]/i;
const awarded = [
  expression(
    "(?:we|the (?:organizer|[a-z -]{1,32} (?:clerk|board|office|committee))) (?:have |has )?(?:(?:struck|crossed) (?:it|that|the range) out and )?(?:approved|ratified|authorized|confirmed) (?:exactly |a total of )?" +
      count +
      " " +
      unit,
  ),
  expression(
    "(?:we|the organizer) (?:have |has )?(?:received|obtained) (?:a |the |our )?(?:(?:specific|signed|final|new) )*(?:licen[cs]e|permit|authorization) for (?:exactly )?" +
      count +
      "(?: " +
      unit +
      ")? (?:at|for) this (?:event|workshop)",
  ),
  expression(
    "(?:(?:we|the organizer) (?:counted|checked) the (?:installed |available )?(?:chairs|seats)(?: today)? and )?(?:the|our) (?:(?:new|signed|final|issued) )*(?:licen[cs]e|permit) (?:allows|authorizes|permits) " +
      count +
      " (?:in total|total " +
      unit +
      ")",
  ),
];
const assign = [
  expression(
    "(?:please )?(?:set|change|update) (?:the |our )?(?:workshop |total )*(?:capacity|headcount|registration limit) to " +
      count,
  ),
  expression(
    "(?:please )?(?:use|adopt) " +
      count +
      " as (?:the |our |[\\p{L}][\\p{L} -]{0,45}['’]s )?(?:maximum|total|final) (?:workshop )?(?:capacity|headcount|attendance limit)",
  ),
];
const apply = expression(
  "(?:please )?(?:(?:register|admit|book) (?:against|using) (?:their|that|the) (?:approved|fixed|licensed|permitted|final) (?:maximum|limit|capacity)|(?:replace|set|update) (?:the|our) (?:workshop |total )?(?:capacity|headcount) (?:with|to) (?:the|that) (?:licensed|permitted|approved|final) (?:figure|limit|number))",
);
const signed = expression(
  "(?:the|our) (?:permit|licen[cs]e|permission) (?:is|was|has been) (?:signed|issued|approved)(?: and no (?:decision|approval|inspection) (?:is|remains) (?:outstanding|pending))?",
);

// Accept one issued count plus an instruction to apply it. Every remaining
// sentence must either retire an earlier interval or affirm that same decision.
function issuedAssignment(text: string) {
  let authorized = false,
    instructed = false,
    value: number | undefined;
  const quotes: string[] = [];
  let sawHistory = false;
  for (const line of lines(text)) {
    if (pastRange.test(line) && range.test(line)) {
      if (
        value !== undefined ||
        sawHistory ||
        stillOpen.test(line) ||
        /\b(?:and|instead|use|set|change|update|request|apply|choose|adopt|select|register|reserve|add|but|also)\b/i.test(
          line,
        ) ||
        (line.match(/\b\d+\b/g) ?? []).length !== 2 ||
        !/\b(?:people|attendees|notes|seats|places|drawings|headcount|capacity)\b/i.test(
          line,
        )
      )
        return;
      sawHistory = true;
      continue;
    }
    if (signed.test(line)) {
      authorized = true;
      continue;
    }
    if (apply.test(line)) {
      instructed = true;
      continue;
    }
    const decision = awarded.map((re) => re.exec(line)).find(Boolean);
    const action = assign.map((re) => re.exec(line)).find(Boolean);
    const match = decision ?? action;
    if (
      !match ||
      stillOpen.test(line) ||
      /\b(?:staff|member|volunteer|child|group|team|other|another|next|first|last|personal|family|tomorrow|yesterday|former|previous|cancelled|withdrawn)\b/i.test(
        line,
      )
    )
      return;
    const n = Number(match[1]);
    if (!n || n > 10000 || (value !== undefined && value !== n)) return;
    value = n;
    authorized ||= Boolean(decision);
    instructed ||= Boolean(action);
    quotes.push(line);
  }
  if (authorized && instructed && value !== undefined) return { value, quotes };
}

export function issuedCapacityDecision(text: string, capacitySource = false) {
  const assigned = issuedAssignment(text);
  return assigned
    ? { final: assigned.value }
    : permittedCapacityDecision(text, capacitySource);
}

function issuedRecord(source: Source, title: string) {
  const items = lines(source.text);
  if (items[0]?.replace(/[.!]$/, "") === title) items.shift();
  const passed =
    /^(?:the )?(?:room |venue |safety )?inspection (?:passed|was passed|has passed)[.!]?$/i;
  const cleared = expression(
    "(?:the )?(?:condition|requirement) (?:attached to|on) (?:the )?(?:proposed|initial) " +
      count +
      " (?:headcount|capacity|attendance limit) (?:is|was|has been) (?:satisfied|met|fulfilled)",
  );
  const final = expression(
    "(?:the )?final (?:maximum|headcount|capacity|attendance limit) (?:is|stands at) " +
      count,
  );
  if (items.length !== 3 || !passed.test(items[0])) return;
  const clearance = cleared.exec(items[1]),
    assignment = final.exec(items[2]);
  if (
    clearance &&
    assignment &&
    clearance[1] === assignment[1] &&
    Number(assignment[1]) > 0 &&
    Number(assignment[1]) <= 10000
  )
    return { value: Number(assignment[1]), quotes: [items[1], items[2]] };
}

// "If authorized" can delegate the decision to a named record. A price,
// unfulfilled condition, or permission for a different count is insufficient.
export function issuedCapacityDirective(
  request: string,
  sources: readonly Source[],
  titles?: ReadonlyMap<string, string>,
): Proposal | undefined {
  const original = sources.at(-1);
  if (
    !original?.id.startsWith("request-") ||
    original.truncated ||
    original.text !== request
  )
    return;
  let proof = sources.every((s) => s.id === "brief" || s.id === original.id)
    ? issuedAssignment(request)
    : undefined;
  let source = original;
  if (!proof && titles) {
    const named = sources
      .slice(0, -1)
      .filter(
        (s) =>
          s.id !== "brief" &&
          titles.get(s.id) &&
          request.toLowerCase().includes(titles.get(s.id)!.toLowerCase()),
      );
    if (named.length !== 1 || named[0].truncated) return;
    source = named[0];
    const title = titles.get(source.id)!;
    const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const delegation = new RegExp(
      "^(?:what is|which is) the (?:applicable|authorized|approved) (?:workshop )?(?:capacity|headcount|attendance limit) (?:according to|under) (?:the )?" +
        escaped +
        "(?: for [\\p{L}][\\p{L} '-]{0,65})?\\? (?:please )?(?:update|set|apply) (?:it|the capacity|the headcount) if authorized[.!]?$",
      "iu",
    );
    if (
      !delegation.test(request) ||
      /\b(?:another|other|staff|members|next|only|earlier|previous)\b/i.test(
        request,
      )
    )
      return;
    proof = issuedRecord(source, title);
  }
  if (!proof) return;
  return {
    kind: "proposal",
    interpretation:
      "Use the issued overall workshop capacity of " + proof.value + ".",
    ops: [{ op: "set", target: "capacity", value: proof.value }],
    refs: proof.quotes.map((quote) => ({ sourceId: source.id, quote })),
  };
}
