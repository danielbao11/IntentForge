import { useId } from "react";
import { citationPassages } from "../../packages/semantic-engine/citation-passages";
import type { Source } from "./types";

export type Citation = { sourceId: string; quote: string };

export function CitationPicker({
  sources,
  request,
  citation,
  choose,
  expanded,
}: {
  sources: Source[];
  request: string;
  citation?: Citation;
  choose: (value?: Citation) => void;
  expanded: boolean;
}) {
  const group = useId();
  const docs = [
    ...sources.map((s) => ({
      id: s.id,
      label: s.title + " · v" + s.version,
      text: s.text,
    })),
    ...(request.trim()
      ? [{ id: "@request", label: "Request note", text: request.trim() }]
      : []),
  ];
  if (!docs.length) return null;
  return (
    <fieldset className="citation-picker">
      <legend>
        Supporting passage <small>Optional</small>
      </legend>
      {docs.map((doc) => (
        <details
          className="source-excerpt"
          key={doc.id}
          open={
            (expanded &&
              doc.id !== "brief" &&
              (doc.id !== "@request" ||
                !sources.some((s) => s.id !== "brief"))) ||
            undefined
          }
        >
          <summary>{doc.label}</summary>
          {citationPassages(doc.text).map((quote) => (
            <label key={quote}>
              <input
                type="radio"
                name={group}
                checked={
                  citation?.sourceId === doc.id && citation.quote === quote
                }
                onChange={() => choose({ sourceId: doc.id, quote })}
              />
              <span>{quote}</span>
            </label>
          ))}
        </details>
      ))}
      {citation && (
        <button type="button" className="link" onClick={() => choose()}>
          Remove citation
        </button>
      )}
    </fieldset>
  );
}
