import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { ProjectNav } from "../src/ProjectNav";
import {
  check,
  caps,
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

import { money as dollars, projectedBalance } from "../src/types";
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
  const paidLimit = Math.max(
    0,
    spec.capacity - Math.max(spec.freePlaces, Number(free)),
  );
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
  let invalidField = "";
  const unsignedMoney = /^\d+(\.\d{1,2})?$/;
  if (!/^\d+$/.test(free) || Number(free) > spec.capacity) {
    invalidField = "free";
    error =
      "Enter a whole number of free places from 0 to " + spec.capacity + ".";
  } else if (
    !unsignedMoney.test(expense) ||
    Math.round(Number(expense) * 100) > caps.expenseCents
  ) {
    invalidField = "expense";
    error =
      "Enter a cost from $0 to " +
      dollars(caps.expenseCents) +
      ", using at most two decimal places.";
  } else if (
    tab === "price" &&
    (!unsignedMoney.test(price) || newPrice > caps.priceCents)
  ) {
    invalidField = "price";
    error =
      "Enter a ticket price from $0 to " +
      dollars(caps.priceCents) +
      ", using at most two decimal places.";
  } else {
    if (!/^\d+$/.test(bookings) || count > paidLimit) {
      invalidField = "bookings";
      error =
        "Enter 0 to " +
        paidLimit +
        " earlier paid bookings so they fit both the original and proposed plans.";
    }
  }
  try {
    if (!error) result = check(input);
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
    setNotice("Calculation downloaded.");
  }
  const w = result?.witness;
  const fieldError = (field: string) =>
    invalidField === field
      ? {
          "aria-invalid": true as const,
          "aria-describedby": "calculation-error",
        }
      : {};
  const fieldMessage = (field: string) =>
    invalidField === field && (
      <span className="input-error" id="calculation-error" role="alert">
        {error}
      </span>
    );
  return (
    <>
      <header>
        <a className="calculator-brand" href="/">
          IntentForge
        </a>
        <span>Budget calculator</span>
        <ProjectNav />
      </header>
      <main>
        <h1>Will the changes still cover costs?</h1>
        <p className="intro">
          Maya wants more free places. Leo has a higher bill. Change their
          requests to see what happens if every seat fills. These are estimates
          of ticket sales, not payments received.
        </p>
        <div className="spread">
          <section aria-labelledby="inputs">
            <h2 id="inputs" tabIndex={-1}>
              The requests
            </h2>
            <p className="brief">
              <b>The team’s starting agreement</b>
              <br />
              {spec.capacity} places, {spec.freePlaces} free,{" "}
              {dollars(spec.priceCents)} paid tickets and{" "}
              {dollars(spec.expenseCents)} in costs. Ticket sales must cover
              costs if every place fills.
            </p>
            <label>
              Maya · Requested free places
              <input
                type="number"
                min="0"
                max={spec.capacity}
                {...fieldError("free")}
                value={free}
                onChange={(e) => setFree(e.target.value)}
              />
            </label>
            {fieldMessage("free")}
            <label>
              Leo · Planned expense ($)
              <input
                type="number"
                min="0"
                step=".01"
                max={caps.expenseCents / 100}
                {...fieldError("expense")}
                value={expense}
                onChange={(e) => setExpense(e.target.value)}
              />
            </label>
            {fieldMessage("expense")}
            <fieldset>
              <legend>What would you like to compare?</legend>
              <label>
                <input
                  type="radio"
                  name="comparison"
                  checked={tab === "requests"}
                  onChange={() => setTab("requests")}
                />{" "}
                Combine both requests
              </label>
              <label>
                <input
                  type="radio"
                  name="comparison"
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
                  max={caps.priceCents / 100}
                  {...fieldError("price")}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </label>
            )}
            {fieldMessage("price")}
            <label>
              Paid places already booked at $25
              <input
                type="number"
                min="0"
                max={paidLimit}
                {...fieldError("bookings")}
                value={bookings}
                onChange={(e) => setBookings(e.target.value)}
              />
            </label>
            {fieldMessage("bookings")}
            <p className="fine">
              Edits here run entirely in this browser. Open the shared workshop
              to register attendees or approve a decision.
            </p>
            {w && (
              <a
                className="calculator-jump"
                href={new URL("#witness", location.href).href}
              >
                See estimated result
              </a>
            )}
          </section>
          <section aria-labelledby="witness">
            <h2 id="witness" tabIndex={-1}>
              Estimated result
            </h2>
            {!result || !w ? (
              invalidField ? (
                <p>Correct the highlighted field to see the estimate.</p>
              ) : (
                <p role="alert">{error}</p>
              )
            ) : (
              <>
                <div
                  className={"verdict " + (w.ok ? "covered" : "gap")}
                  aria-live="polite"
                >
                  <span>
                    {tab === "requests"
                      ? "Both requests together"
                      : "Both requests at your chosen price"}
                  </span>
                  <strong>{projectedBalance(w.balanceCents)}</strong>
                  <span>If every place fills</span>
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
                      <dd>{projectedBalance(Number(v))}</dd>
                    </div>
                  ))}
                </dl>
                <h3>Where the balance comes from</h3>
                <dl>
                  <div>
                    <dt>{w.paidConfirmed} earlier paid bookings</dt>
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
                <button onClick={download}>Download calculation (JSON)</button>
                <p role="status">{notice}</p>
              </>
            )}
            <a
              className="calculator-jump"
              href={new URL("#inputs", location.href).href}
            >
              Back to the requests
            </a>
          </section>
        </div>
      </main>
    </>
  );
}
createRoot(document.getElementById("proof")!).render(<Proof />);
