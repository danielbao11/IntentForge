import { useEffect, useState } from "react";
import type { Alternative, Room, Review, Selection } from "./types";
import { projectedBalance, canPreview, money, plan, shortTitle } from "./types";
import { Icon, Status } from "./ui";
import "./proof-review.css";
type Props = {
  room: Room;
  review: Review | null;
  stale: boolean;
  busy: boolean;
  preview: (payload: Selection) => Promise<void>;
  approve: () => Promise<void>;
  apply: () => Promise<void>;
  showBudgetSource: () => void;
  thread: (id: string) => void;
  evidence: () => void;
  history: () => void;
  clear: () => void;
};
const altKeys = {
  freePlaces: "free",
  expenseCents: "expense",
  priceCents: "price",
} as const;
export function ReviewPane({
  room,
  review,
  stale,
  busy,
  preview,
  approve,
  apply,
  showBudgetSource,
  thread,
  evidence,
  history,
  clear,
}: Props) {
  const [rationale, setRationale] = useState("");
  const [editRationale, setEditRationale] = useState(false);
  const previewHash = review?.result.candidateHash;
  useEffect(() => {
    setRationale(review?.selection.rationale || "");
    setEditRationale(false);
  }, [previewHash, review?.selection.rationale]);
  const check = review?.result,
    w = check?.witness;
  const spec = check?.spec || room.spec,
    numbers = w || plan(spec, room.registrations);
  const bal = numbers.balanceCents;
  const tone = stale ? "warn" : check && !check.ok ? "bad" : "good";
  const alternative = review?.selection.alternative;
  const priorPrice =
    room.revisions.find((r) => r.head === check?.baseHead)?.rules.price ??
    room.rules.price;
  const paidDecisionDiff = spec.priceCents !== priorPrice.valueCents;
  const requiresRationale = !!alternative || paidDecisionDiff;
  const graded = review && !stale;
  const amount = money(Math.abs(bal));
  const altPreview = (a: Alternative, value: number) =>
    preview({
      proposalIds: review!.selection.proposalIds,
      alternative: a,
      alternativeValue: value,
    });
  const branch = review?.selection.proposalIds || [];
  const contributors = room.proposals.filter((p) => branch.includes(p.id));
  const canRecheck =
    check &&
    check.baseHead === room.head &&
    contributors.length === branch.length &&
    contributors.every((p) => canPreview(p, room));
  const ops = contributors.flatMap((p) => p.ops);
  const formOnly =
    !alternative &&
    contributors.every((p) => p.restoreHead === undefined) &&
    ops.length === 1 &&
    ops[0].op === "addField"
      ? ops[0].field
      : null;
  const restoring = branch.some(
    (id) => room.proposals.find((p) => p.id === id)?.restoreHead !== undefined,
  );
  // Each resolution replaces one term. A second resolution of a different term
  // would silently discard the first one, so return to the original bundle first.
  const offers = restoring
    ? []
    : (check?.alternatives || []).filter(
        (option) => !alternative || altKeys[option.target] === alternative,
      );
  const needsPriceDecision = check?.witness.checks.some(
    (c) => c.id === priorPrice.id && !c.ok,
  );
  const compareContributors =
    contributors.length > 1 && !alternative && !restoring && !stale;
  const sourceRows = contributors.length > 0 && (
    <section className="proof-contributors">
      <h3>
        {contributors.length > 1 ? "If applied separately" : "Original request"}
      </h3>
      {contributors.map((p) => {
        const evaluation = check?.individual.find((i) => i.proposalId === p.id);
        return (
          <button className="proof-row" key={p.id} onClick={() => thread(p.id)}>
            <span className="proof-attribution">
              <strong>
                {p.author.name}
                {contributors.length > 1 ? " alone" : ""}
              </strong>
              <small>{shortTitle(p)}</small>
              {evaluation && !evaluation.ok && (
                <small className="negative">Decision required</small>
              )}
            </span>
            {contributors.length > 1 && evaluation && (
              <b
                className={
                  evaluation.balanceCents >= 0 ? "positive" : "negative"
                }
              >
                {projectedBalance(evaluation.balanceCents)}
              </b>
            )}
            <Icon name="chev" size={14} />
          </button>
        );
      })}
    </section>
  );
  const financialProof = (
    <>
      <dl
        className="proof-equation"
        aria-label="Revenue and cost at full capacity"
      >
        <div className="proof-allocation">
          <dt>
            {spec.capacity} total − {spec.freePlaces} free
          </dt>
          <dd>{spec.capacity - spec.freePlaces} paid</dd>
        </div>
        {numbers.paidConfirmed > 0 && (
          <div>
            <dt>Existing quotes · {numbers.paidConfirmed} paid</dt>
            <dd>{money(numbers.paidQuotedCents)}</dd>
          </div>
        )}
        <div>
          <dt>
            {numbers.remainingPaid}{" "}
            {numbers.paidConfirmed ? "remaining" : "paid"}{" "}
            {numbers.remainingPaid === 1 ? "place" : "places"} ×{" "}
            {money(numbers.priceCents)}
          </dt>
          <dd>{money(numbers.revenueCents - numbers.paidQuotedCents)}</dd>
        </div>
        {numbers.paidConfirmed > 0 && (
          <div className="proof-revenue">
            <dt>Total ticket revenue</dt>
            <dd>{money(numbers.revenueCents)}</dd>
          </div>
        )}
        <div>
          <dt>Planned cost</dt>
          <dd>−{money(numbers.expenseCents)}</dd>
        </div>
      </dl>
      <details className="proof-assumptions">
        <summary>What this estimate assumes</summary>
        <p>
          This is a projection, not money collected. It assumes every remaining
          paid place sells at the listed price. Existing tickets keep their
          original prices. Fees, refunds, donations and taxes are excluded.
        </p>
      </details>
      <section className="proof-rule">
        <div className="proof-rule-copy">
          <h3>The team’s agreement</h3>
          <button className="link" onClick={showBudgetSource}>
            Read agreement <Icon name="chev" size={12} />
          </button>
        </div>
        <p>
          At full capacity, ticket revenue must cover the planned workshop cost.
        </p>
      </section>
    </>
  );
  return (
    <section
      className="proof proof-sheet"
      data-review={
        stale ? "stale" : !review ? "current" : check?.ok ? "ready" : "conflict"
      }
      aria-label="Will tickets cover the cost?"
    >
      <div className="panel-heading">
        <Icon name="sliders" />
        <h2>{review ? "Change review" : "Will tickets cover the cost?"}</h2>
        {review && (
          <button
            className="icon-btn"
            title="Close change review"
            aria-label="Close change review"
            onClick={clear}
          >
            <Icon name="close" />
          </button>
        )}
      </div>
      <div className="proof-inner">
        {compareContributors && sourceRows}
        <div className="proof-verdict">
          <Status tone={tone}>
            {stale
              ? "Review out of date"
              : !review
                ? "Accepted plan"
                : !check?.ok
                  ? "Decision required"
                  : review.approvalId
                    ? "Approved · waiting to be applied"
                    : "Ready for review"}
          </Status>
          {stale && review && (
            <div className="warn-box proof-stale">
              <b>The workshop changed during review</b>
              <p>
                {check?.baseHead !== room.head
                  ? "Someone updated the app. Return to the requests to see which changes still need review."
                  : check.evidence.data.dataVersion !== room.dataVersion
                    ? "A registration changed after this estimate. Check again using the latest bookings and their original prices."
                    : "A request or source changed after this calculation. Review the current requests."}
              </p>
              {canRecheck ? (
                <button
                  className="btn secondary"
                  disabled={busy}
                  onClick={() => preview(review.selection)}
                >
                  Check again
                </button>
              ) : (
                <button className="btn secondary" onClick={clear}>
                  Dismiss outdated review
                </button>
              )}
            </div>
          )}
          <div className={"proof-outcome" + (formOnly ? " form-outcome" : "")}>
            {formOnly && (
              <>
                <p className="proof-caption">Proposed registration question</p>
                <h3 className="proof-field-title">{formOnly.label}</h3>
                <p className="proof-question-meta">
                  Optional dropdown · {formOnly.options.length} choices
                </p>
                <ul className="proof-field-options" aria-label="Answer choices">
                  {formOnly.options.map((option) => (
                    <li key={option}>{option}</li>
                  ))}
                </ul>
              </>
            )}
            <p className="proof-caption">
              {stale
                ? "Earlier full-capacity estimate"
                : review && branch.length > 1
                  ? alternative
                    ? "With your choice, if every place fills"
                    : "Together, if every place fills"
                  : "Estimate if every place fills"}
            </p>
            <h3 className={"proof-total " + (bal < 0 ? "negative" : "")}>
              {bal === 0 ? (
                "Break even"
              ) : (
                <>
                  {amount} <span>{bal < 0 ? "short" : "to spare"}</span>
                </>
              )}
            </h3>
          </div>
          {check && !formOnly && !stale && (
            <p className="fine">
              Original plan · {projectedBalance(check.base.balanceCents)}
            </p>
          )}
        </div>
        {stale ? (
          <details className="proof-finance">
            <summary>Inspect the earlier calculation</summary>
            {financialProof}
            {sourceRows}
          </details>
        ) : formOnly && check?.ok ? (
          <details className="proof-finance">
            <summary>Inspect budget calculation</summary>
            {financialProof}
          </details>
        ) : (
          financialProof
        )}
        {!stale && !compareContributors && !check?.ok && sourceRows}
        {graded && !check?.ok && (
          <section className="proof-options">
            <div className="proof-choice-title">
              <h3>Choose a change to review</h3>
              {offers.length > 0 && <small>Balance</small>}
            </div>
            <div className="proof-choices">
              {offers.map((a) => {
                const label =
                  a.target === "priceCents"
                    ? "Set ticket to " + money(a.value)
                    : a.target === "expenseCents"
                      ? "Set cost to " + money(a.value)
                      : "Reserve " + a.value + " free places";
                return (
                  <button
                    className="proof-row"
                    key={a.target}
                    disabled={busy}
                    aria-label={
                      label +
                      " " +
                      projectedBalance(a.balanceCents) +
                      " at capacity"
                    }
                    onClick={() => altPreview(altKeys[a.target], a.value)}
                  >
                    <strong>{label}</strong>
                    <b>{projectedBalance(a.balanceCents)}</b>
                    <Icon name="chev" size={14} />
                  </button>
                );
              })}
            </div>
            {needsPriceDecision && !review.selection.replacePrice && (
              <div className="proof-price-decision">
                <p>
                  The current paid ticket price is{" "}
                  {money(priorPrice.valueCents)}. This request would change it
                  to {money(spec.priceCents)}.
                </p>
                <button
                  className="btn secondary"
                  disabled={busy}
                  onClick={() =>
                    preview({ ...review.selection, replacePrice: true })
                  }
                >
                  Review the new ticket price
                </button>
              </div>
            )}
            {!offers.length && !needsPriceDecision && (
              <p className="fine">
                Revise the request or propose different terms.
              </p>
            )}
          </section>
        )}
        {graded && check?.ok && (
          <section className="proof-signoff">
            <h3>
              {review.approvalId
                ? "Apply approved revision"
                : requiresRationale
                  ? "Record the decision"
                  : "Accept this change"}
            </h3>
            {paidDecisionDiff && (
              <p>
                Replace the {money(priorPrice.valueCents)} ticket decision with{" "}
                <b>{money(spec.priceCents)}</b>. Existing quotes stay with their
                records.
              </p>
            )}
            {alternative === "free" && (
              <p>
                The updated workshop would offer {spec.freePlaces} free places.
              </p>
            )}
            {alternative === "expense" && (
              <p>
                This replaces the submitted cost with {money(spec.expenseCents)}
                .
              </p>
            )}
            {room.actor.role !== "owner" ? (
              <p className="fine">An organizer must apply these changes.</p>
            ) : requiresRationale &&
              (!review.selection.rationale || editRationale) ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void preview({
                    ...review.selection,
                    rationale: rationale.trim(),
                  });
                }}
              >
                <label className="field">
                  Reason for the decision
                  <textarea
                    rows={2}
                    maxLength={500}
                    minLength={3}
                    required
                    value={rationale}
                    placeholder="Why is the team choosing these terms?"
                    onChange={(e) => setRationale(e.target.value)}
                  />
                </label>
                <button
                  className="btn primary"
                  disabled={busy || rationale.trim().length < 3}
                >
                  Review updated terms <Icon name="arrow" />
                </button>
              </form>
            ) : (
              <>
                {review.selection.rationale && (
                  <p className="rationale">
                    “{review.selection.rationale}”{" "}
                    <button
                      className="link"
                      onClick={() => setEditRationale(true)}
                    >
                      Edit
                    </button>
                  </p>
                )}
                <button
                  className="btn primary block"
                  disabled={busy}
                  onClick={review.approvalId ? apply : approve}
                >
                  {review.approvalId || !requiresRationale
                    ? "Apply these changes"
                    : "Approve these terms"}
                  <Icon name="check" />
                </button>
              </>
            )}
          </section>
        )}
        {!stale && !compareContributors && check?.ok && sourceRows}
        <footer className="proof-foot">
          {graded && alternative && !review.approvalId && (
            <button
              className="link"
              disabled={busy}
              onClick={() => preview({ proposalIds: branch })}
            >
              Compare the original requests
            </button>
          )}
          {check ? (
            <button className="link" onClick={evidence}>
              <Icon name="page" size={14} /> How this was checked
            </button>
          ) : (
            <button className="link" onClick={history}>
              <Icon name="history" size={14} /> Decision history
            </button>
          )}
        </footer>
      </div>
    </section>
  );
}
