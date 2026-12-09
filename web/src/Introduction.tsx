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
}: {
  tour: boolean;
  issue?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="first-use">
      <FirstUseHeader />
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
    title: "Read the original requests",
    detail:
      "See who asked for each edit, why they asked and which setting it changes.",
    href: "/tour?view=requests",
  },
  {
    title: "Combine two changes",
    detail:
      "Compare what works alone with what happens when both requests go into the app.",
    href: "/tour?view=comparison",
  },
  {
    title: "Choose a way forward",
    detail:
      "Weigh a higher ticket price, fewer free places or a smaller budget.",
    href: "/tour?view=options",
  },
  {
    title: "Change the registration form",
    detail:
      "Propose an experience-level question and see it on the form after approval.",
    href: "/workspace?inspect=field",
  },
  {
    title: "Work with a second contributor",
    detail:
      "Invite someone into the same workshop. New bookings can change a plan under review.",
    href: "/workspace?inspect=share",
  },
  {
    title: "Trace a decision",
    detail:
      "Follow an accepted change back to its sources. Earlier bookings keep their quoted prices.",
    href: "/workspace?inspect=history",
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
