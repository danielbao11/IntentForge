import { useCallback, useEffect, useRef, useState } from "react";
import { FirstUseHeader } from "./Introduction";
import { api, newBootstrap, RoomError, useRoom } from "./room";
import { money, projectedBalance } from "./types";
import type { Preview, Room, Selection, Session } from "./types";
import "./collaboration-showcase.css";

const savedExercise = "intentforge.collaboration.exercise.v1";
const sampleNames = ["Nico Lane", "Tess Reed", "Sam Vale", "Ari Chen"];
const bookingKey = (i: number) => "desk-paid-booking-" + (i + 1);
const proposalIds = ["maya-access", "leo-cost"];
type Connection = ReturnType<typeof useRoom>;
type Reviewed = Pick<
  Preview,
  "candidateHash" | "evidenceHash" | "baseHead" | "witness" | "ok"
>;
type Exercise = {
  roomId: string;
  joinKey: string;
  desk?: Session;
  deskName?: string;
  reviewed?: Reviewed;
  selection?: Selection;
  approvalId?: string;
  blocked?: string;
  current?: Reviewed;
};

function loadExercise(roomId: string): Exercise {
  try {
    const previous: Exercise | null = JSON.parse(
      sessionStorage.getItem(savedExercise) || "null",
    );
    if (previous?.roomId === roomId) return previous;
  } catch {
    /* An unreadable review requires a new preview. */
  }
  return { roomId, joinKey: newBootstrap("", false).key };
}
function reviewed(view: Preview): Reviewed {
  const { candidateHash, evidenceHash, baseHead, witness, ok } = view;
  return { candidateHash, evidenceHash, baseHead, witness, ok };
}
function stateForDesk(session: Session) {
  return api<Room>("/api/rooms/" + session.roomId + "/state", {
    headers: { Authorization: "Bearer " + session.token },
  });
}
function ExerciseRoom({
  room,
  post,
  refresh,
  issue,
  restart,
}: {
  room: Room;
  post: Connection["post"];
  refresh: Connection["refresh"];
  issue: Connection["issue"];
  restart: () => Promise<void>;
}) {
  const [exercise, setExercise] = useState(() => loadExercise(room.roomId));
  const retained = useRef(exercise);
  const [busy, setBusy] = useState(false);
  const acting = useRef(false);
  const nextFocus = useRef<string | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(!exercise.reviewed);
  const save = useCallback((patch: Partial<Exercise>) => {
    const next = { ...retained.current, ...patch };
    sessionStorage.setItem(savedExercise, JSON.stringify(next));
    retained.current = next;
    setExercise(next);
  }, []);
  useEffect(() => {
    if (retained.current.reviewed) return;
    let active = true;
    async function preview() {
      const combined = await post<Preview>("preview", { proposalIds });
      const ticket = combined.alternatives.find(
        (option) => option.target === "priceCents",
      );
      if (!ticket)
        throw Error(
          "This room no longer offers a price resolution. Start a fresh example.",
        );
      const selection: Selection = {
        proposalIds,
        alternative: "price",
        alternativeValue: ticket.value,
        rationale:
          "Keep the requested free places and cover the revised costs.",
      };
      const result = await post<Preview>("preview", selection);
      if (active) save({ selection, reviewed: reviewed(result) });
    }
    setLoading(true);
    setError("");
    void preview()
      .catch((problem) => {
        if (active) setError(problem.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [post, retry, save]);

  const original = exercise.reviewed;
  const current = exercise.current;
  const rows = sampleNames.flatMap((_, i) =>
    room.registrations.filter((r) => r.requestKey === bookingKey(i)),
  );
  const allBooked =
    rows.length === sampleNames.length &&
    rows.every(
      (r) =>
        r.ticketTier === "paid" &&
        r.status === "confirmed" &&
        r.creationRevision === original?.baseHead,
    );
  const deskPrice = room.spec.priceCents;
  useEffect(() => {
    if (busy || !nextFocus.current) return;
    const control = document.getElementById(nextFocus.current);
    if (control) {
      nextFocus.current = null;
      control.focus();
    }
  }, [busy, exercise, allBooked]);
  async function run(action: () => Promise<void>) {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "The room could not complete this action.",
      );
    } finally {
      acting.current = false;
      setBusy(false);
    }
  }
  async function connectDesk() {
    let desk = retained.current.desk;
    if (!desk) {
      const invitation = await post<{ code: string }>(
        "invite",
        { name: "Booking desk", role: "editor" },
        "showcase-desk-invite",
      );
      desk = await api<Session>("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: invitation.code,
          bootstrapKey: retained.current.joinKey,
        }),
      });
      if (desk.roomId !== room.roomId)
        throw Error(
          "The booking desk joined another room. Start a fresh example.",
        );
      save({ desk });
    }
    const state = await stateForDesk(desk);
    if (
      state.actor.id === room.actor.id ||
      state.actor.role !== "editor" ||
      state.roomId !== room.roomId
    )
      throw Error(
        "The booking desk needs a separate editor session in this room.",
      );
    save({ deskName: state.actor.name });
    return { session: desk, state };
  }
  async function approve() {
    if (!original?.ok || !exercise.selection) return;
    await connectDesk();
    const { approvalId } = await post<{ approvalId: string }>(
      "approve",
      {
        ...exercise.selection,
        candidateHash: original.candidateHash,
        evidenceHash: original.evidenceHash,
      },
      "showcase-original-approval",
    );
    nextFocus.current = "desk-book";
    save({ approvalId });
  }
  async function book() {
    if (!original || !exercise.approvalId) return;
    const { session, state } = await connectDesk();
    if (state.head !== original.baseHead)
      throw Error(
        "The accepted form changed. Start a fresh example to review its original price.",
      );
    for (const [i, name] of sampleNames.entries()) {
      const key = bookingKey(i);
      if (state.registrations.some((r) => r.requestKey === key)) continue;
      await api("/api/rooms/" + session.roomId + "/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.token,
          "Idempotency-Key": key,
        },
        body: JSON.stringify({
          name,
          ticketTier: "paid",
          head: state.head,
          quotedPriceCents: state.spec.priceCents,
          answers: {},
        }),
      });
      // Render only acknowledgements read through the organizer's own session.
      await refresh();
    }
    await refresh();
    nextFocus.current = "organizer-apply";
  }
  async function applyOldApproval() {
    if (!original || !exercise.approvalId || !allBooked) return;
    try {
      await post("apply", {
        approvalId: exercise.approvalId,
        candidateHash: original.candidateHash,
        evidenceHash: original.evidenceHash,
      });
    } catch (problem) {
      if (
        !(problem instanceof RoomError) ||
        problem.code !== "stale_evidence" ||
        problem.status !== 409
      )
        throw problem;
      nextFocus.current = "organizer-recheck";
      save({ blocked: problem.message });
      return;
    }
    throw Error(
      "The server accepted this approval. Inspect this room before continuing.",
    );
  }
  async function recheck() {
    if (!exercise.selection || !exercise.blocked) return;
    const next = await post<Preview>("preview", exercise.selection);
    nextFocus.current = "concurrent-result";
    save({ current: reviewed(next) });
  }
  const locked = busy || !!issue;
  return (
    <>
      <div className="concurrent-desks">
        <section
          className="concurrent-pane"
          data-turn={!exercise.approvalId || allBooked ? "active" : undefined}
          aria-labelledby="review-desk"
        >
          <p className="concurrent-role">{room.actor.name} · Your session</p>
          <h2 id="review-desk">Review the future price</h2>
          {original ? (
            <>
              <p>
                Maya asked for more free places. Leo expects{" "}
                {money(original.witness.expenseCents)} in costs. The team agreed
                ticket sales should cover those costs if the workshop fills.
              </p>
              <dl className="concurrent-terms">
                <div>
                  <dt>Proposed ticket</dt>
                  <dd>{money(original.witness.priceCents)}</dd>
                </div>
                <div>
                  <dt>At first review</dt>
                  <dd>{projectedBalance(original.witness.balanceCents)}</dd>
                </div>
              </dl>
              {!exercise.approvalId ? (
                <button
                  className="tour-primary"
                  disabled={locked || !original.ok}
                  onClick={() => void run(approve)}
                >
                  Approve for later application
                </button>
              ) : (
                <p className="concurrent-note">
                  {exercise.blocked
                    ? "The four bookings invalidated this approval."
                    : "Approval saved."}{" "}
                  The booking desk still uses the accepted {money(deskPrice)}{" "}
                  ticket.
                </p>
              )}
            </>
          ) : (
            <p role="status">
              {loading
                ? "Checking the room’s price option…"
                : "The initial review is unavailable."}
            </p>
          )}
          {!loading && !original && (
            <button
              className="tour-secondary"
              onClick={() => setRetry((n) => n + 1)}
            >
              Retry preview
            </button>
          )}
        </section>
        <section
          className="concurrent-pane"
          data-turn={exercise.approvalId && !allBooked ? "active" : undefined}
          aria-labelledby="booking-desk"
        >
          <p className="concurrent-role">
            {exercise.deskName || "Booking desk"} · Automated editor
          </p>
          <h2 id="booking-desk">Keep taking registrations</h2>
          <p>
            This automated desk uses its own session to register four people.
            Each keeps the price shown when they book.
          </p>
          <dl className="concurrent-terms">
            <div>
              <dt>Current ticket</dt>
              <dd>{money(deskPrice)}</dd>
            </div>
            <div>
              <dt>Bookings saved</dt>
              <dd>
                {rows.length} of {sampleNames.length}
              </dd>
            </div>
          </dl>
          {exercise.approvalId && !allBooked ? (
            <button
              id="desk-book"
              className="tour-primary"
              disabled={locked}
              onClick={() => void run(book)}
            >
              {rows.length
                ? "Finish the four bookings"
                : "Book four paid places"}
            </button>
          ) : !exercise.approvalId ? (
            <p className="concurrent-note">
              Approve the plan to connect the second session.
            </p>
          ) : null}
          {!!rows.length && (
            <details className="concurrent-records">
              <summary>See the saved tickets</summary>
              <ul>
                {rows.map((row) => (
                  <li key={row.id}>
                    <span>{row.name}</span>
                    <b>{money(row.quotedPriceCents)}</b>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      </div>
      {allBooked && (
        <section
          className="concurrent-recheck"
          aria-labelledby="concurrent-result"
        >
          <div>
            <p className="concurrent-role">
              Organizer · Return to the approval
            </p>
            <h2 id="concurrent-result" tabIndex={-1}>
              {current
                ? "The bookings changed the forecast."
                : exercise.blocked
                  ? "The server refused the old approval."
                  : "Will the approval still work?"}
            </h2>
            <p>
              {current
                ? `The proposed ticket is still ${money(current.witness.priceCents)}. The booking desk promised the earlier price to ${current.witness.paidConfirmed} people. Only the remaining ${current.witness.remainingPaid} paid places can sell at the new price.`
                : exercise.blocked
                  ? "The room kept its current price. Review the exact same proposal using the saved bookings."
                  : "The organizer still has the original approval. Ask the room to apply it against the latest bookings."}
            </p>
          </div>
          {current ? (
            <div className="concurrent-result">
              <dl className="concurrent-balances">
                {original && (
                  <div data-covered={original.witness.balanceCents >= 0}>
                    <dt>At approval</dt>
                    <dd>{projectedBalance(original.witness.balanceCents)}</dd>
                  </div>
                )}
                <div data-covered={current.witness.balanceCents >= 0}>
                  <dt>After {current.witness.paidConfirmed} bookings</dt>
                  <dd>{projectedBalance(current.witness.balanceCents)}</dd>
                </div>
              </dl>
              <p>
                {money(current.witness.paidQuotedCents)} already quoted +{" "}
                {current.witness.remainingPaid} ×{" "}
                {money(current.witness.priceCents)} ={" "}
                {money(current.witness.revenueCents)} against{" "}
                {money(current.witness.expenseCents)} in costs.
              </p>
            </div>
          ) : (
            <button
              id={exercise.blocked ? "organizer-recheck" : "organizer-apply"}
              className="tour-primary"
              disabled={locked}
              onClick={() =>
                void run(exercise.blocked ? recheck : applyOldApproval)
              }
            >
              {exercise.blocked
                ? "Review with current bookings"
                : "Try applying the approval"}
            </button>
          )}
          {exercise.blocked && (
            <details className="concurrent-receipt">
              <summary>Inspect the server response</summary>
              <p>HTTP 409 · stale_evidence</p>
              <p>{exercise.blocked}</p>
              {current && original && (
                <p>
                  Candidate identity{" "}
                  {current.candidateHash === original.candidateHash
                    ? "unchanged"
                    : "changed"}{" "}
                  · Evidence identity{" "}
                  {current.evidenceHash !== original.evidenceHash
                    ? "changed"
                    : "unchanged"}
                </p>
              )}
            </details>
          )}
        </section>
      )}
      {busy && (
        <p role="status" className="concurrent-feedback">
          Waiting for the room to confirm…
        </p>
      )}
      {(issue || error) && (
        <div role="alert" className="concurrent-feedback">
          <p>{issue?.message || error}</p>
          {issue && (
            <button
              className="tour-secondary"
              onClick={() =>
                void run(async () => {
                  await refresh();
                })
              }
            >
              Reconnect
            </button>
          )}
        </div>
      )}
      <footer className="concurrent-footer">
        <a href="/under-the-hood?from=collaboration&step=approval#trace-detail">
          How an approval is checked
        </a>
        {(current || error) && (
          <button
            className="tour-back"
            disabled={busy}
            onClick={() => void run(restart)}
          >
            Start a fresh example
          </button>
        )}
      </footer>
    </>
  );
}

export default function CollaborationShowcase() {
  const connection = useRoom("collaboration");
  const { room, issue, boot } = connection;
  const restart = () => {
    sessionStorage.removeItem(savedExercise);
    return boot(true);
  };
  useEffect(() => {
    if (!room && issue && [401, 403, 410].includes(issue.status))
      sessionStorage.removeItem(savedExercise);
  }, [room, issue]);
  return (
    <div className="first-use">
      <a className="skip" href="#collaboration">
        Skip to collaboration example
      </a>
      <FirstUseHeader workspaceHref="/workspace?from=collaboration" />
      <main className="concurrent-showcase" id="collaboration">
        <header className="concurrent-intro">
          <p>Two sessions · One shared workshop</p>
          <h1>Someone books while you review.</h1>
          <p>
            You approve a future ticket price. Before you apply it, a second
            session takes bookings at today’s price. See what happens to the
            approval.
          </p>
        </header>
        {room ? (
          <ExerciseRoom
            key={room.roomId}
            {...connection}
            room={room}
            restart={restart}
          />
        ) : (
          <section
            className="concurrent-feedback"
            role={issue ? "alert" : "status"}
          >
            {issue ? (
              <>
                <p>{issue.message}</p>
                <button
                  className="tour-secondary"
                  onClick={() =>
                    void ([401, 403, 410].includes(issue.status)
                      ? restart()
                      : boot())
                  }
                >
                  {[401, 403, 410].includes(issue.status)
                    ? "Start a fresh example"
                    : "Try again"}
                </button>
              </>
            ) : (
              "Opening a separate workshop for this example…"
            )}
          </section>
        )}
      </main>
    </div>
  );
}
