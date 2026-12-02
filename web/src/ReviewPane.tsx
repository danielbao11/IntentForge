import { useEffect, useState } from "react";
import type { Alternative, Room, Review, Selection } from "./types";
import { balance, money, plan, shortTitle } from "./types";
import { Icon, Status } from "./ui";
type Props = {
  room: Room;
  review: Review | null;
  stale: boolean;
  busy: boolean;
  preview: (payload: Selection) => Promise<void>;
  approve: () => Promise<void>;
  apply: () => Promise<void>;
  showSource: (id: string) => void;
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
  showSource,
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
  const paidDecisionDiff = spec.priceCents !== room.rules.price.valueCents;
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
    (c) => c.id === room.rules.price.id && !c.ok,
  );
  return (
    <section className="proof" aria-label="Planning proof">
      <div className="panel-heading">
        <Icon name="sliders" />
        <h2>{review ? "Change review" : "Planning proof"}</h2>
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
        <Status tone={tone}>
          {stale
            ? "Review out of date"
            : !review
              ? "Accepted plan"
              : !check?.ok
                ? "Decision required"
                : review.approvalId
                  ? "Approved candidate"
                  : "Ready for review"}
        </Status>
        <h3 className={"proof-total " + (bal < 0 ? "negative" : "")}>
          {amount}
          <span>{bal < 0 ? "gap" : bal === 0 ? "balance" : "surplus"}</span>
        </h3>
        <p className="at-capacity">
          {review && branch.length > 1
            ? "Combined plan at full capacity"
            : "At full capacity"}
        </p>
        {stale && (
          <div className="warn-box">
            <b>Evidence has changed</b>
            <p>
              Another registration or revision changed the inputs to this
              review.
            </p>
            <button
              className="btn secondary"
              disabled={busy}
              onClick={() => preview(review!.selection)}
            >
              Recheck candidate
            </button>
          </div>
        )}
        <dl className="calculation">
          {numbers.paidConfirmed > 0 && (
            <div>
              <dt>Existing paid quotes ({numbers.paidConfirmed})</dt>
              <dd>{money(numbers.paidQuotedCents)}</dd>
            </div>
          )}
          <div>
            <dt>
              {numbers.paidConfirmed ? "Remaining paid places" : "Paid places"}
            </dt>
            <dd>{numbers.remainingPaid}</dd>
          </div>
          <div>
            <dt>Ticket quote</dt>
            <dd>× {money(spec.priceCents)}</dd>
          </div>
          <div>
            <dt>Modeled revenue</dt>
            <dd>{money(numbers.revenueCents)}</dd>
          </div>
          <div>
            <dt>Planned cost</dt>
            <dd>− {money(spec.expenseCents)}</dd>
          </div>
          <div className="sum">
            <dt>Balance</dt>
            <dd className={bal < 0 ? "negative" : "positive"}>
              {balance(bal)}
            </dd>
          </div>
        </dl>
        <p className="fine">
          Assumes every paid place sells. Excludes fees, refunds, donations and
          taxes.
        </p>
        {review && branch.length > 1 && (
          <section className="proof-section">
            <h3>Checked separately</h3>
            {check!.individual
              .filter((i) => room.proposals.some((p) => p.id === i.proposalId))
              .map((i) => {
                const p = room.proposals.find((p) => p.id === i.proposalId);
                return (
                  <button
                    key={i.proposalId}
                    className="ledger-link"
                    onClick={() => thread(i.proposalId)}
                  >
                    <span>{p?.author.name || "Contributor"} alone</span>
                    <b
                      className={i.balanceCents >= 0 ? "positive" : "negative"}
                    >
                      {balance(i.balanceCents)}
                    </b>
                  </button>
                );
              })}
          </section>
        )}
        {graded && !check?.ok && (
          <section className="proof-section">
            <h3>Review an alternative</h3>
            <div className="alternatives">
              {offers.map((a) => (
                <button
                  key={a.target}
                  disabled={busy}
                  onClick={() => altPreview(altKeys[a.target], a.value)}
                >
                  <span>
                    <strong>
                      {a.target === "priceCents"
                        ? "Set ticket to " + money(a.value)
                        : a.target === "expenseCents"
                          ? "Set cost to " + money(a.value)
                          : "Reserve " + a.value + " free places"}
                    </strong>
                    <small>{balance(a.balanceCents)} at capacity</small>
                  </span>
                  <Icon name="chev" />
                </button>
              ))}
            </div>
            {needsPriceDecision && !review.selection.replacePrice && (
              <button
                className="btn secondary"
                onClick={() =>
                  preview({ ...review.selection, replacePrice: true })
                }
              >
                Review ticket decision replacement
              </button>
            )}
            {alternative && (
              <button
                className="link"
                disabled={busy}
                onClick={() => preview({ proposalIds: branch })}
              >
                Compare the original requests
              </button>
            )}
            {!offers.length && !needsPriceDecision && (
              <p className="fine">
                Revise the request or propose different terms.
              </p>
            )}
          </section>
        )}
        {graded && check?.ok && (
          <section className="proof-section">
            <h3>
              {review.approvalId
                ? "Apply approved revision"
                : requiresRationale
                  ? "Record the decision"
                  : "Accept this change"}
            </h3>
            {paidDecisionDiff && (
              <p>
                Replace the {money(room.rules.price.valueCents)} ticket decision
                with <b>{money(spec.priceCents)}</b>. Existing quotes stay with
                their records.
              </p>
            )}
            {alternative === "free" && (
              <p>
                This replaces the requested free allocation with{" "}
                {spec.freePlaces} places.
              </p>
            )}
            {alternative === "expense" && (
              <p>
                This replaces the submitted cost with {money(spec.expenseCents)}
                .
              </p>
            )}
            {room.actor.role !== "owner" ? (
              <p className="fine">An organizer must accept this revision.</p>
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
                    ? "Accept revision"
                    : "Approve these terms"}
                  <Icon name="check" />
                </button>
              </>
            )}
          </section>
        )}
        <section className="proof-section rule">
          <h3>
            <Icon name="book" />
            Accepted rule
          </h3>
          <p>
            At full capacity, ticket revenue must cover the planned workshop
            cost.
          </p>
          <button
            className="link"
            onClick={() => showSource(room.rules.budget.sourceId)}
          >
            Read source <Icon name="chev" size={12} />
          </button>
        </section>
        {check && (
          <>
            <div className="proof-section">
              <h3>Source requests</h3>
              {branch.map((id) => {
                const p = room.proposals.find((p) => p.id === id);
                return (
                  p && (
                    <button
                      className="ledger-link"
                      key={id}
                      onClick={() => thread(id)}
                    >
                      <span>
                        {p.author.name} · {shortTitle(p)}
                      </span>
                      <Icon name="chev" />
                    </button>
                  )
                );
              })}
            </div>
            <button className="link" onClick={evidence}>
              <Icon name="page" />
              Inspect evidence
            </button>
          </>
        )}
        {!review && (
          <button className="link" onClick={history}>
            <Icon name="history" />
            Decision history
          </button>
        )}
      </div>
    </section>
  );
}
