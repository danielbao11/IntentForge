import { useEffect, useRef, useState } from "react";
import { FirstUseHeader } from "./Introduction";
import { Workshop } from "./Workshop";
import { Icon } from "./ui";
import type { Send } from "./Dialogs";
import type { Alternative, Preview, Review, Room, Selection } from "./types";
import { acceptedRuleSource, canPreview, money, sourcesChanged } from "./types";
import { pendingRegistration } from "./room";

type Props = {
  room: Room;
  post: Send;
  issue: Error | null;
  refresh: () => Promise<unknown>;
  boot: (reset?: boolean) => Promise<void>;
  workspaceHref?: string;
};

const demoIds = ["maya-access", "leo-cost"];
const steps = ["Requests", "Conflict", "Decision", "Updated app"];
const guideAttendee = "Jo Park";
type Offer = Preview["alternatives"][number];
const keys: Record<Offer["target"], Alternative> = {
  priceCents: "price",
  freePlaces: "free",
  expenseCents: "expense",
};
function offerText(offer: Offer, spec: Preview["spec"]) {
  switch (offer.target) {
    case "priceCents":
      return {
        label: "Raise the ticket to " + money(offer.value),
        reason:
          "Keep all " +
          spec.freePlaces +
          " free places and cover the " +
          money(spec.expenseCents) +
          " cost. Future paid tickets cost more.",
      };
    case "expenseCents":
      return {
        label: "Limit costs to " + money(offer.value),
        reason:
          "Keep all " +
          spec.freePlaces +
          " free places and the " +
          money(spec.priceCents) +
          " ticket. The team must spend less.",
      };
    case "freePlaces":
      return {
        label: "Offer " + offer.value + " free places",
        reason:
          "Keep the " +
          money(spec.priceCents) +
          " ticket and the " +
          money(spec.expenseCents) +
          " cost. Fewer places are free than requested.",
      };
  }
}
function outcome(value: number) {
  return value < 0
    ? money(-value) + " short"
    : value > 0
      ? money(value) + " to spare"
      : "Break even";
}
function changed(preview: Preview, room: Room) {
  return (
    room.head !== preview.baseHead ||
    room.dataVersion !== preview.evidence.data.dataVersion ||
    sourcesChanged(preview.evidence.sourceVersions, room)
  );
}
function readStep(key: string): 1 | 2 | 3 {
  const saved = sessionStorage.getItem(key);
  return saved === "3" ? 3 : saved === "2" ? 2 : 1;
}

export function GuidedTour({
  room,
  post,
  issue,
  refresh,
  boot,
  workspaceHref = "/workspace?from=tour",
}: Props) {
  const stepKey = "intentforge.tour.step." + room.roomId;
  const [step, setStep] = useState(() => readStep(stepKey));
  const [combined, setCombined] = useState<Preview | null>(null);
  const [choice, setChoice] = useState<Review | null>(null);
  const [rechecked, setRechecked] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const lock = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const reviewedTerms = useRef<HTMLDivElement>(null);
  const selectedHash = choice?.result.candidateHash;
  useEffect(() => {
    const panel = reviewedTerms.current;
    if (!selectedHash || !panel || !matchMedia("(max-width: 700px)").matches)
      return;
    panel.focus({ preventScroll: true });
    if (panel.getBoundingClientRect().bottom > window.innerHeight) {
      panel.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }, [selectedHash]);
  const proposals = room.proposals.filter((p) => demoIds.includes(p.id));
  const accepted = room.revisions.find((r) =>
    demoIds.every((id) => r.proposalIds.includes(id)),
  );
  const current = accepted ? 4 : step;
  const origin = room.revisions.find((r) => r.head === proposals[0]?.baseHead);
  const booking = room.registrations.find(
    (r) =>
      r.name === guideAttendee &&
      r.ticketTier === "free" &&
      r.creationRevision === origin?.head,
  );
  const usable =
    proposals.length === demoIds.length &&
    proposals.every((p) => canPreview(p, room)) &&
    room.actor.role === "owner";
  const stale =
    combined &&
    (changed(combined, room) || (choice && changed(choice.result, room)));
  const next = (s: 1 | 2 | 3) => {
    sessionStorage.setItem(stepKey, String(s));
    setStep(s);
  };
  const previousStep = useRef(current);
  useEffect(() => {
    if (previousStep.current === current) return;
    previousStep.current = current;
    title.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [current]);

  // Resume the step, but always obtain its financial evidence from the authority.
  useEffect(() => {
    if (step === 1 || accepted || !usable || combined) return;
    let active = true;
    void post<Preview>("preview", { proposalIds: demoIds })
      .then((result) => {
        if (active) setCombined(result);
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [step, accepted, usable, combined, post]);

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setWorking(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "The workshop could not complete this action. Try again.",
      );
      await refresh().catch(() => undefined);
    } finally {
      lock.current = false;
      setWorking(false);
    }
  }
  async function compare() {
    // A real free registration preserves the flagship finances and makes record retention observable.
    const pending = pendingRegistration(room.roomId);
    if (!booking || pending?.payload.name === guideAttendee) {
      await post("register", {
        name: guideAttendee,
        ticketTier: "free",
        head: origin!.head,
        quotedPriceCents: 0,
        answers: {},
      });
    }
    setRechecked("");
    setChoice(null);
    setCombined(await post<Preview>("preview", { proposalIds: demoIds }));
    next(2);
  }
  async function recheck() {
    const [updated, prior] = await Promise.all([
      post<Preview>("preview", { proposalIds: demoIds }),
      choice ? post<Preview>("preview", choice.selection) : null,
    ]);
    let message = "";
    if (choice && prior) {
      const w = prior.witness;
      const label =
        choice.selection.alternative === "price"
          ? "A " + money(prior.spec.priceCents) + " ticket"
          : "Your previous choice";
      message =
        label +
        " previously left " +
        outcome(choice.result.witness.balanceCents) +
        ". With current bookings the same terms yield " +
        money(w.revenueCents) +
        " against " +
        money(w.expenseCents) +
        " in costs: " +
        outcome(w.balanceCents) +
        ".";
    }
    setRechecked(message);
    setChoice(null);
    setCombined(updated);
    next(2);
  }
  async function choose(offer: Offer) {
    if (!combined) return;
    const selection: Selection = {
      proposalIds: demoIds,
      alternative: keys[offer.target],
      alternativeValue: offer.value,
      rationale: offerText(offer, combined.spec).reason,
    };
    setChoice(null);
    const result = await post<Preview>("preview", selection);
    setChoice({ selection, result });
  }
  async function approve() {
    if (!choice || stale || !choice.result.ok || !usable) return;
    const hashes = {
      candidateHash: choice.result.candidateHash,
      evidenceHash: choice.result.evidenceHash,
    };
    const approval =
      choice.approvalId ??
      (
        await post<{ approvalId: string }>("approve", {
          ...choice.selection,
          ...hashes,
        })
      ).approvalId;
    setChoice({ ...choice, approvalId: approval });
    await post("apply", { approvalId: approval, ...hashes });
    // The success screen is derived exclusively from a committed revision in the room snapshot.
    await refresh();
  }

  const needsRecovery = !accepted && !usable;
  const blocked = working || !!issue;
  const source = origin && acceptedRuleSource(room, "budget", origin.head);
  const witness = combined?.witness;
  const titles = [
    "Two teammates ask for changes.",
    "What happens together?",
    "Which promise will you change?",
    "The registration app is updated.",
  ];
  const descriptions = [
    "A team is editing its workshop registration app. Read the two requests, then see what happens if the team accepts both.",
    "More free places mean fewer tickets to sell. A higher bill means more to cover. Here’s what each request does to the same budget.",
    "You’re the organizer. Choose which tradeoff the team should make, review the result, then approve it.",
    "You’ve taken two separate requests through one shared decision. Try the revised form below and inspect its saved records.",
  ];
  return (
    <div className="first-use tour-page">
      <FirstUseHeader workspaceHref={workspaceHref} />
      <main className="tour-shell tour-main">
        <nav className="tour-progress" aria-label="Walkthrough progress">
          <ol>
            {steps.map((label, i) => (
              <li
                key={label}
                aria-current={current === i + 1 ? "step" : undefined}
                data-complete={current > i + 1 || undefined}
              >
                <span aria-hidden="true">
                  {current > i + 1 ? <Icon name="check" size={13} /> : i + 1}
                </span>
                {label}
              </li>
            ))}
          </ol>
        </nav>
        <section className="tour-stage" aria-labelledby="tour-heading">
          <div className="tour-intro">
            <p className="tour-kicker">Guided example · Step {current} of 4</p>
            <h1
              className="tour-title"
              id="tour-heading"
              ref={title}
              tabIndex={-1}
            >
              {needsRecovery
                ? "This example has changed."
                : titles[current - 1]}
            </h1>
            <p className="tour-lede">
              {needsRecovery
                ? "Someone updated this room outside the guide. Open it to inspect the changes, or start a fresh example to follow the original requests."
                : descriptions[current - 1]}
            </p>
          </div>
          {issue && (
            <div role="alert" className="tour-error">
              <p>{issue.message}</p>
              <button
                className="tour-secondary"
                disabled={working}
                onClick={() =>
                  void run(async () => {
                    await refresh();
                  })
                }
              >
                Reconnect
              </button>
            </div>
          )}
          {error && current !== 4 && (
            <p role="alert" className="tour-error">
              {error}
            </p>
          )}
          {needsRecovery ? (
            <footer className="tour-actions">
              <button
                className="tour-primary"
                onClick={() => void run(() => boot(true))}
                disabled={working}
              >
                Start a fresh example
              </button>
              <a className="tour-secondary" href={workspaceHref}>
                Open this workspace
              </a>
            </footer>
          ) : (
            <>
              {current === 1 && origin && (
                <>
                  <div className="tour-requests">
                    {proposals.map((p) => {
                      const op = p.ops.find((o) => o.op === "set");
                      return (
                        <article className="tour-request" key={p.id}>
                          <div className="tour-person">
                            <span aria-hidden="true">{p.author.name[0]}</span>
                            <strong>{p.author.name}</strong>
                          </div>
                          <blockquote>“{p.request}”</blockquote>
                          {op?.op === "set" &&
                            (op.target === "freePlaces" ||
                              op.target === "expenseCents") && (
                              <p className="tour-change">
                                {op.target === "freePlaces"
                                  ? "Free places"
                                  : "Planned cost"}{" "}
                                <b>
                                  {op.target === "freePlaces"
                                    ? origin.spec.freePlaces
                                    : money(origin.spec.expenseCents)}{" "}
                                  →{" "}
                                  {op.target === "freePlaces"
                                    ? op.value
                                    : money(Number(op.value))}
                                </b>
                              </p>
                            )}
                        </article>
                      );
                    })}
                  </div>
                  <p className="tour-context">
                    These are curated example requests. The workshop has{" "}
                    {origin.spec.capacity} places and charges{" "}
                    {money(origin.spec.priceCents)} per paid ticket.
                  </p>
                  <footer className="tour-actions">
                    <button
                      className="tour-primary"
                      disabled={blocked}
                      onClick={() => void run(compare)}
                    >
                      {working
                        ? "Checking requests…"
                        : "Compare their requests"}{" "}
                      <Icon name="arrow" />
                    </button>
                    <small>
                      {booking
                        ? guideAttendee +
                          " already has a free booking in this example."
                        : "We’ll save a free booking for " +
                          guideAttendee +
                          ", a fictional attendee. After the update, you can check that the app honors that earlier booking."}
                    </small>
                  </footer>
                </>
              )}
              {(current === 2 || current === 3) && !combined && (
                <div className="tour-actions">
                  {error ? (
                    <button
                      className="tour-primary"
                      disabled={blocked}
                      onClick={() => void run(compare)}
                    >
                      Retry comparison
                    </button>
                  ) : (
                    <p role="status">Checking the two requests…</p>
                  )}
                </div>
              )}
              {stale && current !== 4 && (
                <div className="tour-error" role="status">
                  <strong>The workshop changed during your review.</strong>
                  <p>
                    Check the requests against the latest bookings before
                    choosing a resolution.
                  </p>
                  <button
                    className="tour-secondary"
                    disabled={blocked}
                    onClick={() => void run(recheck)}
                  >
                    Recheck the requests
                  </button>
                </div>
              )}
              {current === 2 && combined && witness && (
                <>
                  <div className="tour-comparison">
                    <div className="tour-singles">
                      {proposals.map((proposal) => {
                        const item = combined.individual.find(
                          (result) => result.proposalId === proposal.id,
                        );
                        if (!item) return null;
                        const author = proposal.author.name;
                        return (
                          <div className="tour-alone" key={item.proposalId}>
                            <span>{author} alone</span>
                            <strong
                              className={
                                item.balanceCents < 0
                                  ? "tour-negative"
                                  : "tour-positive"
                              }
                            >
                              {outcome(item.balanceCents)}
                            </strong>
                            <small>
                              {money(item.revenueCents)} in tickets −{" "}
                              {money(item.expenseCents)} in costs
                            </small>
                          </div>
                        );
                      })}
                    </div>
                    <div className="tour-combined">
                      <span>Both requests together</span>
                      <b
                        className={
                          witness.balanceCents < 0
                            ? "tour-negative"
                            : "tour-positive"
                        }
                      >
                        {outcome(witness.balanceCents)}
                      </b>
                      <p className="tour-equation">
                        {witness.paidConfirmed > 0 && (
                          <>
                            {money(witness.paidQuotedCents)} in existing paid
                            bookings +{" "}
                          </>
                        )}
                        {witness.remainingPaid} paid places ×{" "}
                        {money(witness.priceCents)} ={" "}
                        {money(witness.revenueCents)} in tickets. The workshop
                        costs {money(witness.expenseCents)}.
                      </p>
                    </div>
                  </div>
                  {rechecked && !stale && (
                    <p role="status" className="tour-recheck">
                      {rechecked}
                    </p>
                  )}
                  <div className="tour-rule">
                    <strong>The team’s agreement</strong>
                    <p>
                      At full capacity, ticket sales must cover the workshop’s
                      costs.
                    </p>
                    {source && (
                      <details>
                        <summary>Read the original agreement</summary>
                        <blockquote>{source.text}</blockquote>
                      </details>
                    )}
                  </div>
                  <footer className="tour-actions">
                    <button
                      className="tour-primary"
                      disabled={blocked || !!stale}
                      onClick={() => next(3)}
                    >
                      Explore the tradeoffs <Icon name="arrow" />
                    </button>
                    <button
                      className="tour-secondary tour-back"
                      onClick={() => next(1)}
                    >
                      Back to requests
                    </button>
                  </footer>
                </>
              )}
              {current === 3 && combined && (
                <>
                  <div
                    className="tour-options tour-choices"
                    role="group"
                    aria-label="Resolution options"
                  >
                    {combined.alternatives.map((offer) => {
                      const text = offerText(offer, combined.spec);
                      const selected =
                        choice?.selection.alternative === keys[offer.target];
                      return (
                        <button
                          key={offer.target}
                          type="button"
                          className="tour-option tour-choice"
                          aria-pressed={selected}
                          disabled={blocked || !!stale}
                          onClick={() => void run(() => choose(offer))}
                        >
                          <strong>{text.label}</strong>
                          <span>{text.reason}</span>
                          <small>
                            {outcome(offer.balanceCents)} at capacity
                          </small>
                        </button>
                      );
                    })}
                  </div>
                  <div
                    aria-live="polite"
                    aria-atomic="true"
                    role="region"
                    aria-label="Reviewed terms"
                    tabIndex={-1}
                    ref={reviewedTerms}
                    className="tour-resolution"
                  >
                    {choice ? (
                      <>
                        <strong>Your reviewed terms</strong>
                        <p>
                          {choice.result.spec.freePlaces} free places ·{" "}
                          {money(choice.result.spec.priceCents)} paid tickets ·{" "}
                          {money(choice.result.spec.expenseCents)} costs
                        </p>
                        <p>
                          {outcome(choice.result.witness.balanceCents)} at full
                          capacity.{" "}
                          {choice.result.ok
                            ? "These terms cover the costs."
                            : "These terms need another decision."}
                        </p>
                      </>
                    ) : (
                      <p>
                        {working
                          ? "Checking your selection…"
                          : "Select a tradeoff to see the terms you would approve."}
                      </p>
                    )}
                  </div>
                  <footer className="tour-actions">
                    <button
                      className="tour-primary"
                      disabled={blocked || !choice?.result.ok || !!stale}
                      onClick={() => void run(approve)}
                    >
                      {working && choice
                        ? "Updating…"
                        : "Approve and update the app"}{" "}
                      <Icon name="arrow" />
                    </button>
                    <button
                      className="tour-secondary tour-back"
                      onClick={() => next(2)}
                      disabled={working}
                    >
                      Back to comparison
                    </button>
                  </footer>
                </>
              )}
              {current === 4 && accepted && (
                <div className="tour-result">
                  <div className="tour-receipt">
                    <div>
                      <strong>What the team approved</strong>
                      <p>
                        {accepted.spec.freePlaces} free places ·{" "}
                        {money(accepted.spec.priceCents)} paid tickets ·{" "}
                        {money(accepted.spec.expenseCents)} costs
                      </p>
                    </div>
                    {booking && (
                      <div>
                        <strong>What the app preserved</strong>
                        <p>
                          {booking.name}’s earlier free booking is still{" "}
                          {booking.status} at its original{" "}
                          {money(booking.quotedPriceCents)} price.
                        </p>
                      </div>
                    )}
                  </div>
                  <p className="tour-takeaway">
                    A workshop is one example. In a shared AI-assisted app, the
                    same question comes up every time people make changes: do
                    their requests still honor what the team agreed?
                  </p>
                  <Workshop
                    room={room}
                    review={null}
                    busy={blocked}
                    showAccepted={() => {}}
                    register={(payload) => post("register", payload)}
                    full={false}
                  />
                  <footer className="tour-actions">
                    <a className="tour-primary" href={workspaceHref}>
                      Continue in this workspace <Icon name="arrow" />
                    </a>
                    <button
                      className="tour-secondary"
                      disabled={working}
                      onClick={() => void run(() => boot(true))}
                    >
                      Try another resolution in a new room
                    </button>
                  </footer>
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
