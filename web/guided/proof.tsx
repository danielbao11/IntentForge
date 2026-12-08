import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  check,
  defaultSpec,
  initialRules,
  portable,
  type Input,
  type Proposal,
} from "../../packages/semantic-engine/index.ts";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "./proof.css";

const dollars = (c: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: c % 100 === 0 ? 0 : 2,
  }).format(c / 100);
const signed = (c: number) =>
  (c < 0 ? "−" : c > 0 ? "+" : "") + dollars(Math.abs(c));
function proposal(
  id: string,
  target: "freePlaces" | "expenseCents" | "priceCents",
  value: number,
): Proposal {
  return {
    id,
    baseHead: 1,
    sourceIds: [id],
    ops: [{ op: "set", target, value }],
  };
}
function Proof() {
  const [free, setFree] = useState("12");
  const [expense, setExpense] = useState("750");
  const [price, setPrice] = useState("27");
  const [bookings, setBookings] = useState("0");
  const [tab, setTab] = useState<"requests" | "price">("requests");
  const [notice, setNotice] = useState("");
  const count = Number(bookings);
  const spec = defaultSpec();
  const input: Input = {
    head: 1,
    spec,
    rules: initialRules(),
    data: {
      dataVersion: count,
      paidConfirmed: count,
      freeConfirmed: 0,
      paidQuotedCents: count * 2500,
    },
    sourceVersions: { brief: 1, maya: 1, leo: 1, organizer: 1 },
    proposals: [
      proposal("maya", "freePlaces", Number(free)),
      proposal("leo", "expenseCents", Math.round(Number(expense) * 100)),
    ],
  };
  const newPrice = Math.round(Number(price) * 100);
  if (tab === "price" && newPrice !== spec.priceCents) {
    input.proposals.push(proposal("organizer", "priceCents", newPrice));
    input.decision = {
      ruleId: "ticket-price",
      fromVersion: 1,
      valueCents: newPrice,
      rationale:
        "Preview a revised price to cover the requested access allocation and expense.",
    };
  }
  let result: ReturnType<typeof check> | undefined;
  let error = "";
  try {
    const moneyInput = /^\d+(\.\d{1,2})?$/;
    if (
      ![free, bookings].every((s) => /^\d+$/.test(s)) ||
      !moneyInput.test(expense) ||
      (tab === "price" && !moneyInput.test(price))
    )
      throw Error(
        "Use whole seats and monetary amounts with up to two decimal places.",
      );
    result = check(input);
  } catch (e) {
    error = e instanceof Error ? e.message : "Review the entered amounts.";
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(portable(input), null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "workshop-counterexample.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Counterexample exported.");
  }
  const w = result?.witness;
  return (
    <>
      <header>
        <strong>IntentForge</strong>
        <span>Workshop proof sheet</span>
        <a href="/workspace">Open shared workshop ↗</a>
      </header>
      <main>
        <p className="overline">Static guided example · Fictional workshop</p>
        <h1>What changes when the requests meet?</h1>
        <p className="intro">
          Maya wants more free places. Leo has a revised expense. Check each
          request against the same workshop brief, then combine them.
        </p>
        <div className="spread">
          <section aria-labelledby="inputs">
            <h2 id="inputs">The requests</h2>
            <p className="brief">
              <b>Accepted brief</b>
              <br />
              40 places, 8 free, $25 paid tickets and $650 in costs.
              Full-capacity revenue must cover the expense.
            </p>
            <label>
              Maya · Requested free places
              <input
                type="number"
                min="0"
                max="40"
                value={free}
                onChange={(e) => setFree(e.target.value)}
              />
            </label>
            <label>
              Leo · Planned expense ($)
              <input
                type="number"
                min="0"
                step=".01"
                value={expense}
                onChange={(e) => setExpense(e.target.value)}
              />
            </label>
            <fieldset>
              <legend>Review a candidate</legend>
              <label>
                <input
                  type="radio"
                  checked={tab === "requests"}
                  onChange={() => setTab("requests")}
                />{" "}
                Combine both requests
              </label>
              <label>
                <input
                  type="radio"
                  checked={tab === "price"}
                  onChange={() => setTab("price")}
                />{" "}
                Preview a replacement price
              </label>
            </fieldset>
            {tab === "price" && (
              <label>
                Organizer · Future paid ticket ($)
                <input
                  type="number"
                  min="0"
                  step=".01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </label>
            )}
            <label>
              Paid places already quoted at $25
              <input
                type="number"
                min="0"
                max="32"
                value={bookings}
                onChange={(e) => setBookings(e.target.value)}
              />
            </label>
            <p className="fine">
              Edits here run entirely in this browser. Open the shared workshop
              to register attendees or approve a decision.
            </p>
          </section>
          <section aria-labelledby="witness">
            <h2 id="witness">Full-capacity witness</h2>
            {!result || !w ? (
              <p role="alert">{error}</p>
            ) : (
              <>
                <div
                  className={"verdict " + (w.ok ? "covered" : "gap")}
                  aria-live="polite"
                >
                  <span>{w.ok ? "Cost covered" : "Cost coverage fails"}</span>
                  <strong>{signed(w.balanceCents)}</strong>
                  <span>Projected balance at full capacity</span>
                </div>
                <dl>
                  {[
                    ["Original plan", result.base.balanceCents],
                    [
                      "Maya alone",
                      result.individual.find((r) => r.proposalId === "maya")!
                        .balanceCents,
                    ],
                    [
                      "Leo alone",
                      result.individual.find((r) => r.proposalId === "leo")!
                        .balanceCents,
                    ],
                  ].map(([name, v]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{signed(Number(v))}</dd>
                    </div>
                  ))}
                </dl>
                <h3>Where the balance comes from</h3>
                <dl>
                  <div>
                    <dt>{w.paidConfirmed} existing paid quotes</dt>
                    <dd>{dollars(w.paidQuotedCents)}</dd>
                  </div>
                  <div>
                    <dt>
                      {w.remainingPaid} remaining × {dollars(w.priceCents)}
                    </dt>
                    <dd>{dollars(w.revenueCents - w.paidQuotedCents)}</dd>
                  </div>
                  <div>
                    <dt>Planned expense</dt>
                    <dd>−{dollars(w.expenseCents)}</dd>
                  </div>
                </dl>
                <p className="fine">{w.assumptions}</p>
                <button onClick={download}>Export replayable witness</button>
                <p role="status">{notice}</p>
              </>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
createRoot(document.getElementById("proof")!).render(<Proof />);
