import type { ReactNode } from "react";
import { check, type Input } from "../../packages/semantic-engine/index.ts";
import flagship from "../../eval/counterexamples/flagship.json";
import { money, projectedBalance } from "./types";
import { Brand, Icon } from "./ui";
import "./first-use.css";
import "./introduction.css";

const repository = "https://github.com/danielbao11/IntentForge#how-it-works";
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
        <nav aria-label="Project">
          <a href={workspaceHref}>Workspace</a>
          <a href={repository} className="first-repo">
            Engineering notes <span aria-hidden="true">↗</span>
          </a>
        </nav>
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
      field: "Free places",
      before: example.base.freePlaces,
      after: access.freePlaces,
      balance: access.balanceCents,
    },
    {
      author: "Leo",
      field: "Planned costs",
      before: money(example.base.expenseCents),
      after: money(budget.expenseCents),
      balance: budget.balanceCents,
    },
  ];
  return (
    <figure className="opening-sheet" aria-labelledby="agreement-title">
      <figcaption className="sheet-agreement">
        <div>
          <p className="sheet-label">Workshop registration · Team agreement</p>
          <h2 id="agreement-title">Ticket sales must cover costs.</h2>
        </div>
        <p className="sheet-baseline">
          Original plan{" "}
          <strong>{projectedBalance(example.base.balanceCents)}</strong>
        </p>
      </figcaption>
      <div className="sheet-proof">
        <div className="sheet-requests">
          {requests.map((request) => (
            <div className="sheet-request" key={request.author}>
              <span className="sheet-author">{request.author}</span>
              <div className="sheet-edit">
                <span>{request.field}</span>
                <strong>
                  <s>{request.before}</s>
                  <span aria-hidden="true"> → </span>
                  <span className="sheet-sr"> to </span>
                  {request.after}
                </strong>
              </div>
              <span className="sheet-alone">
                {projectedBalance(request.balance)} <small>on its own</small>
              </span>
            </div>
          ))}
        </div>
        <div className="sheet-connector" aria-hidden="true">
          <i />
        </div>
        <div className="sheet-finding">
          <span className="sheet-label">Both requests together</span>
          <strong>{projectedBalance(example.witness.balanceCents)}</strong>
          <p>
            {money(example.witness.revenueCents)} in ticket sales against{" "}
            {money(example.witness.expenseCents)} in costs.
          </p>
        </div>
      </div>
      <p className="sheet-note">
        Prepared example. All figures assume every place fills.{" "}
        <a href="/demo.html">Watch the 63-second film</a>
      </p>
    </figure>
  );
}

export function Introduction() {
  return (
    <div className="first-use first-home">
      <a className="skip" href="#introduction">
        Skip to introduction
      </a>
      <FirstUseHeader />
      <main className="opening" id="introduction">
        <div className="opening-lead">
          <h1>
            Two good changes.
            <br />
            One unexpected conflict.
          </h1>
          <div className="opening-invitation">
            <p>
              When teammates use AI to change the same app, two requests can
              work on their own and break a shared decision when combined.
              IntentForge shows the conflict. You decide what goes live.
            </p>
            <div className="opening-actions">
              <a className="tour-primary" href="/tour">
                Try the interactive demo <Icon name="arrow" size={18} />
              </a>
              <span>No account needed</span>
            </div>
          </div>
        </div>
        <WorkshopExample />
      </main>
    </div>
  );
}
