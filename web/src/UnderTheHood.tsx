import { useState } from "react";
import olderQuotes from "../../eval/counterexamples/four-older-quotes.json";
import { check, type Input } from "../../packages/semantic-engine/index.ts";
import { FirstUseHeader } from "./Introduction";
import { money, projectedBalance } from "./types";
import "./under-the-hood.css";

const source = "https://github.com/danielbao11/IntentForge/blob/main/";
const caseInput = olderQuotes.input as Input;

function BookingsCalculation() {
  const [bookings, setBookings] = useState(0);
  const oldPrice = caseInput.spec.priceCents;
  const { witness } = check({
    ...caseInput,
    data: {
      ...caseInput.data,
      dataVersion: bookings,
      paidConfirmed: bookings,
      paidQuotedCents: bookings * oldPrice,
    },
  });
  return (
    <section
      className="engineering-case"
      id="bookings"
      aria-labelledby="booking-title"
    >
      <div className="engineering-case-setting">
        <h2 id="booking-title">A booking arrives during review.</h2>
        <p>
          The team needs {witness.paidConfirmed + witness.remainingPaid} paid
          places to cover {money(witness.expenseCents)} in costs. It proposes{" "}
          {money(witness.priceCents)} tickets. People who book before approval
          keep their {money(oldPrice)} price.
        </p>
        <fieldset className="engineering-chooser">
          <legend>Earlier {money(oldPrice)} bookings</legend>
          <div>
            {[0, 1, 2, 3, 4].map((n) => (
              <label key={n}>
                <input
                  type="radio"
                  name="earlier-bookings"
                  value={n}
                  checked={bookings === n}
                  onChange={() => setBookings(n)}
                />
                <span>{n}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="engineering-calculation" data-covered={witness.ok}>
        <p>Projected balance at full capacity</p>
        <output aria-live="polite" aria-atomic="true">
          <strong>{projectedBalance(witness.balanceCents)}</strong>
          <span>
            {witness.paidConfirmed} × {money(oldPrice)} +{" "}
            {witness.remainingPaid} × {money(witness.priceCents)} −{" "}
            {money(witness.expenseCents)} in costs
          </span>
        </output>
        <p>
          {bookings === 0
            ? "Choose four earlier bookings to see whether this price still covers costs."
            : witness.ok
              ? "The plan still covers costs. The bookings changed, so the organizer must review the new calculation."
              : "Earlier bookings reduce projected sales below the agreed cost. The previous approval can no longer be used."}
        </p>
      </div>
    </section>
  );
}

export default function UnderTheHood() {
  const fromTour = new URLSearchParams(location.search).get("from") === "tour";
  const workspaceHref = fromTour ? "/workspace?from=tour" : "/workspace";
  const sharingHref = fromTour
    ? "/workspace?from=tour&inspect=share"
    : "/workspace?inspect=share";
  return (
    <div className="first-use">
      <a className="skip" href="#engineering">
        Skip to engineering overview
      </a>
      <FirstUseHeader workspaceHref={workspaceHref} />
      <main className="engineering-review" id="engineering">
        <header className="engineering-intro">
          <p>Under the hood</p>
          <h1>What makes an approval safe?</h1>
          <div>
            A person approves a specific change using the facts they reviewed.
            If the app, a source, or the bookings change before it goes live,
            the server checks again.
          </div>
        </header>
        <BookingsCalculation />
        <section
          className="engineering-system"
          id="architecture"
          aria-labelledby="path-title"
        >
          <h2 id="path-title">From request to working app</h2>
          <ol>
            <li>
              <h3>Keep the original request</h3>
              <p>
                Each proposal keeps its author, wording, starting version and
                sources. A language model can suggest a bounded edit or ask for
                clarification.
              </p>
              <a href={source + "docs/adr/003-provider-boundary.md"}>
                Interpretation boundary
              </a>
            </li>
            <li>
              <h3>Check what happens together</h3>
              <p>
                One TypeScript engine tests each edit alone and the combination
                against accepted rules. Its explanation can be replayed offline
                with the same inputs.
              </p>
              <a href={source + "packages/semantic-engine/index.ts"}>
                Consistency engine
              </a>
            </li>
            <li>
              <h3>Apply exactly what was approved</h3>
              <p>
                The room checks permission, the candidate and the evidence. One
                SQLite transaction saves the application, decision and event. A
                retried command keeps its original result.
              </p>
              <a href={source + "docs/adr/002-exact-review.md"}>
                Approval contract
              </a>
            </li>
          </ol>
        </section>
        <div className="engineering-notes">
          <section id="collaboration" aria-labelledby="collaboration-title">
            <h2 id="collaboration-title">Try two people in one room</h2>
            <p>
              Create an editor invitation and open it in a separate browser
              profile or private window. Submit a request as that editor. The
              organizer sees it under the editor’s name and decides what to
              approve.
            </p>
            <a href={sharingHref}>Open sharing controls</a>
            <a href={source + "tests/server-authority.test.ts"}>
              Concurrency and permission tests
            </a>
          </section>
          <section id="evidence" aria-labelledby="evidence-title">
            <h2 id="evidence-title">What the checker caught</h2>
            <p>
              On 138 eligible synthetic workshop pairs, ordinary structural
              checks accepted all 138. Adding the shared-rule check blocked all
              65 violations and accepted all 73 valid combinations.
            </p>
            <p>
              The experiment measures rule enforcement in one workshop app.
              Interpreting a new request is a separate, experimental step.
            </p>
            <a href="/evaluation.pdf">Read the evaluation (PDF)</a>
            <a href={source + "eval/experiment/REPORT.md"}>
              Cases and comparison method
            </a>
          </section>
        </div>
        <footer className="engineering-replay">
          <div>
            <h2>Replay the four-booking case</h2>
            <p>
              From a checkout with Node 24, run the same calculation without
              credentials.
            </p>
          </div>
          <div>
            <code>
              npm run replay -- eval/counterexamples/four-older-quotes.json
            </code>
            <a href={source + "eval/counterexamples/four-older-quotes.json"}>
              Inspect the inputs and expected result
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
