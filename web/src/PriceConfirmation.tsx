import { useId, useState } from "react";
import { quotedPriceChoices } from "../../packages/semantic-engine/quoted-usd";
import type { Proposal, Room } from "./types";
import { money } from "./types";
import { Notice } from "./ui";
import type { Send } from "./Dialogs";

export function PriceConfirmation({
  room,
  parent,
  parentId,
  request,
  linked,
  send,
  done,
  back,
}: {
  room: Room;
  parent?: Proposal;
  parentId?: string;
  request: string;
  linked: string[];
  send: Send;
  done: (id: string) => void;
  back: () => void;
}) {
  const [note, setNote] = useState(parent?.request ?? request);
  const [source, setSource] = useState("");
  const [picked, setPicked] = useState("");
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState("");
  const radioName = useId();
  const view = () => ({
    head: room.head,
    versions: Object.fromEntries(room.sources.map((s) => [s.id, s.version])),
  });
  const [seen, setSeen] = useState(view);
  const docs = room.sources.filter((s) => !s.id.startsWith("request-"));
  const ids = Array.from(
    new Set([
      ...(parent?.sourceIds ?? []).filter((id) => !id.startsWith("request-")),
      ...linked.filter((id) => !id.startsWith("request-")),
      ...(source && source !== "@request" ? [source] : []),
    ]),
  );
  if (!ids.length) ids.push("brief");
  const relevant = Array.from(
    new Set([...ids, room.rules.price.sourceId, room.rules.budget.sourceId]),
  );
  const versions = Object.fromEntries(
    relevant.map((id) => [id, seen.versions[id]]),
  );
  const fresh =
    room.head === seen.head &&
    relevant.every(
      (id) =>
        room.sources.find((s) => s.id === id)?.version === seen.versions[id],
    );
  const chosenDoc = docs.find((s) => s.id === source);
  const choices = quotedPriceChoices(
    source === "@request" ? note : (chosenDoc?.text ?? ""),
  );
  const chosen = choices.find(
    (c) => JSON.stringify([c.quote, c.literal]) === picked,
  );
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (working || !chosen || !fresh || !note.trim()) return;
    setWorking(true);
    setFailure("");
    try {
      const result = await send<{ proposalId: string }>("confirmprice", {
        request: note.trim(),
        ...(parentId ? { parentId } : {}),
        sourceIds: ids,
        baseHead: seen.head,
        sourceVersions: versions,
        sourceId: source,
        quote: chosen.quote,
        literal: chosen.literal,
      });
      done(result.proposalId);
    } catch (err) {
      setFailure(
        err instanceof Error ? err.message : "The proposal could not be saved.",
      );
    } finally {
      setWorking(false);
    }
  };
  return (
    <form className="stack citation-confirmation" onSubmit={submit}>
      <div className="revision-context">
        <h3>Choose the price for one future paid ticket</h3>
        <p>
          Your selection creates a proposal for the organizer to review. This
          step uses no model calls.
        </p>
      </div>
      {parentId ? (
        <section>
          <h3>Original request</h3>
          <blockquote>{note}</blockquote>
        </section>
      ) : (
        <label className="field">
          Original request
          <textarea
            required
            maxLength={800}
            rows={3}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (source === "@request") setPicked("");
            }}
          />
        </label>
      )}
      <label className="field">
        Price source
        <select
          required
          data-dialog-focus
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPicked("");
            setFailure("");
          }}
        >
          <option value="">Choose a source</option>
          <option value="@request">Original request</option>
          {docs.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} · v{s.version}
            </option>
          ))}
        </select>
      </label>
      {source &&
        (choices.length ? (
          <fieldset className="price-options">
            <legend>Quoted ticket price</legend>
            {choices.map((c) => {
              const value = JSON.stringify([c.quote, c.literal]);
              return (
                <label key={value}>
                  <input
                    type="radio"
                    name={radioName}
                    checked={picked === value}
                    onChange={() => setPicked(value)}
                    required
                  />
                  <span>
                    <strong>{c.literal}</strong>
                    <span>{c.quote}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
        ) : (
          <p role="status">
            This source has no quoted USD amount to select. Choose another
            source, or enter a price in a structured edit.
          </p>
        ))}
      {chosen && (
        <p className="field-sample">
          Current ticket {money(room.spec.priceCents)} → proposed{" "}
          {money(chosen.cents)}. Earlier bookings keep their quotes.
        </p>
      )}
      {!fresh && (
        <section className="revision-context">
          <h3>Review changed context</h3>
          <p>
            The workshop or a linked source changed while you were choosing the
            price.
          </p>
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              setSeen(view());
              setPicked("");
              setFailure("");
            }}
          >
            Use current wording
          </button>
        </section>
      )}
      {failure && <Notice bad>{failure}</Notice>}
      <div className="thread-actions">
        <button
          className="btn primary"
          disabled={working || !fresh || !chosen || !note.trim()}
        >
          {working ? "Saving proposal…" : "Propose selected price"}
        </button>
        <button
          type="button"
          className="link"
          disabled={working}
          onClick={back}
        >
          Back to request
        </button>
      </div>
    </form>
  );
}
