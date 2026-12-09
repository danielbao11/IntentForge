import { useEffect, useRef, useState } from "react";
import { RoomStatus } from "./Introduction";
import { GuidedTour } from "./GuidedTour";
import { ProjectNav } from "./ProjectNav";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./style.css";
import { Workshop } from "./Workshop";
import { ReviewPane } from "./ReviewPane";
import { History, Knowledge, Propose, Share, Thread } from "./Dialogs";
import type { Send } from "./Dialogs";
import { Brand, Dialog, Icon, Notice, Status, download } from "./ui";
import type { Preview, Room, Rules, Selection, Review, Target } from "./types";
import {
  acceptedRuleSource,
  canPreview,
  sourcesChanged,
  projectedBalance,
  label,
  money,
  questionChanges,
  shortTitle,
  term,
} from "./types";
import { RoomError, useRoom } from "./room";
import { workspaceUrl, type RoomScope } from "./workspaceScope";
import "./workspace.css";
type Sheet = {
  kind:
    | "new"
    | "thread"
    | "source"
    | "history"
    | "share"
    | "evidence"
    | "room"
    | "all"
    | "lineage";
  id?: string;
  version?: number;
  reply?: string;
  priceRecovery?: boolean;
  interpret?: boolean;
} | null;
type Surface = "app" | "requests" | "review";

function workspaceEntry(room: Room): { sheet: Sheet; info?: string } {
  const target = new URLSearchParams(location.search).get("inspect");
  if (target === "share" || target === "history")
    return { sheet: { kind: target } };
  if (target === "price")
    return { sheet: { kind: "lineage", id: "priceCents" } };
  if (
    target === "clarification" &&
    room.proposals.some((p) => p.id === "maya-access")
  )
    return { sheet: { kind: "thread", id: "maya-access" } };
  if (target === "language") {
    if (room.actor.role === "viewer")
      return {
        sheet: null,
        info: "An editor or organizer can submit a request for interpretation.",
      };
    return { sheet: { kind: "new", interpret: true } };
  }
  if (target !== "field") return { sheet: null };
  if (room.spec.fields.some((field) => field.id === "experience"))
    return {
      sheet: null,
      info: "Experience level is already on the registration form.",
    };
  const proposed = room.proposals.find(
    (p) =>
      canPreview(p, room) &&
      p.ops.some((op) => op.op === "addField" && op.field.id === "experience"),
  );
  if (proposed) return { sheet: { kind: "thread", id: proposed.id } };
  if (room.actor.role === "viewer")
    return {
      sheet: null,
      info: "You have viewing access. An editor or organizer can propose a new registration question.",
    };
  return { sheet: { kind: "new" } };
}

type Props = {
  room: Room;
  post: Send;
  issue: Error | null;
  boot: (reset?: boolean, code?: string) => Promise<void>;
  refresh: () => Promise<unknown>;
};
function Workspace({ room, post, issue, boot, refresh }: Props) {
  const [entry] = useState(() => workspaceEntry(room));
  const [selected, setSelected] = useState<string[]>(() =>
    room.proposals
      .filter((p) => canPreview(p, room))
      .slice(0, 2)
      .map((p) => p.id),
  );
  const [review, setReview] = useState<Review | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [info, setInfo] = useState(entry.info ?? "");
  const [inspected, setInspected] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(entry.sheet),
    [surface, setSurface] = useState<Surface>("app"),
    [full, setFull] = useState(false),
    [tabletReview, setTabletReview] = useState(false);
  const [tablet, setTablet] = useState(
      () => matchMedia("(min-width:721px) and (max-width:1099px)").matches,
    ),
    [alone, setAlone] = useState<
      Record<string, { balanceCents: number; ok: boolean }>
    >({});
  const reviewFocus = useRef<HTMLDivElement>(null),
    pending = useRef(false);
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.has("inspect")) {
      url.searchParams.delete("inspect");
      history.replaceState(history.state, "", url);
    }
  }, []);
  const open = (s: Sheet) => {
    setSheet(s);
    setError("");
  };
  const active = room.proposals.filter(
    (p) => !["rejected", "superseded", "applied"].includes(p.status),
  );
  const filtered = selected.filter((id) =>
    active.some((p) => p.id === id && canPreview(p, room)),
  );
  const activeCount = active.length;
  const inspectedRequest = active.find(
    (p) => p.id === inspected && canPreview(p, room),
  );
  const comparisonLabel =
    filtered.length === 1
      ? "Preview 1 change"
      : "Compare " + filtered.length + " changes";
  const stale =
    !!review &&
    (room.head !== review.result.baseHead ||
      room.dataVersion !== review.result.evidence.data.dataVersion ||
      sourcesChanged(review.result.evidence.sourceVersions, room) ||
      review.selection.proposalIds.some(
        (id) => room.proposals.find((p) => p.id === id)?.status !== "pending",
      ));
  useEffect(() => {
    const mq = matchMedia("(min-width:721px) and (max-width:1099px)");
    const update = () => {
      setTablet(mq.matches);
      if (!mq.matches) setTabletReview(false);
    };
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const pendingIds = active
    .filter((p) => canPreview(p, room))
    .slice(0, 8)
    .map((p) => p.id)
    .join("|");
  const srcStamp = room.sources.map((s) => s.version).join(",");
  useEffect(() => {
    let alive = true;
    setAlone({});
    if (pendingIds)
      void Promise.all(
        pendingIds.split("|").map(async (id) => {
          try {
            const r = await post<Preview>("preview", { proposalIds: [id] });
            return [
              id,
              { balanceCents: r.witness.balanceCents, ok: r.ok },
            ] as const;
          } catch {
            return null;
          }
        }),
      ).then((values) => {
        if (alive)
          setAlone(Object.fromEntries(values.filter((x) => x !== null)));
      });
    return () => {
      alive = false;
    };
  }, [room.dataVersion, room.head, srcStamp, pendingIds, post]);
  const operate = async (task: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const focusReview = () => {
    setFull(false);
    setSurface("review");
    if (tablet) setTabletReview(true);
    else
      requestAnimationFrame(() => {
        reviewFocus.current?.focus({ preventScroll: true });
        if (matchMedia("(max-width:720px)").matches) window.scrollTo(0, 0);
      });
  };
  const preview = async (selection: Selection) =>
    operate(async () => {
      const result = await post<Preview>("preview", selection);
      setReview({
        result,
        selection: {
          ...selection,
          ...(result.alternativeValue !== undefined
            ? { alternativeValue: result.alternativeValue }
            : {}),
        },
      });
      setSelected(selection.proposalIds);
      setInspected(null);
      setSheet(null);
      focusReview();
    });
  const returnToApp = () => {
    setSurface("app");
    requestAnimationFrame(() => {
      document.getElementById("application")?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    });
  };
  const clear = () => {
    setReview(null);
    setTabletReview(false);
    returnToApp();
  };
  const commit = async (r: Review, approvalId: string) => {
    const v = await post<{ head: number }>("apply", {
      approvalId,
      candidateHash: r.result.candidateHash,
      evidenceHash: r.result.evidenceHash,
    });
    setReview(null);
    setSelected([]);
    returnToApp();
    setTabletReview(false);
    setInfo(
      "Revision " +
        v.head +
        " accepted. The workshop now uses the reviewed terms.",
    );
  };
  const approve = () =>
    operate(async () => {
      if (!review || stale)
        throw Error(
          "The workshop changed. Check the proposed changes again before approving.",
        );
      const a = await post<{ approvalId: string }>("approve", {
        ...review.selection,
        candidateHash: review.result.candidateHash,
        evidenceHash: review.result.evidenceHash,
      });
      setReview({ ...review, approvalId: a.approvalId });
      if (
        !review.selection.alternative &&
        review.result.spec.priceCents === room.rules.price.valueCents
      )
        await commit(review, a.approvalId);
    });
  const apply = () =>
    operate(async () => {
      if (!review?.approvalId || stale)
        throw Error(
          "Check these changes again using the latest workshop records.",
        );
      await commit(review, review.approvalId);
    });
  const toggle = (id: string) => {
    if (!selected.includes(id) && filtered.length >= 3) {
      setError("Compare up to three requests at once.");
      return;
    }
    const next = filtered.includes(id)
      ? filtered.filter((s) => s !== id)
      : [...filtered, id];
    setSelected(next);
    setInspected(next.includes(id) ? id : next.length === 1 ? next[0] : null);
    setReview(null);
    setTabletReview(false);
  };
  const source = (id: string, version?: number) =>
    open({ kind: "source", id, version });
  const showRuleSource = (key: keyof Rules, head = room.head) => {
    const ref = acceptedRuleSource(room, key, head);
    if (ref) source(ref.id, ref.version);
    else setError("The source version for this decision is unavailable.");
  };
  const thread = (id: string) => open({ kind: "thread", id });
  const done = (id: string) => {
    setSelected([id]);
    setReview(null);
    setSheet({ kind: "thread", id });
  };
  const props = {
    room,
    review,
    stale,
    busy: busy || !!issue,
    preview,
    approve,
    apply,
    showBudgetSource: () => showRuleSource("budget", review?.result.baseHead),
    thread,
    evidence: () => open({ kind: "evidence" }),
    history: () => open({ kind: "history" }),
    clear,
  };
  const chosen = room.proposals.find((p) => p.id === sheet?.id);
  const src = sheet?.version
    ? room.sourceHistory.find(
        (s) => s.id === sheet.id && s.version === sheet.version,
      )
    : room.sources.find((s) => s.id === sheet?.id);
  const sheetTitles = {
    new: sheet?.id ? "Revise proposal" : "Propose change",
    thread: "Request detail",
    source: "Source document",
    history: "Decision history",
    lineage: "Why this field changed",
    share: "Share room",
    evidence: "How the changes were checked",
    room: "Room settings",
    all: "Request archive",
  };
  return (
    <>
      <a
        className="skip"
        href="#application"
        onClick={() => {
          setSurface("app");
          requestAnimationFrame(() =>
            document.getElementById("application")?.focus(),
          );
        }}
      >
        Skip to workshop app
      </a>
      <header className="top">
        <div className="brand-row">
          <div className="workspace-project">
            <a
              className="workspace-home"
              href="/"
              aria-label="IntentForge home"
            >
              <Brand />
            </a>
            <ProjectNav
              compact
              workspaceHref={location.pathname + location.search}
            />
          </div>
          <h1>Workshop planning</h1>
        </div>
        <div className="top-actions">
          <span className="session-label">
            <span className={issue ? "offline-dot" : "online-dot"} />
            {issue
              ? "Disconnected"
              : room.mode === "local"
                ? "Local room"
                : "Shared room"}
          </span>
          <button
            className="quiet history-shortcut"
            aria-label="Decision history"
            onClick={() => open({ kind: "history" })}
          >
            <Icon name="history" /> <span>Decision history</span>
          </button>
          <button
            className="btn secondary share"
            aria-label="Share room"
            onClick={() => open({ kind: "share" })}
          >
            <Icon name="share" />
            <span>
              Share<span className="share-room-word"> room</span>
            </span>
          </button>
          <button
            className="user-avatar"
            aria-label={"Room settings for " + room.actor.name}
            onClick={() => open({ kind: "room" })}
          >
            {room.actor.name[0]}
          </button>
        </div>
      </header>
      <nav className="surface-tabs" aria-label="Workspace views">
        {(["app", "requests", "review"] as const).map((t) => (
          <button
            className={surface === t ? "active" : ""}
            aria-pressed={surface === t}
            key={t}
            onClick={() => {
              setFull(false);
              setSurface(t);
              if (t === "review" && tablet) setTabletReview(true);
            }}
          >
            {t === "app" ? "App" : t === "requests" ? "Requests" : "Review"}
          </button>
        ))}
        {surface === "app" && !review && filtered.length > 0 && (
          <button
            className="mobile-compare"
            disabled={busy || !!issue}
            onClick={() => preview({ proposalIds: filtered })}
          >
            {comparisonLabel} <Icon name="arrow" size={14} />
          </button>
        )}
      </nav>
      <div className="notice-area">
        {issue && (
          <Notice bad>
            {issue.message}
            <span className="connection-actions">
              <button
                className="link"
                onClick={() => void refresh().catch((e) => setError(e.message))}
              >
                Reconnect
              </button>
              <button className="link" onClick={() => open({ kind: "room" })}>
                Room settings
              </button>
            </span>
          </Notice>
        )}
        {error && !sheet && (
          <Notice bad>
            {error}{" "}
            <button className="link" onClick={() => setError("")}>
              Dismiss
            </button>
          </Notice>
        )}
        {info && (
          <Notice>
            {info}{" "}
            <button className="link" onClick={() => setInfo("")}>
              Dismiss
            </button>
          </Notice>
        )}
      </div>
      <main
        className={"workspace " + (full ? "full " : "") + "surface-" + surface}
      >
        <aside className="requests" aria-label="Team requests">
          <div className="panel-heading">
            <h2>Team requests</h2>
            <span className="counter">{activeCount}</span>
          </div>
          <div className="request-body">
            {activeCount > 0 && (
              <div className="list-meta">
                Pending review <span>Revision {room.head}</span>
              </div>
            )}
            {active.length === 0 && (
              <p className="fine empty-queue">
                {room.actor.role === "viewer"
                  ? "No requests are awaiting review."
                  : "No pending requests. Propose a change to start a new review."}
              </p>
            )}
            {active.map((p) => {
              const old = p.baseHead !== room.head;
              const changedSource = sourcesChanged(p.sourceVersions, room);
              const ready = canPreview(p, room);
              const op = p.ops[0];
              const current = op?.op === "set" ? room.spec[op.target] : null;
              return (
                <article
                  className="request"
                  key={p.id}
                  data-inspected={
                    (!review && inspectedRequest?.id === p.id) || undefined
                  }
                  onFocusCapture={() =>
                    setInspected(filtered.includes(p.id) ? p.id : null)
                  }
                >
                  <div className="spread">
                    <span className="actor">
                      <span
                        className={
                          "avatar " + (p.author.name === "Leo" ? "leo" : "")
                        }
                      >
                        {p.author.name[0]}
                      </span>
                      <b>{p.author.name}</b>
                      {["Maya", "Leo"].includes(p.author.name) && (
                        <small>
                          {p.author.id === "guided-maya"
                            ? "Access"
                            : p.author.id === "guided-leo"
                              ? "Operations"
                              : ""}
                        </small>
                      )}
                    </span>
                    <label className="check-hit">
                      <input
                        type="checkbox"
                        aria-label={"Select " + shortTitle(p)}
                        checked={filtered.includes(p.id)}
                        disabled={!ready || busy}
                        onChange={() => toggle(p.id)}
                      />
                    </label>
                  </div>
                  <button
                    className="request-title"
                    onClick={() => thread(p.id)}
                  >
                    {shortTitle(p)} <Icon name="chev" size={13} />
                  </button>
                  {op?.op === "set" && (
                    <p className="delta">
                      {label[op.target]} <del>{term(op.target, current!)}</del>
                      <Icon name="arrow" size={12} />
                      <b>{term(op.target, op.value)}</b>
                    </p>
                  )}
                  <div className="request-bottom">
                    {alone[p.id] ? (
                      <button
                        className={
                          "alone-link " +
                          (alone[p.id].ok ? "positive" : "negative")
                        }
                        disabled={!ready || busy || !!issue}
                        aria-label={
                          "Preview " +
                          p.author.name +
                          "'s request alone: " +
                          shortTitle(p)
                        }
                        onClick={() => preview({ proposalIds: [p.id] })}
                      >
                        {alone[p.id].ok
                          ? "If applied alone:"
                          : "Needs a decision:"}{" "}
                        {projectedBalance(alone[p.id].balanceCents)}
                        <Icon name="chev" size={12} />
                      </button>
                    ) : (
                      <small>
                        {old
                          ? "Earlier revision"
                          : changedSource
                            ? "Source changed"
                            : p.status}
                      </small>
                    )}
                    <button
                      className="link"
                      onClick={() => thread(p.id)}
                      aria-label={"Discussion for " + shortTitle(p)}
                    >
                      <Icon name="chat" size={14} />
                      {
                        room.comments.filter(
                          (c) =>
                            c.proposalId === p.id ||
                            c.proposalId === p.parentId,
                        ).length
                      }
                    </button>
                  </div>
                </article>
              );
            })}
            {active.some((proposal) => canPreview(proposal, room)) && (
              <button
                className="btn primary block compare"
                disabled={!filtered.length || busy || !!issue}
                onClick={() => preview({ proposalIds: filtered })}
              >
                {filtered.length
                  ? comparisonLabel
                  : "Select requests to compare"}
                <Icon name="arrow" />
              </button>
            )}
            {room.actor.role !== "viewer" && (
              <button
                className="btn secondary block"
                onClick={() => open({ kind: "new" })}
              >
                <Icon name="plus" />
                Propose change
              </button>
            )}
            {active.some((p) => p.author.id.startsWith("guided-")) && (
              <p className="curated">
                <Icon name="info" size={13} />
                Maya and Leo’s requests are prepared examples.
              </p>
            )}
            <section className="brief">
              <h3>
                <Icon name="book" />
                Team brief
              </h3>
              <button onClick={() => showRuleSource("budget")}>
                Cover costs at capacity <Icon name="chev" size={13} />
              </button>
              <button onClick={() => showRuleSource("price")}>
                Paid ticket <b>{money(room.rules.price.valueCents)}</b>
                <Icon name="chev" size={13} />
              </button>
            </section>
            <button
              className="link archive"
              onClick={() => open({ kind: "all" })}
            >
              <Icon name="folder" />
              Request archive
            </button>
          </div>
        </aside>
        <div
          id="application"
          className="app-column"
          tabIndex={-1}
          role="region"
          aria-label="Workshop app"
        >
          <button
            className="tablet-trigger btn secondary"
            onClick={() => {
              setTabletReview(true);
              setSurface("review");
            }}
          >
            <Icon name="sliders" />
            {review ? "Open change review" : "Check the workshop budget"}
          </button>
          <Workshop
            room={room}
            inspected={review ? undefined : inspectedRequest}
            review={review}
            full={full}
            toggleFull={() => {
              setFull(!full);
              setSurface("app");
            }}
            busy={busy || !!issue}
            disconnected={!!issue}
            showAccepted={clear}
            lineage={(id) => open({ kind: "lineage", id })}
            register={(p) => post("register", p)}
          />
          {review && (
            <section className="changed">
              <h3>Changed fields</h3>
              {(Object.keys(label) as Target[])
                .filter(
                  (k) =>
                    review.result.candidate.baseSpec[k] !==
                    review.result.spec[k],
                )
                .map((k) => (
                  <button
                    key={k}
                    className="ledger-link"
                    onClick={() => open({ kind: "lineage", id: k })}
                  >
                    <span>{label[k]}</span>
                    <span>
                      <del>{term(k, review.result.candidate.baseSpec[k])}</del>{" "}
                      → <b>{term(k, review.result.spec[k])}</b>
                    </span>
                  </button>
                ))}
              {questionChanges(
                review.result.candidate.baseSpec,
                review.result.spec,
              ).map((change) => (
                <button
                  key={change.id}
                  className="ledger-link"
                  onClick={() =>
                    open({ kind: "lineage", id: "field." + change.id })
                  }
                >
                  <span>{change.label}</span>
                  <b>{change.action}</b>
                </button>
              ))}
            </section>
          )}
        </div>
        <div className="proof-column" tabIndex={-1} ref={reviewFocus}>
          <ReviewPane {...props} />
        </div>
      </main>
      <footer className="site-foot">
        <span>
          <Icon name="lock" size={13} />
          Fictional workshop data
        </span>
        <span>
          {room.actor.role === "owner"
            ? "Organizer"
            : room.actor.role === "editor"
              ? "Editor"
              : "Viewer"}{" "}
          access
        </span>
      </footer>
      {tabletReview && tablet && !sheet && (
        <Dialog
          title={review ? "Change review" : "Will tickets cover the cost?"}
          onClose={() => setTabletReview(false)}
        >
          <ReviewPane {...props} />
          {error && <Notice bad>{error}</Notice>}
        </Dialog>
      )}
      {sheet && (
        <Dialog
          key={sheet.kind + "-" + (sheet.id || "")}
          title={sheetTitles[sheet.kind]}
          onClose={() => setSheet(null)}
          wide={sheet.kind === "evidence"}
        >
          {error && <Notice bad>{error}</Notice>}
          {sheet.kind === "new" && (
            <Propose
              room={room}
              send={post}
              done={done}
              parent={chosen}
              reply={sheet.reply}
              priceRecovery={sheet.priceRecovery}
              interpret={sheet.interpret}
            />
          )}
          {sheet.kind === "thread" && chosen && (
            <>
              {chosen.parentId && (
                <button
                  className="link parent-link"
                  onClick={() => thread(chosen.parentId!)}
                >
                  <Icon name="history" />
                  Earlier request and clarification
                </button>
              )}
              <Thread
                room={room}
                send={post}
                p={chosen}
                preview={(id) => preview({ proposalIds: [id] })}
                source={(id) => source(id, chosen.sourceVersions[id])}
                revise={(reply, priceRecovery) =>
                  open({ kind: "new", id: chosen.id, reply, priceRecovery })
                }
                done={done}
              />
            </>
          )}
          {sheet.kind === "source" && src && (
            <Knowledge
              key={src.id}
              s={src}
              room={room}
              send={post}
              showCurrent={() => source(src.id)}
            />
          )}
          {(sheet.kind === "history" || sheet.kind === "lineage") && (
            <>
              {sheet.kind === "lineage" && review && (
                <section className="separated">
                  <h3>Proposed change</h3>
                  {review.selection.proposalIds.map((id) => {
                    const p = room.proposals.find((p) => p.id === id);
                    return (
                      p &&
                      (p.restoreHead !== undefined ||
                        p.ops.some(
                          (o) =>
                            (o.op === "set"
                              ? o.target
                              : "field." + o.field.id) === sheet.id,
                        )) && (
                        <button
                          className="link"
                          key={id}
                          onClick={() => thread(id)}
                        >
                          {p.author.name} · {shortTitle(p)}
                        </button>
                      )
                    );
                  })}
                  {sheet.id === "priceCents" &&
                    review.selection.alternative === "price" && (
                      <p>
                        {review.selection.rationale ||
                          "The proposed price applies to future paid tickets. Existing bookings keep their original price."}
                      </p>
                    )}
                </section>
              )}
              <History
                room={room}
                send={post}
                previewSpec={review?.result.spec}
                thread={thread}
                showPriceSource={(head) => showRuleSource("price", head)}
                done={(id) => {
                  void preview({ proposalIds: [id] });
                }}
                target={sheet.kind === "lineage" ? sheet.id : undefined}
              />
            </>
          )}
          {sheet.kind === "share" && (
            <Share room={room} send={post} busy={busy} boot={boot} />
          )}
          {sheet.kind === "evidence" && review && (
            <div className="stack">
              <p>
                These are the rules and records used to check this preview.
                Download the calculation to reproduce it from the repository.
              </p>
              <div className="field-sample">
                <b>Current app when reviewed</b>
                <span>{projectedBalance(review.result.base.balanceCents)}</span>
              </div>
              {review.result.witness.checks.map((c) => (
                <div className="check-result" key={c.id}>
                  <Status tone={c.ok ? "good" : "bad"}>
                    {c.ok ? "Satisfied" : "Failed"}
                  </Status>
                  <p>{c.message}</p>
                  <code>
                    {c.id} · v{c.version}
                  </code>
                </div>
              ))}
              <details>
                <summary>Technical identifiers</summary>
                <p className="fine">
                  These fingerprints identify the exact proposed changes and the
                  records used for their review.
                </p>
                <dl className="identifiers">
                  <dt>Candidate digest</dt>
                  <dd>{review.result.candidateHash}</dd>
                  <dt>Evidence digest</dt>
                  <dd>{review.result.evidenceHash}</dd>
                </dl>
              </details>
              <button
                className="btn secondary"
                disabled={stale || busy}
                onClick={() =>
                  operate(async () => {
                    try {
                      const exported = await post<object>("export", {
                        ...review.selection,
                        candidateHash: review.result.candidateHash,
                        evidenceHash: review.result.evidenceHash,
                      });
                      download("intentforge-case.json", exported);
                    } catch (error) {
                      if (error instanceof RoomError && error.status === 409)
                        await refresh();
                      throw error;
                    }
                  })
                }
              >
                <Icon name="download" />
                Download calculation (JSON)
              </button>
              {stale && (
                <button
                  className="btn secondary"
                  disabled={busy}
                  onClick={() => preview(review.selection)}
                >
                  Check again
                </button>
              )}
            </div>
          )}
          {sheet.kind === "all" && (
            <div className="archive-list">
              {room.proposals.toReversed().map((p) => (
                <button
                  className="ledger-link"
                  key={p.id}
                  onClick={() => thread(p.id)}
                >
                  <span>
                    <b>{shortTitle(p)}</b>
                    <small>
                      {p.author.name} · {p.status} · revision {p.baseHead}
                    </small>
                  </span>
                  <Icon name="chev" />
                </button>
              ))}
            </div>
          )}
          {sheet.kind === "room" && (
            <div className="stack">
              <p>
                <b>
                  {room.mode === "local"
                    ? "Local shared room"
                    : "Hosted shared room"}
                </b>{" "}
                · {room.actor.name}, {room.actor.role}.
              </p>
              <p>
                {room.ai.available
                  ? "Live interpretation is available."
                  : room.ai.reason ||
                    "Live model inference is unavailable."}{" "}
                Structured edits and curated requests use the deterministic
                checker.
              </p>
              <p className="fine">
                This fictional room expires{" "}
                {new Date(room.expiresAt).toLocaleString()}.
              </p>
              <a className="link" href="/guided.html">
                Explore the budget calculator
              </a>
              <hr />
              <p>
                Start a fresh workshop with its own records and decisions. The
                current room remains available to its other sessions until it
                expires.
              </p>
              <button className="btn secondary" onClick={() => void boot(true)}>
                Open new workshop
              </button>
            </div>
          )}
        </Dialog>
      )}
    </>
  );
}
export default function RoomApp({
  tour,
  scope,
}: {
  tour: boolean;
  scope: RoomScope;
}) {
  const state = useRoom(scope, scope === "tour" || scope === "form-evolution");
  if (state.room && tour)
    return (
      <GuidedTour
        key={state.room.roomId}
        {...state}
        room={state.room}
        workspaceHref="/workspace?from=tour"
      />
    );
  return state.room ? (
    <Workspace
      key={state.room.roomId + "-" + state.room.actor.id}
      {...state}
      room={state.room}
    />
  ) : (
    <RoomStatus
      tour={tour}
      issue={!!state.issue}
      workspaceHref={workspaceUrl(scope)}
    >
      {state.issue && (
        <>
          <Notice bad>{state.issue.message}</Notice>
          <div className="room-status-actions">
            {state.canResumePrevious && (
              <button
                className="btn secondary"
                onClick={() => void state.resumePrevious()}
              >
                Return to previous workshop
              </button>
            )}
            <button className="btn primary" onClick={() => void state.boot()}>
              Try again
            </button>
            <button
              className="btn secondary"
              onClick={() => void state.boot(true)}
            >
              Open new workshop
            </button>
          </div>
          <a href="/guided.html" className="link">
            Explore the budget calculator
          </a>
        </>
      )}
    </RoomStatus>
  );
}
