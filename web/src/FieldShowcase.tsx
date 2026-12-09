import { useRef, useState } from "react";
import { FirstUseHeader, RoomStatus } from "./Introduction";
import { Workshop } from "./Workshop";
import { useRoom } from "./room";
import { canPreview, money, sourcesChanged } from "./types";
import type { Preview, Proposal, Review, Room } from "./types";
import type { Send } from "./Dialogs";
import "./style.css";
import "./field-showcase.css";

const request =
  "Could we ask attendees about their experience level? I’d use their answers to plan the first exercise.";
const restoreReason =
  "Use the original, shorter registration form for future bookings.";

function addsQuestion(proposal: Proposal) {
  return proposal.ops.some(
    (op) => op.op === "addField" && op.field.id === "experience",
  );
}

function SavedAnswers({ room }: { room: Room }) {
  return (
    <section className="field-ledger" aria-labelledby="answer-ledger-title">
      <h2 id="answer-ledger-title" tabIndex={-1}>
        What each attendee submitted
      </h2>
      <table>
        <thead>
          <tr>
            <th>Attendee</th>
            <th>Original quote</th>
            <th>Experience level</th>
          </tr>
        </thead>
        <tbody>
          {room.registrations.map((record) => {
            const asked = room.revisions
              .find((revision) => revision.head === record.creationRevision)
              ?.spec.fields.some((field) => field.id === "experience");
            return (
              <tr key={record.id}>
                <th scope="row">{record.name}</th>
                <td>{money(record.quotedPriceCents)}</td>
                <td>
                  {record.answers.experience ||
                    (asked ? "Left blank" : "Question wasn’t on the form")}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

type RoomActions = {
  room: Room;
  post: Send;
  refresh: () => Promise<unknown>;
  issue: Error | null;
};

function FormRoom({ room, post, refresh, issue }: RoomActions) {
  const [review, setReview] = useState<Review | null>(null);
  const [showPreview, setShowPreview] = useState(true);
  const [view, setView] = useState<"form" | "records">("form");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const form = useRef<HTMLElement>(null);

  const initial = room.revisions[0];
  const addedRevision = room.revisions.find((r) =>
    r.spec.fields.some((f) => f.id === "experience"),
  );
  const field = room.spec.fields.find((f) => f.id === "experience");
  const restored = !!addedRevision && !field;
  const lastAnswer = room.registrations.findLast((r) => !!r.answers.experience);
  const active = room.proposals.find(
    (p) =>
      canPreview(p, room) &&
      (field ? p.restoreHead === initial.head : addsQuestion(p)),
  );
  const submitted =
    active && addsQuestion(active)
      ? active
      : room.proposals.find(
          (p) => addedRevision?.proposalIds.includes(p.id) && addsQuestion(p),
        );
  const citedVersion = submitted?.sourceVersions.brief;
  const source = citedVersion
    ? room.sourceHistory.find(
        (s) => s.id === "brief" && s.version === citedVersion,
      )
    : room.sources.find((s) => s.id === "brief");
  const current =
    active && review?.selection.proposalIds.includes(active.id) ? review : null;
  const stale =
    current &&
    (room.head !== current.result.baseHead ||
      room.dataVersion !== current.result.evidence.data.dataVersion ||
      sourcesChanged(current.result.evidence.sourceVersions, room));
  const displayedReview = showPreview && !stale ? current : null;
  const previewedField = current?.result.spec.fields.find(
    (f) => f.id === "experience",
  );
  const blocked = busy || !!issue || room.actor.role !== "owner";
  async function run(task: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "The room could not complete the request.",
      );
      await refresh().catch(() => {});
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function preview(id: string) {
    const selection = { proposalIds: [id] };
    const result = await post<Preview>("preview", selection);
    setReview({ selection, result });
    setShowPreview(true);
    setView("form");
  }
  async function proposeQuestion() {
    if (active) return preview(active.id);
    if (!source || field || restored) return;
    const created = await post<{ proposalId: string }>("propose", {
      baseHead: room.head,
      sourceIds: [source.id],
      sourceVersions: { [source.id]: source.version },
      request,
      preset: "experience",
    });
    await preview(created.proposalId);
  }
  async function previewRestoration() {
    if (active) return preview(active.id);
    const proposal = await post<{ proposalId: string }>("restore", {
      head: initial.head,
      rationale: restoreReason,
    });
    await preview(proposal.proposalId);
  }
  async function apply() {
    if (!current || stale || !current.result.ok) return;
    const hashes = {
      candidateHash: current.result.candidateHash,
      evidenceHash: current.result.evidenceHash,
    };
    const id =
      current.approvalId ||
      (
        await post<{ approvalId: string }>("approve", {
          ...current.selection,
          ...hashes,
        })
      ).approvalId;
    setReview({ ...current, approvalId: id });
    await post("apply", { approvalId: id, ...hashes });
    setReview(null);
    setView("form");
    await refresh();
  }
  function goToForm() {
    setView("form");
    requestAnimationFrame(() => {
      const input = form.current?.querySelector<HTMLInputElement>(
        '[name="name"], input[autocomplete="off"], input[type="text"], input:not([type])',
      );
      if (input) input.focus();
      else form.current?.focus();
    });
  }
  return (
    <div className="first-use field-showcase">
      <a className="skip" href="#field-main">
        Skip to form change
      </a>
      <FirstUseHeader workspaceHref="/workspace?from=form-evolution" />
      <main id="field-main" className="field-main">
        <header className="field-lead">
          <a href="/">Overview</a>
          <h1>Add a question to a working app.</h1>
          <p>
            A workshop facilitator wants to plan the first exercise around the
            people coming. Review the question, try the revised form and see
            what a booking remembers.
          </p>
        </header>
        <div className="field-layout">
          <section
            className="field-decision"
            aria-label="Registration question decision"
          >
            <span className="field-caption">
              {submitted
                ? "Submitted by " + submitted.author.name
                : "Your request as " + room.actor.name}
            </span>
            <blockquote>“{submitted?.request || request}”</blockquote>
            <p className="field-provenance">
              Prepared request · Optional dropdown
            </p>
            {source && (
              <details className="field-source">
                <summary>Shared source · {source.title}</summary>
                <p>{source.text}</p>
              </details>
            )}
            <div className="field-choice" aria-live="polite">
              {restored ? (
                <>
                  <h2>Original form restored</h2>
                  <p>
                    Future attendees see the shorter form. Earlier bookings keep
                    the answer and price recorded when each person registered.
                  </p>
                </>
              ) : current && !stale ? (
                <>
                  <h2>
                    {field
                      ? "Preview the shorter form"
                      : "Preview the new question"}
                  </h2>
                  <p>
                    {field
                      ? "Restoring the original configuration removes Experience level from future registrations. The existing bookings stay in the room."
                      : "People can choose one answer or leave this question blank."}
                  </p>
                  {previewedField && !field && (
                    <dl className="field-preview-spec">
                      <div>
                        <dt>Question</dt>
                        <dd>{previewedField.label}</dd>
                      </div>
                      <div>
                        <dt>Choices</dt>
                        <dd>{previewedField.options.join(" · ")}</dd>
                      </div>
                    </dl>
                  )}
                  <button
                    type="button"
                    className="tour-primary"
                    disabled={blocked || !current.result.ok}
                    onClick={() => void run(apply)}
                  >
                    {field ? "Approve restoration" : "Approve and add question"}
                  </button>
                  {(!showPreview || view !== "form") && (
                    <button
                      className="field-link"
                      onClick={() => {
                        setShowPreview(true);
                        setView("form");
                      }}
                    >
                      View proposed form
                    </button>
                  )}
                </>
              ) : stale ? (
                <>
                  <h2>The room changed during review</h2>
                  <p>
                    Check the current bookings and sources before approving this
                    change.
                  </p>
                  <button
                    className="tour-primary"
                    disabled={blocked}
                    onClick={() => void run(() => preview(active!.id))}
                  >
                    Refresh preview
                  </button>
                </>
              ) : field ? (
                <>
                  <h2>The question is on the form</h2>
                  <p>
                    {lastAnswer ? (
                      <>
                        {lastAnswer.name} saved “{lastAnswer.answers.experience}
                        ” with a {money(lastAnswer.quotedPriceCents)} booking.{" "}
                        <a href="#answer-ledger-title">Compare saved answers</a>
                      </>
                    ) : (
                      "Choose an experience level and reserve a place. Your answer will appear beside the original booking below."
                    )}
                  </p>
                  {lastAnswer ? (
                    <button
                      className="tour-secondary"
                      disabled={blocked}
                      onClick={() => void run(previewRestoration)}
                    >
                      Preview restoring the original form
                    </button>
                  ) : (
                    <button className="tour-secondary" onClick={goToForm}>
                      Try the updated form
                    </button>
                  )}
                </>
              ) : (
                <>
                  <h2>One change to registration</h2>
                  <p>
                    Submit the prepared request to preview the optional
                    question. The accepted form stays open for bookings during
                    review.
                  </p>
                  <button
                    className="tour-primary"
                    disabled={blocked || !source}
                    onClick={() => void run(proposeQuestion)}
                  >
                    {active
                      ? "Review submitted question"
                      : "Submit and preview question"}
                  </button>
                </>
              )}
            </div>
            {(error || issue) && (
              <div role="alert" className="field-error">
                <p>{error || issue?.message}</p>
                {issue && (
                  <button
                    className="field-link"
                    disabled={busy}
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
            {busy && <p role="status">Checking the room…</p>}
          </section>
          <section
            ref={form}
            tabIndex={-1}
            aria-label="Workshop registration application"
            className="field-application"
            data-experience-in-use={(!!field && !displayedReview) || undefined}
          >
            <Workshop
              room={room}
              review={displayedReview}
              busy={busy || !!issue}
              disconnected={!!issue}
              showAccepted={() => setShowPreview(false)}
              view={view}
              onViewChange={setView}
              full={false}
              register={(payload) => post("register", payload)}
            />
          </section>
        </div>
        <SavedAnswers room={room} />
        <footer className="field-footer">
          <a href="/under-the-hood?from=form-evolution&step=update#trace-detail">
            See how an approved change is saved →
          </a>
        </footer>
      </main>
    </div>
  );
}

export default function FieldShowcase() {
  const state = useRoom("form-evolution", true);
  const needsNewRoom =
    !!state.issue && [401, 403, 410].includes(state.issue.status);
  if (!state.room)
    return (
      <RoomStatus
        tour={false}
        issue={!!state.issue}
        workspaceHref="/workspace?from=form-evolution"
      >
        {state.issue && (
          <>
            <p>{state.issue.message}</p>
            <button
              className="tour-primary"
              onClick={() => void state.boot(needsNewRoom)}
            >
              {needsNewRoom ? "Start a fresh example" : "Try again"}
            </button>
          </>
        )}
      </RoomStatus>
    );
  return <FormRoom key={state.room.roomId} {...state} room={state.room} />;
}
