import { useId, useMemo, useRef, useState } from "react";
import type {
  Proposal,
  Registration,
  RegistrationInput,
  Room,
  Review,
  Spec,
} from "./types";
import { pendingRegistration } from "./room";
import { money, plan, questionChanges } from "./types";
import "./workshop-review.css";
import { Icon, Notice, Status } from "./ui";
type WorkshopView = "form" | "records";
type Props = {
  view?: WorkshopView;
  onViewChange?: (view: WorkshopView) => void;
  recordsKey?: number;
  collapsibleBooking?: boolean;
  room: Room;
  review: Review | null;
  inspected?: Proposal;
  busy: boolean;
  disconnected?: boolean;
  showAccepted: () => void;
  lineage?: (target: string) => void;
  register: (
    payload: RegistrationInput,
  ) => Promise<{ registration: Registration }>;
  full: boolean;
  toggleFull?: () => void;
};
const count = new Intl.NumberFormat("en-US");

function WorkshopSummary({
  spec,
  base,
  selected,
  credit,
  lineage,
}: {
  spec: Spec;
  base?: Spec;
  selected: readonly string[];
  credit: (target: string) => string | undefined;
  lineage: Props["lineage"];
}) {
  // Show the same field keys as the requests and the decision history.
  const values = [
    {
      key: "freePlaces",
      label: "Free places",
      value: count.format(spec.freePlaces),
      before: base && count.format(base.freePlaces),
    },
    {
      key: "paid",
      label: "Paid places",
      value: count.format(spec.capacity - spec.freePlaces),
      before: base && count.format(base.capacity - base.freePlaces),
    },
    {
      key: "expenseCents",
      label: "Planned cost",
      value: money(spec.expenseCents),
      before: base && money(base.expenseCents),
    },
  ];
  return (
    <section className="allocation-sheet" aria-label="Workshop allocation">
      <div className="allocation-heading">
        <h2 data-related={selected.includes("title") || undefined}>
          {spec.title}
          {credit("title") && (
            <small className="request-marker">{credit("title")}</small>
          )}
        </h2>
        <span
          className="allocation-capacity"
          data-related={selected.includes("capacity") || undefined}
        >
          {base && base.capacity !== spec.capacity && (
            <del>{count.format(base.capacity)}</del>
          )}
          {count.format(spec.capacity)} places
          {credit("capacity") && (
            <small className="request-marker">{credit("capacity")}</small>
          )}
        </span>
      </div>
      {base && base.title !== spec.title && (
        <p className="previous-title">Previously {base.title}</p>
      )}
      <div className="allocation-scale" aria-hidden="true">
        <i style={{ width: (100 * spec.freePlaces) / spec.capacity + "%" }} />
      </div>
      <dl className="allocation-values">
        {values.map(({ key, label, value, before }) => (
          <div
            key={key}
            data-changed={
              (before !== undefined && before !== value) || undefined
            }
            data-related={selected.includes(key) || undefined}
          >
            <dt>
              {key !== "expenseCents" && (
                <i
                  className={
                    "allocation-key " + (key === "paid" ? "paid" : "free")
                  }
                  aria-hidden="true"
                />
              )}
              {key === "paid" || !lineage ? (
                label
              ) : (
                <button
                  type="button"
                  aria-label={"Review history for " + label.toLowerCase()}
                  title={"Review history for " + label.toLowerCase()}
                  onClick={() => lineage(key)}
                >
                  {label} <Icon name="history" size={12} />
                </button>
              )}
            </dt>
            <dd>
              {before !== undefined && before !== value && (
                <>
                  <span className="sr-only">From </span>
                  <del>{before}</del>
                  <span className="value-arrow" aria-hidden="true">
                    →
                  </span>
                  <span className="sr-only"> to </span>
                </>
              )}
              <span className="allocation-figure">{value}</span>
              {credit(key) && (
                <small className="request-marker">{credit(key)}</small>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
function Records({
  records,
  fields,
  revisions,
  lineage,
  openRegistration,
}: {
  openRegistration?: () => void;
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
        <div className="records-empty">
          <h3>
            {records.length ? "No matching records" : "No registrations yet"}
          </h3>
          <p>
            {records.length
              ? "Choose another status to see attendees."
              : "Submitted bookings will appear here with their original ticket prices and answers."}
          </p>
          {records.length ? (
            <button className="link" onClick={() => setFilter("all")}>
              Show all records
            </button>
          ) : (
            openRegistration && (
              <button className="link" onClick={openRegistration}>
                Register an attendee <Icon name="arrow" size={14} />
              </button>
            )
          )}
        </div>
      ) : (
        <>
          <div className="record-headings" aria-hidden="true">
            <span>Attendee</span>
            <span>Price at registration</span>
          </div>
          <ul className="record-list">
            {shown.toReversed().map((r) => (
              <li key={r.id} id={"booking-" + r.id} tabIndex={-1}>
                <div className="registration-entry">
                  <div>
                    <strong className="attendee-name">{r.name}</strong>
                    <div className="record-detail">
                      <span>
                        {r.ticketTier === "free" ? "Free" : "Paid"} place
                        {lineage && " · Revision " + r.creationRevision}
                      </span>
                      <Status tone={r.status === "confirmed" ? "good" : "warn"}>
                        {r.status === "confirmed" ? "Confirmed" : "Waitlisted"}
                      </Status>
                    </div>
                  </div>
                  <div className="record-quote">
                    <strong>{money(r.quotedPriceCents)}</strong>
                    <span className="sr-only"> price at registration</span>
                  </div>
                </div>
                {visibleFields(r).map((f) => (
                  <div key={f.id} className="answer">
                    {lineage ? (
                      <button
                        className="link"
                        onClick={() => lineage("field." + f.id)}
                      >
                        {f.label}
                        <span className="sr-only"> history</span>
                        <Icon name="history" size={13} />
                      </button>
                    ) : (
                      <span>{f.label}</span>
                    )}
                    <span>{r.answers?.[f.id] || "Not provided"}</span>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
export function Workshop({
  view,
  onViewChange,
  recordsKey,
  collapsibleBooking = false,
  room,
  review,
  inspected,
  busy,
  disconnected = false,
  showAccepted,
  lineage,
  register,
  full,
  toggleFull,
}: Props) {
  const selectedTargets =
    inspected?.ops.map((op) =>
      op.op === "set" ? op.target : "field." + op.field.id,
    ) ?? [];
  const credit = (target: string) => {
    if (!review)
      return inspected && selectedTargets.includes(target)
        ? "Requested by " + inspected.author.name
        : undefined;
    const { candidate } = review.result;
    if (candidate.resolution?.target === target) return "Resolution option";
    const names = candidate.proposals
      .filter((p) =>
        p.ops.some(
          (op) =>
            (op.op === "set" ? op.target : "field." + op.field.id) === target,
        ),
      )
      .map(
        (p) =>
          room.proposals.find((original) => original.id === p.id)?.author.name,
      )
      .filter(Boolean);
    return names.length
      ? "Requested by " + [...new Set(names)].join(", ")
      : undefined;
  };
  const original = pendingRegistration(room.roomId)?.payload;
  const bookingId = useId();
  const [bookingOpen, setBookingOpen] = useState(!!original);
  const hideBooking = collapsibleBooking && !bookingOpen;
  const [localTab, setLocalTab] = useState<WorkshopView>("form"),
    [name, setName] = useState(original?.name ?? ""),
    [tier, setTier] = useState<"paid" | "free">(original?.ticketTier ?? "paid"),
    [answers, setAnswers] = useState<Record<string, string>>(
      original?.answers ?? {},
    );
  const tab = view ?? localTab;
  const setTab = (next: WorkshopView) => {
    if (view === undefined) setLocalTab(next);
    onViewChange?.(next);
  };
  const [sent, setSent] = useState(""),
    [fail, setFail] = useState(""),
    [terms, setTerms] = useState<number | null>(original?.head ?? null),
    [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const base = review?.result.candidate.baseSpec;
  const spec = review?.result.spec || room.spec;
  const fieldChanges = new Map(
    (base ? questionChanges(base, spec) : []).map((change) => [
      change.id,
      change.action,
    ]),
  );
  const pendingQuestion = selectedTargets.some(
    (target) =>
      target.startsWith("field.") &&
      !spec.fields.some((field) => target === "field." + field.id),
  );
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
    <article className="workshop" data-preview={!!review || undefined}>
      <div className="app-bar">
        <span>
          <Icon name="ticket" />
          Workshop app
        </span>
        <div>
          <Status tone={review || disconnected ? "warn" : "good"}>
            {review
              ? "Preview only"
              : disconnected
                ? "Last synced app"
                : "Current app"}
          </Status>
          {toggleFull && (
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
          )}
        </div>
      </div>
      <WorkshopSummary
        spec={spec}
        base={base}
        selected={selectedTargets}
        credit={credit}
        lineage={lineage}
      />
      {collapsibleBooking && (
        <button
          type="button"
          className="tour-booking-toggle"
          aria-expanded={bookingOpen}
          aria-controls={bookingId + "-tabs " + bookingId + "-form"}
          onClick={() => setBookingOpen(!bookingOpen)}
        >
          <span>
            {bookingOpen ? "Close" : "Open"} registration and bookings
          </span>
          <Icon name="chev" size={16} />
        </button>
      )}
      <div
        id={bookingId + "-tabs"}
        hidden={hideBooking}
        className="app-tabs"
        role="group"
        aria-label="Application views"
      >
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
      <div className="form-body" id={bookingId + "-form"} hidden={hideBooking}>
        {review && (
          <div className="preview-note">
            <span>
              <Icon name="eye" />
              {tab === "records"
                ? "These bookings are from the current app."
                : "These changes are proposed. To register, return to the current app."}
            </span>
            <button className="link" onClick={showAccepted}>
              Back to current app
            </button>
          </div>
        )}
        {tab === "records" ? (
          <Records
            key={recordsKey}
            records={room.registrations}
            fields={room.spec.fields}
            revisions={room.revisions}
            lineage={lineage}
            openRegistration={
              room.actor.role !== "viewer" && !review
                ? () => {
                    setTab("form");
                    requestAnimationFrame(() => nameInput.current?.focus());
                  }
                : undefined
            }
          />
        ) : (
          <>
            <h2>Reserve a place</h2>
            <p className="sub">
              Reserve one place per attendee. No payment is collected.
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
                        data-related={
                          selectedTargets.includes(
                            t === "paid" ? "priceCents" : "freePlaces",
                          ) || undefined
                        }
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
                            {n > 0
                              ? count.format(n) + " available"
                              : "Waitlist open"}
                          </small>
                          {t === "paid" && credit("priceCents") && (
                            <small className="request-marker">
                              {credit("priceCents")}
                            </small>
                          )}
                        </span>
                        <b>
                          {t === "paid" &&
                            base &&
                            base.priceCents !== spec.priceCents && (
                              <>
                                <span className="sr-only">From </span>
                                <del>{money(base.priceCents)}</del>
                                <span className="sr-only"> to </span>
                              </>
                            )}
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
                  ref={nameInput}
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
              {pendingQuestion && !review && (
                <p className="pending-question">
                  The selected request changes this form. Compare it to see the
                  proposed question.
                </p>
              )}
              {spec.fields.map((f) => (
                <div
                  className="field"
                  key={f.id}
                  data-related={
                    selectedTargets.includes("field." + f.id) || undefined
                  }
                  data-changed={fieldChanges.has(f.id) || undefined}
                >
                  {credit("field." + f.id) && (
                    <small className="request-marker">
                      {credit("field." + f.id)}
                    </small>
                  )}
                  {fieldChanges.has(f.id) && (
                    <span className="field-diff">
                      {fieldChanges.get(f.id)} · Preview
                    </span>
                  )}
                  <div className="spread question-label">
                    <label htmlFor={"question-" + f.id}>
                      {f.label}{" "}
                      <small>{f.required ? "Required" : "Optional"}</small>
                    </label>
                    {lineage && (
                      <button
                        type="button"
                        className="link"
                        onClick={() => lineage("field." + f.id)}
                      >
                        <Icon name="history" size={13} />
                        History<span className="sr-only"> for {f.label}</span>
                      </button>
                    )}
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
              {sent && !review && (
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
      {lineage && (
        <footer className="app-footer">
          <span>
            <Icon name="branch" />
            {review
              ? "Preview of changes to version " + review.result.baseHead
              : "Revision " + room.head}
          </span>
          <button className="link" onClick={() => lineage("priceCents")}>
            Ticket decision <Icon name="chev" size={13} />
          </button>
        </footer>
      )}
    </article>
  );
}
