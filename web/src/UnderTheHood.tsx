import { useEffect, useRef, useState } from "react";
import flagship from "../../eval/counterexamples/flagship.json";
import olderQuotes from "../../eval/counterexamples/four-older-quotes.json";
import { check, type Input } from "../../packages/semantic-engine/index.ts";
import { FirstUseHeader } from "./Introduction";
import { money, projectedBalance } from "./types";
import { workspaceScope, workspaceUrl } from "./workspaceScope";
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
          The plan has {witness.paidConfirmed + witness.remainingPaid} paid
          places and {money(witness.expenseCents)} in costs. The team proposes{" "}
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

const flagshipPlan = check(flagship.input as Input);
const resolvedPlan = check({
  ...caseInput,
  data: { ...caseInput.data, paidConfirmed: 0, paidQuotedCents: 0 },
});
const languageResults =
  "https://github.com/danielbao11/IntentForge/blob/5e68db583fd28d18ff54216f3033a81c822ffc72/eval/source-intent-300/RESULTS.md";

const stages = [
  {
    label: "Human request",
    artifact: "More access",
    heading: "“Could we make the workshop more accessible?”",
    detail:
      "The organizer asks Maya how many places she wants to reserve. Maya specifies twelve free places and keeps capacity at forty. The revised request links back to her first wording, the clarification thread and the cited access note.",
    action: "Read Maya’s thread",
    path: "/tour?view=requests#clarification",
    sourceLabel: "Attributed requests and comments",
    file: "server/model.ts#L341-L397",
  },
  {
    label: "Structured proposal",
    artifact: `Free places ${flagshipPlan.base.freePlaces} → ${flagshipPlan.spec.freePlaces}`,
    heading: "One setting changes. The source travels with it.",
    detail:
      "Maya’s prepared proposal sets the free-place count to twelve. For a new language request, the interpreter receives selected source passages and current decisions. It can suggest a bounded edit, ask for clarification or report a limit. The server validates the operation, schema and quotation before saving a draft.",
    action: "Inspect Maya’s proposed edit",
    path: "/tour?view=requests",
    sourceLabel: "Interpretation and validation",
    file: "server/ai.ts#L175-L325",
  },
  {
    label: "Consistency check",
    artifact: projectedBalance(flagshipPlan.witness.balanceCents),
    heading: "Different fields can break one agreement.",
    detail: `Maya changes access. Leo changes costs. Each request leaves ${projectedBalance(flagshipPlan.individual[0].balanceCents)} on its own. Together, ticket sales reach ${money(flagshipPlan.witness.revenueCents)} against ${money(flagshipPlan.witness.expenseCents)} in costs. The checker composes typed edits, evaluates the team’s funding rule and emits a replayable explanation with its inputs.`,
    action: "Compare the two requests",
    path: "/tour?view=comparison",
    sourceLabel: "Checker and portable evidence",
    file: "packages/semantic-engine/index.ts#L389-L464",
  },
  {
    label: "Exact approval",
    artifact: `${money(flagshipPlan.spec.priceCents)} → ${money(resolvedPlan.spec.priceCents)} ticket`,
    heading: "The organizer chooses the tradeoff.",
    detail: `One option keeps both requests and raises future tickets to ${money(resolvedPlan.spec.priceCents)}, leaving ${projectedBalance(resolvedPlan.witness.balanceCents)} before anyone books at the old price. Approval identifies the exact edits and price decision, plus the rules, sources, bookings and calculation reviewed. The room checks both identities again before applying.`,
    action: "Compare the three tradeoffs",
    path: "/tour?view=options",
    sourceLabel: "Approval and stale-evidence checks",
    file: "server/commands.ts#L633-L715",
  },
  {
    label: "Application update",
    artifact: `New tickets at ${money(resolvedPlan.spec.priceCents)}`,
    heading: "The working app adopts the approved price.",
    detail:
      "The owner’s permission is checked on the server. One SQLite transaction saves the app, decision and event in the room. Each earlier booking keeps its quote. WebSocket notices tell other sessions to fetch ordered events. Retrying an interrupted write with the same key and payload returns its recorded result.",
    action: "Run a two-session review",
    path: "/collaboration",
    sourceLabel: "Room transaction and retry handling",
    file: "server/http.ts#L568-L662",
  },
];

function RequestTrace() {
  const detail = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(() => {
    const step = new URLSearchParams(location.search).get("step");
    if (step === "approval") return "Exact approval";
    if (step === "update") return "Application update";
    return "Consistency check";
  });
  useEffect(() => {
    if (location.hash !== "#trace-detail") return;
    detail.current?.focus({ preventScroll: true });
    detail.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, []);
  return (
    <section
      id="architecture"
      className="request-trace"
      aria-labelledby="path-title"
    >
      <header>
        <h2 id="path-title">Follow Maya’s request</h2>
        <p>
          This worked example follows Maya’s prepared request through the option
          that raises new tickets to {money(resolvedPlan.spec.priceCents)}.
          Choose a step to inspect it.
        </p>
      </header>
      <ol className="trace-stages" aria-label="Request through the system">
        {stages.map((step) => (
          <li key={step.label}>
            <button
              type="button"
              aria-pressed={selected === step.label}
              aria-controls="trace-detail"
              onClick={() => setSelected(step.label)}
            >
              <span className="trace-label">{step.label}</span>
              <strong>{step.artifact}</strong>
            </button>
            {selected === step.label && (
              <div
                className="trace-detail"
                id="trace-detail"
                ref={detail}
                tabIndex={-1}
                role="region"
                aria-labelledby="trace-step-heading"
              >
                <div className="trace-explanation">
                  <h3 id="trace-step-heading">{step.heading}</h3>
                  <p>{step.detail}</p>
                </div>
                <div className="trace-links">
                  <a href={step.path}>{step.action}</a>
                  {step.label === "Structured proposal" && (
                    <a href="#language-study">See a recorded model response</a>
                  )}
                  <a href={source + step.file}>{step.sourceLabel} ↗</a>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Evidence() {
  const blocked = "Violations blocked";
  const accepted = "Valid pairs accepted";
  return (
    <section
      id="evidence"
      className="engineering-evidence"
      aria-labelledby="evidence-title"
    >
      <div className="evidence-intro">
        <h2 id="evidence-title">What the checker caught</h2>
        <p>
          Of 506 synthetic workshop cases, 138 pairs changed different settings
          and passed individually. An independent calculation judged the
          combined outcome.
        </p>
        <a href={source + "eval/experiment/REPORT.md"}>
          Methods and exclusions
        </a>
        <a href="/evaluation.pdf">Evaluation report (PDF)</a>
      </div>
      <div>
        <table>
          <caption className="trace-sr">
            Outcome on 138 eligible synthetic change pairs
          </caption>
          <thead>
            <tr>
              <th scope="col">Checks applied</th>
              <th scope="col">{blocked}</th>
              <th scope="col">{accepted}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Structural safeguards</th>
              <td data-measure={blocked}>0 / 65</td>
              <td data-measure={accepted}>73 / 73</td>
            </tr>
            <tr>
              <th scope="row">Plus the team’s rule</th>
              <td data-measure={blocked}>65 / 65</td>
              <td data-measure={accepted}>73 / 73</td>
            </tr>
          </tbody>
        </table>
        <p className="evidence-stale">
          In a separate SQLite test,{" "}
          <strong>8 of 8 obsolete approvals were rejected</strong> after paid
          bookings changed the evidence.{" "}
          <a href={source + "eval/results/approval-systems-2026-12-06.json"}>
            Inspect the outcomes
          </a>
        </p>
      </div>
    </section>
  );
}

export default function UnderTheHood() {
  const scope = workspaceScope(location.search);
  return (
    <div className="first-use">
      <a className="skip" href="#engineering">
        Skip to engineering overview
      </a>
      <FirstUseHeader workspaceHref={workspaceUrl(scope)} />
      <main className="engineering-review" id="engineering">
        <header className="engineering-intro">
          <p>Under the hood</p>
          <h1>What makes an approval safe?</h1>
          <div>
            AI can suggest what a teammate meant. Software checks what must stay
            true. The organizer decides which tradeoff the team can live with.
          </div>
        </header>
        <RequestTrace />
        <Evidence />
        <section
          id="language-study"
          className="engineering-language"
          aria-labelledby="language-title"
        >
          <h2 id="language-title">How well does AI read a new request?</h2>
          <p>
            In one local-model study, the released interpreter produced the
            exact edit with the correct source for{" "}
            <strong>11 of 180 valid requests</strong>. A contributor can also
            specify an edit directly and review it before approval.
          </p>
          <div>
            <a href={workspaceUrl(scope, "language")}>
              Try interpreting a request
            </a>
            <a href={languageResults}>Language study and misses</a>
            <a href="/form-evolution">Try a structured form change</a>
          </div>
          <details className="engineering-process">
            <summary>Inspect one experience-menu request</summary>
            <blockquote>
              “Please add the optional experience menu from the brief to the
              form.”
            </blockquote>
            <p>
              In the December 6 hosted study, Llama 3.3 proposed an optional
              dropdown with Beginner, Some experience and Advanced. It cited the
              brief that supplied those choices. Given the request alone, the
              model returned an invalid dropdown.
            </p>
            <a
              href={
                source +
                "eval/results/hosted-language-2026-12-06-completion.ndjson#L1-L2"
              }
            >
              Inspect both recorded replies
            </a>
            <p>
              A December 9 UTC recheck on the released interpreter, version
              18.1, used that wording and the same choices in a fresh room. The
              model replied once. Its edit lacked the required structure, so
              validation stopped the proposal and the registration form stayed
              unchanged.
            </p>
            <a
              href={source + "docs/evidence/experience-menu-18-1-recheck.json"}
            >
              Inspect the recheck and saved form state
            </a>
          </details>
        </section>
        <BookingsCalculation />
        <div className="engineering-notes">
          <section id="collaboration" aria-labelledby="collaboration-title">
            <h2 id="collaboration-title">Two sessions, one room</h2>
            <p>
              Watch another session make real bookings during a review. To
              collaborate yourself, create an editor invitation and open it in a
              separate browser profile or private window.
            </p>
            <a href="/collaboration">Run the two-session example</a>
            <a href={workspaceUrl(scope, "share")}>Open sharing controls</a>
            <a href="/workspace?from=tour&inspect=price">
              Inspect the guided room’s ticket-price history
            </a>
            <a href={source + "worker/index.ts#L209-L347"}>
              Room and WebSocket implementation
            </a>
          </section>
          <section aria-labelledby="process-title">
            <h2 id="process-title">How the prototype was built</h2>
            <p>
              Daniel Bao directed the product and constraints. AI assistance
              contributed substantially to the implementation, tests, evaluation
              and documentation.
            </p>
            <details className="engineering-process">
              <summary>One failure that changed the tests</summary>
              <p>
                The original test harness copied the submitted revision into the
                database. That made a genuinely newer stored revision impossible
                to test. Seeding the two independently exposed the gap. The
                regression checks the refusal and verifies that nothing was
                written.
              </p>
              <a href={source + "eval/experiment/harness-regression.md"}>
                Before and after
              </a>
            </details>
            <a href={source + "docs/ENGINEERING_LOG.md"}>Engineering log</a>
            <a href={source + "docs/ENGINEERING_NOTES.md#research-archive"}>
              Complete research archive
            </a>
          </section>
        </div>
        <footer className="engineering-replay">
          <div>
            <h2>Replay the four-booking case</h2>
            <p>
              Run the recorded inputs through the checker from a checkout with
              Node 24. No credentials are needed.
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
