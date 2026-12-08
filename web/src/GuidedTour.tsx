import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FirstUseHeader } from "./Introduction";
import { Workshop } from "./Workshop";
import { Icon } from "./ui";
import type { Send } from "./Dialogs";
import type { Alternative, Preview, Review, Room, Selection } from "./types";
import {
  acceptedRuleSource,
  canPreview,
  money,
  plan,
  projectedBalance,
  sourcesChanged,
} from "./types";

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
          " cost. Each new paid ticket costs " +
          money(offer.value - spec.priceCents) +
          " more.",
      };
    case "expenseCents":
      return {
        label: "Limit costs to " + money(offer.value),
        reason:
          "Keep all " +
          spec.freePlaces +
          " free places and the " +
          money(spec.priceCents) +
          " ticket. The team must spend " +
          money(spec.expenseCents - offer.value) +
          " less than Leo planned.",
      };
    case "freePlaces":
      return {
        label: "Offer " + offer.value + " free places",
        reason:
          "Keep the " +
          money(spec.priceCents) +
          " ticket and the " +
          money(spec.expenseCents) +
          " cost. That leaves " +
          (spec.freePlaces - offer.value) +
          " fewer free places than Maya requested.",
      };
  }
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
  const liveApp = useRef<HTMLDivElement>(null);
  const [appView, setAppView] = useState<"form" | "records">("form");
  const [jump, setJump] = useState<{ bookingId?: string; sequence: number }>();
  function showApp(view: "form" | "records", bookingId?: string) {
    setAppView(view);
    setJump((previous) => ({
      bookingId,
      sequence: (previous?.sequence ?? 0) + 1,
    }));
  }
  useLayoutEffect(() => {
    if (!jump) return;
    const target =
      (jump.bookingId &&
        document.getElementById("booking-" + jump.bookingId)) ||
      liveApp.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: jump.bookingId ? "center" : "start" });
  }, [jump]);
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
        projectedBalance(choice.result.witness.balanceCents) +
        ". With current bookings the same terms yield " +
        money(w.revenueCents) +
        " against " +
        money(w.expenseCents) +
        " in costs: " +
        projectedBalance(w.balanceCents) +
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
  const original =
    current === 1 && origin && usable
      ? plan(origin.spec, room.registrations)
      : null;
  // Existing bookings at approval keep their original quotes. Later registrations
  // belong to a newer form and must not change this historical comparison.
  const approvedEstimate =
    accepted &&
    plan(
      accepted.spec,
      room.registrations.filter((r) => r.creationRevision < accepted.head),
    );
  const titles = [
    "Meet Maya and Leo",
    "Why the two requests conflict",
    "How will you cover the shortfall?",
    "The registration app is updated.",
  ];
  const descriptions = [
    "Maya wants more people to attend for free. Leo tracks the workshop’s costs. Both requests are prepared examples.",
    "The team agreed ticket sales must cover costs. These forecasts use expected sales if every place fills.",
    combined
      ? "The two requests leave the workshop " +
        projectedBalance(combined.witness.balanceCents) +
        ". As organizer, choose a way to cover costs. You can preview each option before approving one."
      : "Choose an option to preview what the team would change.",
    accepted && room.head !== accepted.head
      ? "The team has made further changes since this decision. The form below uses the latest settings."
      : "Your decision is now in use. New registrations follow the approved terms. Earlier bookings keep the prices people were offered.",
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
                  {original && (
                    <div className="tour-start-plan">
                      <strong>The team’s agreement</strong>
                      <p>
                        If all {origin.spec.capacity} places fill, ticket sales
                        must cover the workshop’s costs.
                      </p>
                      <p>
                        <b>
                          Original plan ·{" "}
                          {projectedBalance(original.balanceCents)}.
                        </b>{" "}
                        {original.paidAllocation} paid places at{" "}
                        {money(origin.spec.priceCents)} would bring in{" "}
                        {money(original.revenueCents)} against{" "}
                        {money(original.expenseCents)} in costs.
                      </p>
                    </div>
                  )}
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
                  {booking && (
                    <p className="tour-context">
                      {booking.name} already has a free place in this workshop.
                    </p>
                  )}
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
                      <div className="tour-alone tour-original">
                        <span>Original plan</span>
                        <strong>
                          {projectedBalance(combined.base.balanceCents)}
                        </strong>
                        <small>
                          {combined.base.remainingPaid +
                            combined.base.paidConfirmed}{" "}
                          paid places · {money(combined.base.revenueCents)} in
                          tickets · {money(combined.base.expenseCents)} in costs
                        </small>
                      </div>
                      {proposals.map((proposal) => {
                        const item = combined.individual.find(
                          (result) => result.proposalId === proposal.id,
                        );
                        if (!item) return null;
                        const author = proposal.author.name;
                        return (
                          <div
                            className="tour-alone tour-individual"
                            key={item.proposalId}
                          >
                            <span>{author}’s request alone</span>
                            <strong
                              className={
                                item.balanceCents < 0
                                  ? "tour-negative"
                                  : "tour-positive"
                              }
                            >
                              {projectedBalance(item.balanceCents)}
                            </strong>
                            <small>
                              {item.remainingPaid + item.paidConfirmed} paid
                              places · {money(item.revenueCents)} in tickets ·{" "}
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
                        {projectedBalance(witness.balanceCents)}
                      </b>
                      <p>
                        More free places leave fewer tickets to sell, just as
                        the planned cost rises.
                      </p>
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
                  {source && (
                    <details className="tour-source">
                      <summary>
                        Read the team’s agreement in the{" "}
                        {source.title.toLowerCase()}
                      </summary>
                      <blockquote>{source.text}</blockquote>
                    </details>
                  )}
                  <footer className="tour-actions">
                    <button
                      className="tour-primary"
                      disabled={blocked || !!stale}
                      onClick={() => next(3)}
                    >
                      See ways to cover the shortfall <Icon name="arrow" />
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
                    aria-label="Ways to cover costs"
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
                          <strong>
                            {text.label}
                            <i aria-hidden="true" className="tour-option-mark">
                              {selected && <Icon name="check" size={13} />}
                            </i>
                          </strong>
                          <span>{text.reason}</span>
                          <small>
                            {projectedBalance(offer.balanceCents)} at capacity
                          </small>
                        </button>
                      );
                    })}
                  </div>
                  <div
                    aria-live="polite"
                    aria-atomic="true"
                    role="region"
                    aria-label="Option preview"
                    tabIndex={-1}
                    ref={reviewedTerms}
                    className="tour-resolution"
                  >
                    {choice ? (
                      <>
                        <strong>
                          Preview only · the app still uses its original
                          settings
                        </strong>
                        <p>
                          {choice.result.spec.freePlaces} free places ·{" "}
                          {money(choice.result.spec.priceCents)} paid tickets ·{" "}
                          {money(choice.result.spec.expenseCents)} costs
                        </p>
                        <p>
                          {projectedBalance(choice.result.witness.balanceCents)}{" "}
                          at full capacity.{" "}
                          {choice.result.ok
                            ? "These terms cover the costs."
                            : "These terms need another decision."}
                        </p>
                      </>
                    ) : (
                      <p>
                        {working
                          ? "Checking your selection…"
                          : "Select an option above to see what it would change."}
                      </p>
                    )}
                  </div>
                  <footer className="tour-actions">
                    <button
                      className="tour-primary"
                      hidden={!choice}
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
                  <button
                    type="button"
                    className="tour-primary tour-try"
                    onClick={() => showApp("form")}
                  >
                    Try the updated form <Icon name="arrow" />
                  </button>
                  <div className="tour-receipt">
                    <div>
                      <strong>
                        Approved plan
                        {approvedEstimate &&
                          " · " +
                            projectedBalance(approvedEstimate.balanceCents) +
                            " if all places fill"}
                      </strong>
                      <dl className="tour-changes">
                        {origin &&
                          [
                            [
                              "Free places",
                              origin.spec.freePlaces,
                              accepted.spec.freePlaces,
                            ],
                            [
                              "Paid ticket",
                              money(origin.spec.priceCents),
                              money(accepted.spec.priceCents),
                            ],
                            [
                              "Planned cost",
                              money(origin.spec.expenseCents),
                              money(accepted.spec.expenseCents),
                            ],
                          ].map(([label, was, now]) => (
                            <div key={label}>
                              <dt>{label}</dt>
                              <dd>
                                {was === now ? (
                                  <>{now} (unchanged)</>
                                ) : (
                                  <>
                                    {was} to <b>{now}</b>
                                  </>
                                )}
                              </dd>
                            </div>
                          ))}
                      </dl>
                    </div>
                    {booking && (
                      <div>
                        <strong>Earlier booking kept</strong>
                        <p>
                          {booking.name}’s free place is still {booking.status}{" "}
                          at {money(booking.quotedPriceCents)}.
                        </p>
                        <button
                          type="button"
                          className="tour-inline"
                          onClick={() => showApp("records", booking.id)}
                        >
                          View {booking.name}’s booking
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="tour-takeaway">
                    When teammates use AI to edit one app, each request captures
                    part of what they want. Here, IntentForge checked both
                    requests against their earlier agreement. You chose the
                    tradeoff and approved the change.
                  </p>
                  <div
                    className="tour-live-app"
                    ref={liveApp}
                    tabIndex={-1}
                    role="region"
                    aria-label={
                      appView === "form"
                        ? "Updated registration form"
                        : "Saved bookings"
                    }
                  >
                    <Workshop
                      room={room}
                      review={null}
                      recordsKey={jump?.sequence}
                      view={appView}
                      onViewChange={setAppView}
                      busy={blocked}
                      showAccepted={() => {}}
                      register={(payload) => post("register", payload)}
                      full={false}
                    />
                  </div>
                  <footer className="tour-actions">
                    <a className="tour-primary" href={workspaceHref}>
                      Open the full workspace <Icon name="arrow" />
                    </a>
                    <button
                      className="tour-secondary"
                      disabled={working}
                      onClick={() => void run(() => boot(true))}
                    >
                      Start a fresh example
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
