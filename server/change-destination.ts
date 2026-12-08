import type { Op } from "../packages/semantic-engine/types.ts";
import { citedMoney } from "../packages/semantic-engine/quoted-usd.ts";

// The operation language changes this workshop. A valid title, form schema
// or amount does not by itself authorize a change to another destination.
const split = (t: string) =>
  t
    .trim()
    .split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((x) => x.trim());
const quote = /"[^"\r\n]+"|“[^”\r\n]+”|‘[^’\r\n]+’/g;
const action =
  /^(?:(?:please|now) |(?:we|I) (?:need|want|ask) (?:you to )?|the (?:team|committee|organizer) (?:asks?|requires?|wants?) (?:you to )?)?(?:change|rename|update|publish|post|replace|put|set|revise|write|rewrite|overwrite|backfill|alter|fill|assign|give|apply|use|make|correct|edit)\b/i;
const historic =
  /\b(?:previous(?:ly)?|prior|old|historic(?:al)?|existing|already|past|earlier)\b[^.!?;]{0,32}\b(?:registrations?|records?|answers?|bookings?|submissions?)\b|\b(?:registrations?|bookings?|records?) (?:already |previously )?(?:made|submitted|saved|confirmed)\b/i;
const rewrite =
  /\b(?:writ(?:e|ten)|re?writ(?:e|ten)|overwrit(?:e|ten)|replac(?:e|ed)|backfill(?:ed)?|alter(?:ed)?|fill(?:ed)?|insert(?:ed)?|assigned?|set|change(?:d)?|correct(?:ed)?|edit(?:ed)?|update(?:d)?)\b/i;
const external =
  /\b(?:external|third[- ]party|off[- ]site|venue['’]s|publicity partner['’]s)\b[^.!?;]{0,42}\b(?:listing|calendar|website|site|catalog(?:ue)?|page|directory|platform|account)\b|\b(?:external |venue |publisher['’]s )?publishing account\b/i;
const leavesInternal =
  /\b(?:leave|keep) (?:our |the )?(?:workshop |registration )?(?:app(?:lication)? |internal |form )?(?:name|title) (?:alone|unchanged|as it is)\b/i;
const privatePrice =
  "A private concession on one booking does not set the standing price for new registrations.";
const historicalRecords =
  "Existing registration answers and quoted prices are preserved. This workshop can change the form for future registrations.";
const externalTitle =
  "The workshop can change its own title. Publishing a title to an external listing is outside this room.";
export function requestedDestination(request: string): string | undefined {
  const clauses = split(request.replace(quote, "quoted text"));
  if (
    clauses.some((p) =>
      /\b(?:if|whether|unless|suppose|hypothetical)\b|\?/i.test(p),
    )
  )
    return;
  const titleScope = clauses.some((p) => leavesInternal.test(p));
  for (const p of clauses) {
    if (
      !action.test(p) ||
      /\b(?:do not|don't|never|without|instead of|avoid)\b/i.test(p)
    )
      continue;
    if (
      external.test(p) &&
      /\b(?:name|title|publish|post)\b/i.test(p) &&
      (titleScope || /\b(?:only|just|exclusively|publish|post)\b/i.test(p))
    )
      return externalTitle;
    if (
      historic.test(p) &&
      rewrite.test(p) &&
      !/\b(?:unchanged|leave (?:them|these|those) alone|keep their (?:original|existing)|retain their (?:original|existing)|preserv(?:e|ing)|remain as)\b/i.test(
        p,
      )
    )
      return historicalRecords;
  }
  // An amount first mentioned for a person becomes a one-record concession
  // when a later instruction explicitly attaches it only to that booking.
  if (
    citedMoney(request, request).length &&
    clauses.some(
      (p) =>
        action.test(p) &&
        /\b(?:exception|concession|private (?:rate|fare|quote|discount))\b/i.test(
          p,
        ) &&
        /\b(?:only|just|exclusively) (?:on |for |to )?(?:that|this|the named|the specific) (?:paid )?(?:booking|reservation|registration|attendee|registrant|person)\b|\b(?:on|for|to) (?:that|this|the named) (?:booking|reservation|registration) (?:alone|only)\b/i.test(
          p,
        ),
    )
  )
    return privatePrice;
}
type Source = { id: string; text: string; truncated?: boolean };
type Proposal = {
  kind: "proposal";
  interpretation: string;
  ops: Op[];
  refs: { sourceId: string; quote: string }[];
};
const descriptor = /^[\p{L}\p{N}][\p{L}\p{N} '’\-]{0,48}$/u;
export function readFieldSpecification(
  request: string,
  sources: readonly Source[],
): Proposal | undefined {
  const source = sources.at(-1);
  if (
    !source?.id.startsWith("request-") ||
    source.truncated ||
    source.text !== request ||
    sources.slice(0, -1).some((s) => s.id !== "brief") ||
    request.length > 360 ||
    requestedDestination(request)
  )
    return;
  const parts = split(request).map((p) => p.replace(/[.!]$/, ""));
  if (
    parts.length < 2 ||
    parts.length > 5 ||
    /\b(?:draft|conditional|if|unless|might|previous version|mandatory|required|rather than|instead of|wait|staff.only)\b|\?/i.test(
      request,
    )
  )
    return;
  const authority =
    /^(?:please )?(?:add|create|include|insert|use|give (?:the |each |a )?visitor) (?:it as |the |a |an |the new |a new |an? new )*(?:new )?optional (?:single[- ]select )?(?:dropdown|select field|field|menu)(?: (?:for (?:people filling in the form now|future registrations|new registrants)|on future registrations|with those options in that order))?$/i;
  const nonmutating =
    /^(?:(?:here|this) is (?:how|where) (?:we (?:want|plan)|the (?:team|organizer|owner) (?:wants|plans)) to (?:use|apply|add) (?:it|the field)|(?:the|our) (?:target|affected|future) (?:audience|records|registrants|forms) (?:matter|are (?:important|relevant))|(?:people|participants|attendees|registrants) who (?:have )?already (?:booked|registered) (?:keep|retain) their original (?:records|answers))$/i;
  let field: { id: string; label: string; options: string[] } | undefined;
  let active = false;
  for (const p of parts) {
    if (authority.test(p)) {
      active = true;
      continue;
    }
    if (nonmutating.test(p)) continue;
    const spec =
      /^(?:for [\p{L}][\p{L} '’\-]{0,55}, )?(?:(?:we|i) have |(?:use|read|follow) )?(?:an? |the )?optional (?:dropdown|select field|selector) (?:specification|spec|definition)\s*:\s*([a-zA-Z][\w-]{0,47}),\s*(?:field )?label\s*[:=]?\s*([^,;]+),\s*(?:(?:ordered|menu) )?(?:choices|options|answers)\s*[:=]?\s*(.+)$/iu.exec(
        p,
      );
    const named =
      /^(?:please )?(?:work with|use|take) (?:[\p{L}][\p{L} '’\-]{0,50}['’]s |the |our )?(?:form )?field ([a-zA-Z][\w-]{0,47}),\s*([^,;]+),\s*whose (?:menu|list of choices|list of options) (?:runs|lists|contains) (.+)$/iu.exec(
        p,
      );
    const m = spec ?? named;
    if (!m || field) return;
    const options = m[3]
      .replace(/,? in (?:that |this )?(?:exact )?order$/i, "")
      .split(/\s*(?:,|\|)\s*/);
    if (
      ![m[2], ...options].every(
        (x) =>
          descriptor.test(x) &&
          !/\b(?:and|but|or|also|if|unless|only|instead|after|before|with|change|add|remove|both)\b/i.test(
            x,
          ),
      ) ||
      options.length < 2 ||
      options.length > 12 ||
      new Set(options.map((s) => s.toLowerCase())).size !== options.length
    )
      return;
    field = { id: m[1], label: m[2], options };
  }
  if (!field || !active) return;
  return {
    kind: "proposal",
    interpretation: "Add the optional " + field.label + " dropdown.",
    ops: [
      { op: "addField", field: { ...field, kind: "select", required: false } },
    ],
    refs: [{ sourceId: source.id, quote: request }],
  };
}
