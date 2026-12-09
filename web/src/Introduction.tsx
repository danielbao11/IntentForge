import type { ReactNode } from "react";
import { ProjectNav } from "./ProjectNav";
import { check, type Input } from "../../packages/semantic-engine/index.ts";
import flagship from "../../eval/counterexamples/flagship.json";
import { money, projectedBalance } from "./types";
import { Brand, Icon } from "./ui";
import "./first-use.css";
import "./introduction.css";

const example = check(flagship.input as Input);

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

function WorkshopExample() {
  const [access, budget] = example.individual;
  const requests = [
    {
      author: "Maya",
      change: "More free places",
      before: example.base.freePlaces,
      after: access.freePlaces,
      result: access,
    },
    {
      author: "Leo",
      change: "A larger budget",
      before: money(example.base.expenseCents),
      after: money(budget.expenseCents),
      result: budget,
    },
  ];
  return (
    <figure className="opening-sheet" aria-labelledby="agreement-title">
      <figcaption className="sheet-agreement">
        <p className="sheet-label">An example from a shared workshop app</p>
        <h2 id="agreement-title">Ticket sales must cover costs.</h2>
        <p className="sheet-baseline">
          If every place fills, the original plan has{" "}
          <strong>{projectedBalance(example.base.balanceCents)}.</strong>
        </p>
      </figcaption>
      <div className="sheet-requests">
        {requests.map(({ author, change, before, after, result }) => (
          <div className="sheet-request" key={author}>
            <div className="sheet-request-title">
              <b>{author}</b>
              <span>{change}</span>
            </div>
            <p className="sheet-edit">
              <s>{before}</s>
              <span aria-hidden="true"> → </span>
              <span className="sheet-sr"> to </span>
              {after}
            </p>
            <p className="sheet-alone">
              {projectedBalance(result.balanceCents)} on its own
            </p>
          </div>
        ))}
      </div>
      <div className="sheet-join" aria-hidden="true">
        <span />
      </div>
      <div className="sheet-finding">
        <div>
          <span className="sheet-label">Both requests together</span>
          <strong>{projectedBalance(example.witness.balanceCents)}</strong>
        </div>
        <p>
          More free places leave {money(example.witness.revenueCents)} in ticket
          sales to cover {money(example.witness.expenseCents)} in planned costs.
        </p>
      </div>
    </figure>
  );
}

const capabilities = [
  {
    title: "Follow Maya’s clarification",
    detail:
      "“More accessible” becomes a request for 12 free places. The revised proposal keeps Maya’s original words, the organizer’s question and her source.",
    href: "/tour?view=requests#clarification",
  },
  {
    title: "Combine two changes",
    detail:
      "Free places and expenses affect different settings. Checking both against the team’s agreement exposes a shortfall that checking either alone misses.",
    href: "/tour?view=comparison",
  },
  {
    title: "Choose a way forward",
    detail:
      "Keep access, price or budget fixed. Preview each tradeoff. The organizer’s approval binds the chosen edits to the figures they reviewed.",
    href: "/tour?view=options",
  },
  {
    title: "Change the registration form",
    detail:
      "Approve an experience-level question, then submit an answer on the updated form. Each booking keeps the answers it was given.",
    href: "/form-evolution",
  },
  {
    title: "Book while a decision is under review",
    detail:
      "Two sessions use one room. Four bookings keep their old price, changing the forecast. Try the earlier approval and see the server recheck it.",
    href: "/collaboration",
  },
  {
    title: "Trace the ticket price to a decision",
    detail:
      "Open the price to see who decided it and why. Saved revisions connect the figure on the form to its agreement and the requests behind it.",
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
            <h1>Two good edits can break a team’s agreement.</h1>
            <p>
              IntentForge checks what happens when teammates combine AI-assisted
              edits to the same app. It shows which earlier decision is at risk.
              The team chooses a fix before anything goes live.
            </p>
            <div className="opening-actions">
              <a
                className="tour-primary"
                href="/demo.html"
                aria-label="Watch the 63-second walkthrough"
              >
                <span className="film-play" aria-hidden="true" />
                Watch the walkthrough <span className="film-length">1:03</span>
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
            <h2 id="explore-title">Explore the working app</h2>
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
