// Resolve references only to pinned, fully named room sources. Source-routing
// sentences may be omitted from semantic analysis, but never from the stored request.
type Source = { id: string; text: string; truncated?: boolean };
const clauses = (text: string) =>
  text
    .trim()
    .split(/(?<=[.!?])\s+|[\r\n]+/u)
    .filter(Boolean);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const historical =
  /^(?:(?:keep|retain) # (?:only )?(?:as (?:an? )?(?:obsolete|historical|archived) (?:comparison|reference)|for (?:the )?history(?: of (?:a|the) (?:different|earlier|prior) (?:session|workshop|event))?)|# (?:(?:is|was) (?:attached |included )?as (?:an? )?(?:obsolete|historical|archived) (?:comparison|reference)|(?:records|describes) (?:the )?(?:superseded|earlier|prior|previous) (?:arrangement|season|decision|session)))$/i;
const ownInstructions =
  /^(?:(?:my|our|these) (?:instructions|decisions)(?: below| above)? (?:apply to|are for) this (?:room|workshop)|(?:our|this) (?:live|current) (?:booking|workshop) uses the (?:terms|decision) in this message|when drafting this change, take the current decision from me)$/i;
export function proofSource(
  request: string,
  sources: readonly Source[],
  titles?: ReadonlyMap<string, string>,
) {
  const own = sources.find(
    (s) => s.id.startsWith("request-") && s.text === request && !s.truncated,
  );
  if (!own) return;
  const named = sources
    .filter((s) => s !== own && s.id !== "brief" && titles?.get(s.id))
    .map((source) => ({ source, title: titles!.get(source.id)! }))
    .sort((a, b) => b.title.length - a.title.length);
  if (new Set(named.map((n) => n.title.toLowerCase())).size !== named.length)
    return;
  const active = new Set<Source>();
  const retired = new Set<Source>();
  const substantive: string[] = [];
  for (const clause of clauses(request)) {
    let marked = clause.trim().replace(/[.!?]$/, "");
    const mentioned: Source[] = [];
    for (const { source, title } of named) {
      const re = new RegExp(
        "(?<![\\p{L}\\p{N}])" + esc(title) + "(?![\\p{L}\\p{N}])",
        "giu",
      );
      if (!re.test(marked)) continue;
      mentioned.push(source);
      marked = marked.replace(re, "#");
    }
    if (mentioned.length === 1 && historical.test(marked)) {
      retired.add(mentioned[0]);
      continue;
    }
    if (!mentioned.length && ownInstructions.test(marked)) continue;
    for (const doc of mentioned) active.add(doc);
    substantive.push(clause);
  }
  if (
    !substantive.length ||
    active.size > 1 ||
    [...active].some((s) => retired.has(s))
  )
    return;
  const chosen = [...active][0] ?? own;
  if (chosen.truncated) return;
  return {
    source: chosen,
    title: titles?.get(chosen.id),
    instructions: substantive.join(" "),
    parts: chosen === own ? substantive : clauses(chosen.text),
  };
}
