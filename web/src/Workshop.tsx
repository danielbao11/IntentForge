import { useMemo, useRef, useState } from "react";
import type {
  Registration,
  RegistrationInput,
  Room,
  Review,
  Spec,
} from "./types";
import { pendingRegistration } from "./room";
import { money, plan } from "./types";
import { Icon, Notice, Status } from "./ui";
type Props = {
  room: Room;
  review: Review | null;
  busy: boolean;
  showAccepted: () => void;
  lineage: (target: string) => void;
  register: (
    payload: RegistrationInput,
  ) => Promise<{ registration: Registration }>;
  full: boolean;
  toggleFull: () => void;
};
function SeatSheet({
  spec,
  freeCount,
  paidCount,
}: {
  spec: Spec;
  freeCount: number;
  paidCount: number;
}) {
  const total = spec.capacity,
    individualSeats = total <= 80;
  const count = individualSeats ? total : 40;
  return (
    <figure className="seat-sheet">
      <div className="seat-map" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => {
          const pos = individualSeats ? i : (i * total) / count;
          return (
            <i
              key={i}
              className={
                (pos < spec.freePlaces ? "free" : "paid") +
                (pos < freeCount ||
                (pos >= spec.freePlaces && pos < spec.freePlaces + paidCount)
                  ? " taken"
                  : "")
              }
            />
          );
        })}
      </div>
      <figcaption>
        {total} places {individualSeats ? "in total" : "· proportional view"}
      </figcaption>
    </figure>
  );
}
function Records({
  records,
  fields,
  revisions,
  lineage,
}: {
  records: Registration[];
  revisions: Room["revisions"];
  fields: Spec["fields"];
  lineage: Props["lineage"];
}) {
  const [filter, setFilter] = useState("all");
  const visibleFields = (r: Registration) => {
    // Keep labels from the form the attendee submitted, even after configuration restoration.
    const original =
      revisions.find((entry) => entry.head === r.creationRevision)?.spec
        .fields || [];
    return [
      ...original,
      ...fields.filter((f) => !original.some((o) => o.id === f.id)),
    ];
  };
  const shown = records.filter((r) => filter === "all" || r.status === filter);
  return (
    <section className="records">
      <div className="spread">
        <h2>Registration records</h2>
        <label className="sr-only" htmlFor="record-filter">
          Filter records
        </label>
        <select
          id="record-filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All records</option>
          <option value="confirmed">Confirmed</option>
          <option value="waitlisted">Waitlisted</option>
        </select>
      </div>
      {shown.length === 0 ? (
        <div className="empty">
          <Icon name="list" size={23} />
          <h3>
            {records.length ? "No matching records" : "No registrations yet"}
          </h3>
          <p>
            {records.length
              ? "Choose another status to see attendees."
              : "Reserve a fictional attendee’s place to see their ticket and original quote here."}
          </p>
        </div>
      ) : (
        <ul className="record-list">
          {shown.toReversed().map((r) => (
            <li key={r.id}>
              <div className="spread">
                <strong>{r.name}</strong>
                <strong>{money(r.quotedPriceCents)}</strong>
              </div>
              <div className="meta">
                {r.ticketTier === "free" ? "Free" : "Paid"} place · {r.status} ·
                Registered at revision {r.creationRevision}
              </div>
              {visibleFields(r).map((f) => (
                <div key={f.id} className="answer">
                  <button
                    className="link"
                    onClick={() => lineage("field." + f.id)}
                  >
                    {f.label}
                    <span className="sr-only"> history</span>
                    <Icon name="history" size={13} />
                  </button>
                  <span>{r.answers?.[f.id] || "Not provided"}</span>
                </div>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
export function Workshop({
  room,
  review,
  busy,
  showAccepted,
  lineage,
  register,
  full,
  toggleFull,
}: Props) {
  const original = pendingRegistration(room.roomId)?.payload;
  const [tab, setTab] = useState("form"),
    [name, setName] = useState(original?.name ?? ""),
    [tier, setTier] = useState<"paid" | "free">(original?.ticketTier ?? "paid"),
    [answers, setAnswers] = useState<Record<string, string>>(
      original?.answers ?? {},
    );
  const [sent, setSent] = useState(""),
    [fail, setFail] = useState(""),
    [terms, setTerms] = useState<number | null>(original?.head ?? null),
    [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const spec = review?.result.spec || room.spec;
  const calc = useMemo(
    () => review?.result.witness || plan(spec, room.registrations),
    [review, spec, room.registrations],
  );
  const freeLeft = spec.freePlaces - calc.freeConfirmed,
    paidLeft = calc.remainingPaid;
  const changedTerms = terms !== null && terms !== room.head;
  const available = tier === "paid" ? paidLeft : freeLeft;
  const updateTerms = () => {
    if (terms === null) setTerms(room.head);
    setSent("");
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFail("");
    setSent("");
    if (inFlight.current || review || room.actor.role === "viewer") return;
    if (!original && changedTerms) {
      setTerms(room.head);
      return;
    }
    inFlight.current = true;
    setSending(true);
    try {
      const { registration } = await register(
        original ?? {
          name: name.trim(),
          ticketTier: tier,
          head: terms ?? room.head,
          quotedPriceCents: tier === "paid" ? spec.priceCents : 0,
          answers: Object.fromEntries(
            spec.fields
              .filter((f) => answers[f.id])
              .map((f) => [f.id, answers[f.id]]),
          ),
        },
      );
      setSent(
        (registration.status === "waitlisted" ? "Waitlisted" : "Registered") +
          " · " +
          registration.name +
          " · " +
          (registration.ticketTier === "paid"
            ? money(registration.quotedPriceCents)
            : "Free place"),
      );
      setName("");
      setAnswers({});
      setTerms(null);
    } catch (e) {
      setFail((e as Error).message);
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };
  return (
    <article className="workshop">
      <div className="app-bar">
        <span>
          <Icon name="ticket" />
          Workshop app
        </span>
        <div>
          <Status tone={review ? "warn" : "good"}>
            {review ? "Unapplied preview" : "Accepted app"}
          </Status>
          <button
            className="icon-btn"
            aria-label={
              full ? "Exit full application" : "Open full application"
            }
            title={full ? "Exit full application" : "Open full application"}
            onClick={toggleFull}
          >
            <Icon name={full ? "close" : "expand"} />
          </button>
        </div>
      </div>
      <div className="ticket-sheet">
        <div className="ticket-copy">
          <div className="ticket-kicker">
            <Icon name="ticket" />
            Workshop admission
          </div>
          <h1>{spec.title}</h1>
          <div className="ticket-legend">
            <span>
              <i className="swatch free" />
              {spec.freePlaces} free
            </span>
            <span>
              <i className="swatch paid" />
              {spec.capacity - spec.freePlaces} paid
            </span>
          </div>
        </div>
        <SeatSheet
          spec={spec}
          freeCount={calc.freeConfirmed}
          paidCount={calc.paidConfirmed}
        />
      </div>
      <div className="app-tabs" aria-label="Application views">
        <button
          className={tab === "form" ? "active" : ""}
          aria-pressed={tab === "form"}
          onClick={() => setTab("form")}
        >
          <Icon name="ticket" />
          Registration
        </button>
        <button
          className={tab === "records" ? "active" : ""}
          aria-pressed={tab === "records"}
          onClick={() => setTab("records")}
        >
          <Icon name="list" />
          Records <span className="counter">{room.registrations.length}</span>
        </button>
      </div>
      <div className="form-body">
        {review && (
          <div className="preview-note">
            <span>
              <Icon name="eye" />
              Preview only
            </span>
            <button className="link" onClick={showAccepted}>
              Back to accepted app
            </button>
          </div>
        )}
        {tab === "records" ? (
          <Records
            records={room.registrations}
            fields={room.spec.fields}
            revisions={room.revisions}
            lineage={lineage}
          />
        ) : (
          <>
            <h2>Reserve a place</h2>
            <p className="sub">
              One ticket per fictional attendee. No payment is collected.
            </p>
            <form onSubmit={submit}>
              <fieldset disabled={sending || !!original}>
                <legend>Ticket type</legend>
                <div className="ticket-options">
                  {(["paid", "free"] as const).map((t) => {
                    const n = t === "paid" ? paidLeft : freeLeft;
                    return (
                      <label
                        key={t}
                        className={
                          "ticket-choice " + (tier === t ? "chosen" : "")
                        }
                      >
                        <input
                          type="radio"
                          name="ticket"
                          checked={tier === t}
                          onChange={() => {
                            updateTerms();
                            setTier(t);
                          }}
                        />
                        <span>
                          <strong>
                            {t === "paid" ? "Paid place" : "Free place"}
                          </strong>
                          <small>
                            {n > 0 ? n + " available" : "Waitlist open"}
                          </small>
                        </span>
                        <b>
                          {t === "paid" ? money(spec.priceCents) : money(0)}
                        </b>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <label className="field">
                Attendee name{" "}
                <input
                  placeholder="Enter a fictional name"
                  maxLength={64}
                  required
                  value={name}
                  autoComplete="off"
                  readOnly={sending || !!original}
                  onChange={(e) => {
                    updateTerms();
                    setName(e.target.value);
                  }}
                  pattern=".*\S.*"
                />
              </label>
              {spec.fields.map((f) => (
                <div className="field" key={f.id}>
                  <div className="spread question-label">
                    <label htmlFor={"question-" + f.id}>
                      {f.label}{" "}
                      <small>{f.required ? "Required" : "Optional"}</small>
                    </label>
                    <button
                      type="button"
                      className="link"
                      onClick={() => lineage("field." + f.id)}
                    >
                      <Icon name="history" size={13} />
                      History<span className="sr-only"> for {f.label}</span>
                    </button>
                  </div>
                  <select
                    id={"question-" + f.id}
                    required={f.required}
                    disabled={sending || !!original}
                    value={answers[f.id] || ""}
                    onChange={(e) => {
                      updateTerms();
                      setAnswers({ ...answers, [f.id]: e.target.value });
                    }}
                  >
                    <option value="">Choose an option</option>
                    {f.options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </div>
              ))}
              {original && !sending && (
                <Notice>
                  The outcome of {original.name}’s registration is unconfirmed.
                  Retry the original {original.ticketTier} place at{" "}
                  {money(original.quotedPriceCents)} from revision{" "}
                  {original.head}.
                </Notice>
              )}
              {!original && changedTerms && (
                <Notice bad>
                  The application changed while you were entering this
                  registration. Check the displayed terms before submitting.
                </Notice>
              )}
              {fail && <Notice bad>{fail}</Notice>}
              {sent && (
                <Notice>
                  {sent}{" "}
                  <button
                    type="button"
                    className="link"
                    onClick={() => setTab("records")}
                  >
                    View record
                  </button>
                </Notice>
              )}
              <button
                className={"btn " + (review ? "secondary" : "primary")}
                disabled={
                  busy || sending || !!review || room.actor.role === "viewer"
                }
                formNoValidate={!!original}
              >
                {review ? (
                  <>
                    <Icon name="eye" />
                    Preview only
                  </>
                ) : room.actor.role === "viewer" ? (
                  "Viewer access"
                ) : sending ? (
                  "Submitting registration…"
                ) : original ? (
                  "Retry original registration"
                ) : changedTerms ? (
                  "Review updated terms"
                ) : available <= 0 ? (
                  "Join waitlist"
                ) : (
                  "Reserve place"
                )}
                {!review && <Icon name="arrow" />}
              </button>
            </form>
          </>
        )}
      </div>
      <footer className="app-footer">
        <span>
          <Icon name="branch" />
          Revision {room.head}
        </span>
        <button className="link" onClick={() => lineage("priceCents")}>
          Ticket decision <Icon name="chev" size={13} />
        </button>
      </footer>
    </article>
  );
}
