import { check, type Input } from "../../packages/semantic-engine/index.ts";
import flagship from "../../eval/counterexamples/flagship.json";
import { balance, money } from "./types";
import { Brand, Icon } from "./ui";
import "./first-use.css";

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

function WorkshopExample() {
  return (
    <figure className="first-example" aria-labelledby="example-title">
      <figcaption>
        <p className="first-eyebrow">The workshop example</p>
        <h2 id="example-title">
          Ticket sales must cover the workshop’s costs.
        </h2>
      </figcaption>
      <div className="first-requests">
        <div>
          <span className="first-name">Maya's request</span>
          <p>Reserve more free places.</p>
          <strong>{balance(example.individual[0].balanceCents)}</strong>
          <small>when checked alone</small>
        </div>
        <div>
          <span className="first-name">Leo's request</span>
          <p>Update the event cost.</p>
          <strong>{balance(example.individual[1].balanceCents)}</strong>
          <small>when checked alone</small>
        </div>
      </div>
      <div className="first-join" aria-hidden="true">
        <i />
      </div>
      <div className="first-joint">
        <span className="first-name">Both changes together</span>
        <p>
          <strong>{money(Math.abs(example.witness.balanceCents))}</strong>{" "}
          {example.witness.balanceCents < 0 ? "short" : "to spare"}
        </p>
      </div>
      <p className="first-note">
        Prepared requests · Assumes every seat is filled.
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
      <main className="first-hero" id="introduction">
        <div className="first-story">
          <h1>
            Two good changes.
            <br />
            <em>One unexpected conflict.</em>
          </h1>
          <p className="first-premise">
            When teammates use AI to change the same app, two sensible requests
            can break a shared decision. IntentForge shows what happens when you
            combine them, before either change goes live.
          </p>
          <div className="first-invite">
            <a className="tour-primary" href="/tour">
              Try the interactive demo <Icon name="arrow" size={20} />
            </a>
            <span>No account needed</span>
          </div>
          <p className="first-try">
            Compare two requests, choose a fix and see your decision change a
            working workshop app.
          </p>
        </div>
        <WorkshopExample />
      </main>
    </div>
  );
}
