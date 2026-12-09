import { useState, type ReactNode } from "react";
import { ProjectNav } from "./ProjectNav";
import { check, type Input } from "../../packages/semantic-engine/index.ts";
import flagship from "../../eval/counterexamples/flagship.json";
import { money, projectedBalance } from "./types";
import { Brand, Icon } from "./ui";
import "./first-use.css";
import "./introduction.css";

const exampleInput = flagship.input as Input;
const example = check(exampleInput);

export function FirstUseHeader({
  workspaceHref = "/workspace",
}: {
  workspaceHref?: string;
}) {
  return (
    <header className="first-header">
      <div className="first-header-inner">
        <a href="/" className="first-brand" aria-label="IntentForge home">
          <Brand />
        </a>
        <ProjectNav workspaceHref={workspaceHref} />
      </div>
    </header>
  );
}

export function RoomStatus({
  tour,
  issue,
  children,
  workspaceHref,
}: {
  tour: boolean;
  issue?: boolean;
  children?: ReactNode;
  workspaceHref?: string;
}) {
  return (
    <div className="first-use">
      <FirstUseHeader workspaceHref={workspaceHref} />
      <main
        className="room-status"
        aria-busy={!issue}
        aria-labelledby="room-status-title"
      >
        <h1 id="room-status-title">
          {issue
            ? "Workshop unavailable"
            : tour
              ? "Opening your example…"
              : "Opening workshop…"}
        </h1>
        {children}
      </main>
    </div>
  );
}

const workshopRequests = [
  {
    id: flagship.input.proposals[0].id,
    author: "Maya",
    setting: "Free places",
    before: example.base.freePlaces,
    after: example.individual[0].freePlaces,
    individual: example.individual[0],
  },
  {
    id: flagship.input.proposals[1].id,
    author: "Leo",
    setting: "Planned costs",
    before: money(example.base.expenseCents),
    after: money(example.individual[1].expenseCents),
    individual: example.individual[1],
  },
];

function WorkshopExample() {
  const [included, setIncluded] = useState(workshopRequests.map((p) => p.id));
  const chosen = workshopRequests.filter((r) => included.includes(r.id));
  const witness = check({
    ...exampleInput,
    proposals: exampleInput.proposals.filter((p) => included.includes(p.id)),
  }).witness;
  const label =
    chosen.length === 2
      ? "Both requests together"
      : chosen.length
        ? chosen[0].author + "’s request alone"
        : "Original plan";
  return (
    <figure className="opening-sheet" aria-labelledby="agreement-title">
      <figcaption className="sheet-agreement">
        <p className="sheet-label">Example agreement · Workshop registration</p>
        <h2 id="agreement-title">Ticket sales must cover costs.</h2>
        <p className="sheet-baseline">
          If every place fills, the original plan has{" "}
          <strong>{projectedBalance(example.base.balanceCents)}.</strong>
        </p>
      </figcaption>
      <fieldset className="sheet-requests">
        <legend>Choose which requests to include</legend>
        {workshopRequests.map((request) => (
          <label className="sheet-request" key={request.id}>
            <input
              type="checkbox"
              checked={included.includes(request.id)}
              aria-label={"Include " + request.author + "’s request"}
              aria-describedby={
                request.id + "-setting " + request.id + "-forecast"
              }
              onChange={(event) => {
                const checked = event.target.checked;
                setIncluded((previous) =>
                  checked
                    ? [...previous, request.id]
                    : previous.filter((id) => id !== request.id),
                );
              }}
            />
            <span className="sheet-person">
              <b>{request.author}</b>
              <span id={request.id + "-setting"}>{request.setting}</span>
            </span>
            <span className="sheet-numbers" id={request.id + "-forecast"}>
              <span className="sheet-edit">
                <s>{request.before}</s>
                <span aria-hidden="true"> → </span>
                <span className="sheet-sr"> to </span>
                {request.after}
              </span>
              <span className="sheet-alone">
                {projectedBalance(request.individual.balanceCents)} on its own
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <div
        className="sheet-finding"
        data-short={witness.balanceCents < 0}
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        <div>
          <span className="sheet-label">{label}</span>
          <strong>{projectedBalance(witness.balanceCents)}</strong>
        </div>
        <p>
          {money(witness.revenueCents)} in ticket sales
          <br /> against {money(witness.expenseCents)} in costs
        </p>
      </div>
    </figure>
  );
}
const capabilities = [
  {
    title: "Clarify Maya’s request",
    detail:
      "See how a question turns “more accessible” into 12 free places, with Maya’s words and source attached.",
    href: "/tour?view=requests#clarification",
  },
  {
    title: "Combine two changes",
    detail:
      "Check each teammate’s edit alone, then see which agreement the combined app would break.",
    href: "/tour?view=comparison",
  },
  {
    title: "Choose a tradeoff to approve",
    detail:
      "Compare three tradeoffs. Only the organizer can approve the chosen edits and their forecast.",
    href: "/tour?view=options",
  },
  {
    title: "Change the registration form",
    detail:
      "Add an optional question, save an answer and restore the old form. The answer stays with its booking.",
    href: "/form-evolution",
  },
  {
    title: "Book while a decision is under review",
    detail:
      "Book four tickets from a second session. Try applying the approval after the figures change.",
    href: "/collaboration",
  },
  {
    title: "Trace the ticket price to a decision",
    detail:
      "Follow the accepted price back to its requests, source and the person who approved it.",
    href: "/workspace?from=tour&inspect=price",
  },
];

export function Introduction() {
  return (
    <div className="first-use first-home">
      <a className="skip" href="#introduction">
        Skip to introduction
      </a>
      <FirstUseHeader />
      <main className="opening" id="introduction">
        <div className="opening-lead">
          <div className="opening-invitation">
            <h1>
              Two good edits.
              <br /> One broken agreement.
            </h1>
            <p>
              IntentForge checks AI-assisted edits to a shared app. Two
              teammates’ changes can work separately and still conflict when
              combined. The team decides which fix to apply.
            </p>
            <div className="opening-actions">
              <a
                className="tour-primary"
                href="/demo.html"
                aria-label="Watch the two-minute walkthrough"
              >
                <span className="film-play" aria-hidden="true" />
                Watch the walkthrough <span className="film-length">2:00</span>
              </a>
              <a className="opening-secondary" href="/tour">
                Try the interactive demo <Icon name="arrow" size={17} />
              </a>
            </div>
          </div>
          <WorkshopExample />
        </div>
        <section className="capabilities" aria-labelledby="explore-title">
          <div className="capabilities-intro">
            <h2 id="explore-title">Try a collaboration example</h2>
            <a className="opening-secondary" href="/under-the-hood">
              How the checks work <Icon name="arrow" size={17} />
            </a>
          </div>
          <ul className="capability-index">
            {capabilities.map(({ title, detail, href }) => (
              <li key={href}>
                <a href={href}>
                  <span>
                    <strong>{title}</strong>
                    <span className="capability-detail">{detail}</span>
                  </span>
                  <Icon name="arrow" size={17} />
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
