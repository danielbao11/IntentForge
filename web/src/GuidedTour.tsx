import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FirstUseHeader } from "./Introduction";
import { Workshop } from "./Workshop";
import "./tour-proof.css";
import { Icon } from "./ui";
import type { Send } from "./Dialogs";
import type {
  Alternative,
  Preview,
  Proposal,
  Review,
  Room,
  Selection,
  Spec,
} from "./types";
import {
  acceptedRuleSource,
  canPreview,
  label,
  money,
  term,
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
  switch (new URLSearchParams(location.search).get("view")) {
    case "requests":
      return 1;
    case "comparison":
      return 2;
    case "options":
      return 3;
  }
  const saved = sessionStorage.getItem(key);
  return saved === "3" ? 3 : saved === "2" ? 2 : 1;
}

function RequestedField({
  proposal,
  base,
}: {
  proposal: Proposal;
  base: Spec;
}) {
  const op = proposal.ops.find((entry) => entry.op === "set");
  if (!op) return null;
  return (
    <span className="tour-change">
      {label[op.target]}{" "}
      <b>
        {term(op.target, base[op.target])} → {term(op.target, op.value)}
      </b>
    </span>
  );
}

type Forecast = Pick<
  Preview["witness"],
  | "revenueCents"
  | "expenseCents"
  | "balanceCents"
  | "paidConfirmed"
  | "remainingPaid"
>;

function inspectInWorkspace(workspaceHref: string, view: string) {
  const url = new URL(workspaceHref, document.baseURI);
  url.searchParams.set("inspect", view);
  return url.pathname + url.search;
}

function ClarificationTrail({
  room,
  proposal,
  workspaceHref,
}: {
  room: Room;
  proposal: Proposal;
  workspaceHref: string;
}) {
  const region = useRef<HTMLDetailsElement>(null);
  const linked = location.hash === "#clarification";
  useEffect(() => {
    if (linked) {
      region.current?.querySelector("summary")?.focus({ preventScroll: true });
      region.current?.scrollIntoView({ block: "start" });
    }
  }, [linked]);
  const previous = room.proposals.find((p) => p.id === proposal.parentId);
  if (!previous) return null;
  const replies = room.comments.filter(
    (c) =>
      (c.proposalId === previous.id || c.proposalId === proposal.id) &&
      !(c.author.id === previous.author.id && c.text === previous.request),
  );
  const notes = proposal.sourceIds.flatMap((id) =>
    room.sourceHistory.filter(
      (s) => s.id === id && s.version === proposal.sourceVersions[id],
    ),
  );
  return (
    <details
      className="tour-clarification"
      id="clarification"
      ref={region}
      open={linked}
    >
      <summary>How {previous.author.name} clarified the request</summary>
      <dl>
        {replies.map((c) => (
          <div key={c.id}>
            <dt>
              {c.author.name} ·{" "}
              {c.kind === "resolution" ? "clarification" : c.kind}
            </dt>
            <dd>“{c.text}”</dd>
          </div>
        ))}
      </dl>
      {notes.map((note) => (
        <details key={note.id} className="tour-clarification-source">
          <summary>Read the cited {note.title.toLowerCase()}</summary>
          <p>{note.text}</p>
        </details>
      ))}
      <a href={inspectInWorkspace(workspaceHref, "clarification")}>
        Open the request and discussion <Icon name="chev" size={12} />
      </a>
    </details>
  );
}

function ForecastRow({
  name,
  forecast,
  original,
  limit,
  setting,
  highlight,
  className,
}: {
  name: ReactNode;
  forecast: Forecast;
  original?: Forecast;
  limit: number;
  setting?: ReactNode;
  highlight?: ReadonlySet<keyof Forecast>;
  className?: string;
}) {
  return (
    <tr className={className}>
      <th scope="row">
        {name}
        <small>
          {setting ?? (
            <>{forecast.paidConfirmed + forecast.remainingPaid} paid places</>
          )}
        </small>
      </th>
      {(["revenueCents", "expenseCents"] as const).map((key) => {
        const difference = original ? forecast[key] - original[key] : 0;
        return (
          <td
            key={key}
            className="tour-proof-figure"
            data-changed={difference !== 0 || undefined}
            data-highlighted={highlight?.has(key) || undefined}
          >
            <span>
              {money(forecast[key])}
              <span className="tour-proof-unit">
                {key === "revenueCents" ? " in tickets" : " in costs"}
              </span>
            </span>
            {difference !== 0 && (
              <small>
                {money(Math.abs(difference))} {difference < 0 ? "less" : "more"}
              </small>
            )}
          </td>
        );
      })}
      <td
        className="tour-proof-balance"
        data-short={forecast.balanceCents < 0 || undefined}
      >
        <strong>{projectedBalance(forecast.balanceCents)}</strong>
        <span className="tour-balance-scale" aria-hidden="true">
          <span
            style={{
              width: (50 * Math.abs(forecast.balanceCents)) / limit + "%",
            }}
          />
        </span>
      </td>
    </tr>
  );
}

function ForecastSheet({
  preview,
  proposals,
  sourceHistory,
}: {
  preview: Preview;
  proposals: Proposal[];
  sourceHistory: Room["sourceHistory"];
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { base, witness } = preview;
  const expanded = preview.individual.find(
    (item) => item.proposalId === expandedId,
  );
  const highlighted = new Set(
    (["revenueCents", "expenseCents"] as const).filter(
      (key) => expanded && expanded[key] !== base[key],
    ),
  );
  const delta = witness.balanceCents - base.balanceCents;
  // All rows share a symmetric scale so the same financial change has the same length.
  const limit = Math.max(
    1,
    ...[base, ...preview.individual, witness].map((r) =>
      Math.abs(r.balanceCents),
    ),
  );
  return (
    <div className="tour-proof-sheet">
      <table aria-label="Workshop forecasts if every place fills">
        <caption>
          <span>Forecast at full capacity</span>
          <span className="tour-axis-key">Center line marks break-even</span>
        </caption>
        <thead>
          <tr>
            <th scope="col">Plan</th>
            <th scope="col">Ticket sales</th>
            <th scope="col">Planned cost</th>
            <th scope="col">Balance</th>
          </tr>
        </thead>
        <tbody>
          <ForecastRow
            className="tour-original"
            name="Original plan"
            forecast={base}
            limit={limit}
          />
          {proposals.map((proposal) => {
            const item = preview.individual.find(
              (result) => result.proposalId === proposal.id,
            );
            if (!item) return null;
            const open = expandedId === proposal.id;
            const sourceId = "tour-request-" + proposal.id;
            return (
              <Fragment key={proposal.id}>
                <ForecastRow
                  className="tour-individual"
                  name={
                    <button
                      type="button"
                      className="tour-request-link"
                      aria-expanded={open}
                      aria-controls={sourceId}
                      onClick={() => setExpandedId(open ? null : proposal.id)}
                    >
                      {proposal.author.name}’s request alone{" "}
                      <Icon name="chev" size={14} />
                    </button>
                  }
                  forecast={item}
                  setting={
                    <RequestedField
                      proposal={proposal}
                      base={preview.candidate.baseSpec}
                    />
                  }
                  limit={limit}
                  original={base}
                  highlight={open ? highlighted : undefined}
                />
                <tr className="tour-source-row" id={sourceId} hidden={!open}>
                  <td colSpan={4}>
                    <div className="tour-quoted-request">
                      <blockquote>“{proposal.request}”</blockquote>
                      <RequestedField
                        proposal={proposal}
                        base={preview.candidate.baseSpec}
                      />
                    </div>
                    {proposal.sourceIds.map((id) => {
                      const pinned = sourceHistory.find(
                        (doc) =>
                          doc.id === id &&
                          doc.version === proposal.sourceVersions[id],
                      );
                      return (
                        pinned && (
                          <details key={id} className="tour-cited-document">
                            <summary>{pinned.title} · cited source</summary>
                            <p>{pinned.text}</p>
                          </details>
                        )
                      );
                    })}
                  </td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
        <tfoot className="tour-combined">
          <ForecastRow
            name="Both requests together"
            forecast={witness}
            limit={limit}
            highlight={highlighted}
          />
          <tr className="tour-proof-calculation">
            <td colSpan={4}>
              <p>
                {delta === 0
                  ? "Together the requests preserve the original balance."
                  : "Together the requests " +
                    (delta < 0 ? "reduce" : "increase") +
                    " the original balance by " +
                    money(Math.abs(delta)) +
                    "."}
              </p>
              <details>
                <summary>Check the calculation</summary>
                <p>
                  {witness.paidConfirmed > 0 && (
                    <>
                      {money(witness.paidQuotedCents)} in existing paid bookings
                      +{" "}
                    </>
                  )}
                  {witness.remainingPaid} paid places ×{" "}
                  {money(witness.priceCents)} = {money(witness.revenueCents)} in
                  tickets. The workshop costs {money(witness.expenseCents)}.
                </p>
              </details>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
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
  const [individual, setIndividual] = useState<Preview | null>(null);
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
  useEffect(() => {
    sessionStorage.setItem(stepKey, String(step));
  }, [stepKey, step]);
  const next = (s: 1 | 2 | 3) => {
    const url = new URL(location.href);
    if (url.searchParams.has("view")) {
      if (s !== 1) url.hash = "";
      url.searchParams.set(
        "view",
        ["requests", "comparison", "options"][s - 1],
      );
      history.replaceState(null, "", url);
    }
    setStep(s);
  };
  async function restart() {
    const url = new URL(location.href);
    url.searchParams.delete("view");
    history.replaceState(null, "", url);
    await boot(true);
  }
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
  async function inspectRequest(proposal: Proposal) {
    setIndividual(
      await post<Preview>("preview", { proposalIds: [proposal.id] }),
    );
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
  const original =
    current === 1 && origin && usable
      ? plan(origin.spec, room.registrations)
      : null;
  const inspected = individual?.candidate.proposals[0]?.id;
  // Existing bookings at approval keep their original quotes. Later registrations
  // belong to a newer form and must not change this historical comparison.
  const approvedEstimate =
    accepted &&
    plan(
      accepted.spec,
      room.registrations.filter((r) => r.creationRevision < accepted.head),
    );
  const titles = [
    "You’re the workshop organizer.",
    "Why the two requests conflict",
    "How will you cover the shortfall?",
    "The registration app is updated.",
  ];
  const descriptions = [
    "A community learning organization uses this app to take workshop bookings. Two teammates want to change it. You’ll check their requests together and decide what goes into the shared app.",
    "The team agreed that a full workshop should cover its costs. Maya’s extra free places mean fewer tickets to sell, just as Leo’s costs go up.",
    combined
      ? "Maya’s " +
        combined.spec.freePlaces +
        " free places and Leo’s " +
        money(combined.spec.expenseCents) +
        " budget leave the workshop " +
        projectedBalance(combined.witness.balanceCents) +
        " at full capacity. As organizer, preview the tradeoff you prefer, then decide whether to approve it."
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
        <section
          className="tour-stage"
          aria-labelledby="tour-heading"
          data-step={current}
        >
          <div className="tour-intro">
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
            {current === 1 && !needsRecovery && (
              <a className="tour-jump-requests" href="#tour-request-review">
                Review the two requests <Icon name="arrow" size={15} />
              </a>
            )}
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
          {error && (!stale || needsRecovery) && current !== 4 && (
            <p role="alert" className="tour-error">
              {error}
            </p>
          )}
          {needsRecovery ? (
            <footer className="tour-actions">
              <button
                className="tour-primary"
                onClick={() => void run(restart)}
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
                <div className="tour-orientation">
                  <div
                    className="tour-existing"
                    role="region"
                    aria-label="Current registration application"
                  >
                    <Workshop
                      disconnected={!!issue}
                      room={room}
                      review={null}
                      collapsibleBooking
                      inspected={proposals.find((p) => p.id === inspected)}
                      busy={blocked}
                      showAccepted={() => {}}
                      register={(payload) => post("register", payload)}
                      full={false}
                    />
                    {booking && (
                      <p className="tour-context">
                        {booking.name} already has a free place in this
                        workshop.
                      </p>
                    )}
                  </div>
                  <div
                    className="tour-intentions"
                    id="tour-request-review"
                    tabIndex={-1}
                    role="region"
                    aria-label="Team agreement and requested changes"
                  >
                    {original && (
                      <div className="tour-start-plan">
                        <strong>The team’s agreement</strong>
                        <p>
                          Ticket sales must cover costs if all{" "}
                          {origin.spec.capacity} places fill.
                        </p>
                        <small>
                          Original plan at {money(origin.spec.priceCents)} a
                          ticket ·{" "}
                          <b>{projectedBalance(original.balanceCents)}</b>
                        </small>
                      </div>
                    )}
                    <div className="tour-requests">
                      <h2>Two requests to review</h2>
                      {proposals.map((p) => {
                        const active = inspected === p.id;
                        const currentEvidence =
                          individual && !changed(individual, room);
                        return (
                          <article
                            className="tour-request"
                            key={p.id}
                            data-inspected={
                              (active && currentEvidence) || undefined
                            }
                          >
                            <div className="tour-person">
                              <strong>{p.author.name}</strong>
                              <span>
                                {p.id === "maya-access"
                                  ? "Community and accessibility lead"
                                  : "Operations lead"}
                              </span>
                            </div>
                            {p.parentId && (
                              <p className="tour-original-intent">
                                First request · “
                                {
                                  room.proposals.find(
                                    (prior) => prior.id === p.parentId,
                                  )?.request
                                }
                                ”
                              </p>
                            )}
                            <blockquote>“{p.request}”</blockquote>
                            <RequestedField proposal={p} base={origin.spec} />
                            {p.parentId && (
                              <ClarificationTrail
                                room={room}
                                proposal={p}
                                workspaceHref={workspaceHref}
                              />
                            )}
                            <button
                              className="tour-single-action"
                              disabled={blocked}
                              aria-expanded={active}
                              aria-controls={"alone-" + p.id}
                              onClick={() => {
                                if (active && currentEvidence)
                                  setIndividual(null);
                                else void run(() => inspectRequest(p));
                              }}
                            >
                              {active && currentEvidence ? "Hide" : "Check"}{" "}
                              {p.author.name}’s request alone{" "}
                              <Icon name="chev" size={13} />
                            </button>
                            <div
                              id={"alone-" + p.id}
                              className="tour-single-result"
                              role="status"
                              hidden={!active}
                            >
                              {active &&
                                individual &&
                                (currentEvidence ? (
                                  <>
                                    <strong>
                                      {projectedBalance(
                                        individual.witness.balanceCents,
                                      )}{" "}
                                      at full capacity.
                                    </strong>{" "}
                                    {money(individual.witness.revenueCents)} in
                                    tickets against{" "}
                                    {money(individual.witness.expenseCents)} in
                                    costs.
                                  </>
                                ) : (
                                  "The workshop changed. Check this request again for its current result."
                                ))}
                            </div>
                          </article>
                        );
                      })}
                    </div>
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
                        Prepared requests, checked against this workshop.
                      </small>
                    </footer>
                  </div>
                </div>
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
                    {error ||
                      "Check both requests against the latest bookings and team decisions."}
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
              {current === 2 && combined && (
                <>
                  <ForecastSheet
                    preview={combined}
                    proposals={proposals}
                    sourceHistory={room.sourceHistory}
                  />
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
                <div className="tour-decision">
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
                    data-preview={choice ? "ready" : undefined}
                    data-stale={!!stale || undefined}
                  >
                    {choice ? (
                      <>
                        <strong>
                          {stale
                            ? "Earlier preview · the workshop changed"
                            : "Preview only · the app still uses its original settings"}
                        </strong>
                        <dl className="tour-term-preview">
                          {(
                            [
                              "freePlaces",
                              "priceCents",
                              "expenseCents",
                            ] as const
                          ).map((key) => {
                            const was = choice.result.candidate.baseSpec[key],
                              nextValue = choice.result.spec[key];
                            return (
                              <div key={key}>
                                <dt>{label[key]}</dt>
                                <dd>
                                  {was !== nextValue && (
                                    <>
                                      <s>{term(key, was)}</s>
                                      <span aria-hidden="true"> → </span>
                                      <span className="sheet-sr"> to </span>
                                    </>
                                  )}
                                  <b>{term(key, nextValue)}</b>
                                </dd>
                              </div>
                            );
                          })}
                        </dl>
                        <p className="tour-option-balance">
                          <b>
                            {projectedBalance(
                              choice.result.witness.balanceCents,
                            )}
                          </b>{" "}
                          at full capacity.
                        </p>
                        <p>
                          {stale
                            ? "Recheck against the latest bookings and decisions."
                            : choice.result.ok
                              ? "These terms cover the costs."
                              : "These terms need another decision."}
                        </p>
                      </>
                    ) : working ? (
                      <p>Checking your selection…</p>
                    ) : (
                      <>
                        <strong>Both requests before a resolution</strong>
                        <p className="tour-option-balance">
                          <b>
                            {projectedBalance(combined.witness.balanceCents)}
                          </b>{" "}
                          at full capacity.
                        </p>
                        <p>
                          Choose a tradeoff to review the revised figures here.
                        </p>
                      </>
                    )}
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
                  </div>
                  <footer className="tour-actions">
                    <button
                      className="tour-secondary tour-back"
                      onClick={() => next(2)}
                      disabled={working}
                    >
                      Back to comparison
                    </button>
                  </footer>
                </div>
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
                                {label === "Paid ticket" ? (
                                  <a
                                    className="tour-ticket-decision"
                                    href={inspectInWorkspace(
                                      workspaceHref,
                                      "price",
                                    )}
                                    aria-label={"Why the paid ticket is " + now}
                                  >
                                    {was === now ? now : was + " to " + now}{" "}
                                    <Icon name="history" size={13} />
                                  </a>
                                ) : was === now ? (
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
                    <a
                      className="tour-approval-link"
                      href="/under-the-hood?from=tour&step=approval"
                    >
                      How the server checks an approval <Icon name="arrow" />
                    </a>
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
                      disconnected={!!issue}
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
                    <a className="tour-secondary" href={workspaceHref}>
                      Open the full workspace <Icon name="arrow" />
                    </a>
                    <button
                      className="tour-secondary"
                      disabled={working}
                      onClick={() => void run(restart)}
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
