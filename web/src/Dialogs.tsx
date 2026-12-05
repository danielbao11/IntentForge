import { useState } from "react";
import type { FormEvent } from "react";
import type { Op, Proposal, Room, Source, Target } from "./types";
import { label, money, shortTitle, term } from "./types";
import { Icon, Notice, Status } from "./ui";
export type Send = <T>(path: string, data: object) => Promise<T>;
type Common = { room: Room; send: Send; busy: boolean };
function useFormAction() {
  const [error, setError] = useState(""),
    [working, setWorking] = useState(false);
  const run = async (task: () => Promise<void>) => {
    setError("");
    setWorking(true);
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  };
  return { error, working, run };
}
export function Propose({
  room,
  send,
  done,
  parent,
}: {
  room: Room;
  send: Send;
  done: (id: string) => void;
  parent?: Proposal;
}) {
  const [guided, setGuided] = useState("clarify");
  const [mode, setMode] = useState("structured"),
    [target, setTarget] = useState<Target | "experience">("experience"),
    [value, setValue] = useState(""),
    [request, setRequest] = useState(""),
    [source, setSource] = useState("brief");
  const { error, run, working } = useFormAction();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      let route = "propose";
      let payload: Record<string, unknown> = {
        sourceIds: [source],
        ...(parent ? { parentId: parent.id } : {}),
      };
      if (mode !== "live") payload.baseHead = room.head;
      if (mode === "guided")
        payload = {
          ...payload,
          preset: guided,
          request:
            request.trim() ||
            (guided === "clarify"
              ? "Make this workshop more accessible."
              : "Collect payments from registered attendees."),
        };
      else if (mode === "live") {
        route = "interpret";
        payload = { ...payload, request: request.trim() };
      } else if (target === "experience")
        payload = {
          ...payload,
          preset: "experience",
          request:
            request.trim() ||
            "Add an optional experience-level dropdown to registration.",
        };
      else {
        const v =
          target === "title"
            ? value.trim()
            : target.endsWith("Cents")
              ? Math.round(Number(value) * 100)
              : Number(value);
        const op: Op = { op: "set", target, value: v };
        payload = {
          ...payload,
          ops: [op],
          request:
            request.trim() ||
            "Set " +
              label[target].toLowerCase() +
              " to " +
              term(target, v) +
              ".",
        };
      }
      const result = await send<{ proposalId: string }>(route, payload);
      done(result.proposalId);
    });
  };
  return (
    <form onSubmit={submit} className="stack">
      <div className="segmented">
        {[
          ["structured", "Structured edit"],
          ["guided", "Guided question"],
          ["live", "Live AI"],
        ].map(([id, s]) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
          >
            {s}
          </button>
        ))}
      </div>
      {parent && (
        <p className="context-line">
          New version of <b>{shortTitle(parent)}</b>
        </p>
      )}
      {mode === "structured" ? (
        <>
          <label className="field">
            What should change?
            <select
              value={target}
              onChange={(e) => {
                setTarget(e.target.value as typeof target);
                setValue("");
              }}
            >
              <option value="experience">Add experience-level dropdown</option>
              {(Object.keys(label) as Target[]).map((k) => (
                <option key={k} value={k}>
                  {label[k]}
                </option>
              ))}
            </select>
          </label>
          {target === "experience" ? (
            <div className="field-sample">
              <b>
                Experience level <small>Optional</small>
              </b>
              <p>Beginner · Some experience · Advanced</p>
            </div>
          ) : (
            <label className="field">
              New {label[target].toLowerCase()}
              {target.endsWith("Cents") ? " (USD)" : ""}
              <input
                required
                type={target === "title" ? "text" : "number"}
                maxLength={100}
                min={target === "capacity" ? 1 : 0}
                step={target.endsWith("Cents") ? "0.01" : 1}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={
                  "Current value: " + term(target, room.spec[target])
                }
              />
            </label>
          )}
        </>
      ) : mode === "guided" ? (
        <label className="field">
          Curated request
          <select value={guided} onChange={(e) => setGuided(e.target.value)}>
            <option value="clarify">Clarify an access request</option>
            <option value="unsupported">
              Request payment collection (unsupported)
            </option>
          </select>
        </label>
      ) : !room.ai.available ? (
        <Notice bad>
          {room.ai.reason || "Live AI is unavailable in this room."} Use a
          structured edit or the guided question.
        </Notice>
      ) : (
        <p>
          The model can propose a bounded edit or ask for clarification. Review
          its interpretation before applying it.
        </p>
      )}
      <label className="field">
        {mode === "guided"
          ? "Original request"
          : mode === "live"
            ? "Request"
            : "Request note"}
        {mode === "structured" && <small>Optional</small>}
        <textarea
          rows={3}
          maxLength={800}
          required={mode === "live"}
          placeholder={
            mode === "guided"
              ? guided === "clarify"
                ? "Make this workshop more accessible."
                : "Collect payments from registered attendees."
              : mode === "structured"
                ? "Explain why this change is needed."
                : "Describe the change you want."
          }
          value={request}
          onChange={(e) => setRequest(e.target.value)}
        />
      </label>
      <label className="field">
        Source
        <select value={source} onChange={(e) => setSource(e.target.value)}>
          {room.sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} · v{s.version}
            </option>
          ))}
        </select>
      </label>
      {error && <Notice bad>{error}</Notice>}
      <button
        className="btn primary"
        disabled={working || (mode === "live" && !room.ai.available)}
      >
        {working
          ? "Checking request…"
          : mode === "guided"
            ? guided === "clarify"
              ? "Open clarification"
              : "Review unsupported request"
            : "Propose change"}
        <Icon name="arrow" />
      </button>
    </form>
  );
}
export function Thread({
  room,
  send,
  p,
  preview,
  source,
  revise,
  done,
}: {
  room: Room;
  send: Send;
  p: Proposal;
  preview: (id: string) => void;
  source: (s: string) => void;
  revise: () => void;
  done: (id: string) => void;
}) {
  const { run, working, error } = useFormAction(),
    [text, setText] = useState(""),
    [kind, setKind] = useState("comment"),
    [rejecting, setRejecting] = useState(false),
    [why, setWhy] = useState("");
  const canEdit = room.actor.role !== "viewer";
  const canRevise =
    canEdit &&
    (room.actor.role === "owner" || room.actor.id === p.author.id) &&
    !["applied", "rejected", "superseded"].includes(p.status);
  return (
    <div className="stack">
      <div className="spread">
        <span className="actor">
          <span className="avatar">{p.author.name[0]}</span>
          <strong>{p.author.name}</strong>
        </span>
        <span className="meta">
          Revision {p.baseHead} · {p.mode}
        </span>
      </div>
      <h3>{shortTitle(p)}</h3>
      <blockquote>{p.request}</blockquote>
      {p.interpretation && p.interpretation !== p.request && (
        <p>{p.interpretation}</p>
      )}
      <Status
        tone={
          p.status === "rejected" ? "bad" : p.ops.length ? "neutral" : "warn"
        }
      >
        {p.status}
      </Status>
      {p.ops.map((o, i) =>
        o.op === "set" ? (
          <div className="field-sample" key={i}>
            <b>{label[o.target]}</b>
            <span>{term(o.target, o.value)}</span>
          </div>
        ) : (
          <div className="field-sample" key={i}>
            <b>{o.field.label}</b>
            <span>{o.field.options.join(" · ")}</span>
          </div>
        ),
      )}
      <div className="wrap-links">
        {p.sourceIds.map((id) => (
          <button className="link" key={id} onClick={() => source(id)}>
            <Icon name="page" />
            {room.sources.find((s) => s.id === id)?.title || id}
          </button>
        ))}
      </div>
      {(!!p.ops.length || p.restoreHead !== undefined) &&
        p.baseHead === room.head &&
        !["rejected", "superseded", "applied"].includes(p.status) && (
          <button className="btn secondary" onClick={() => preview(p.id)}>
            Preview this request <Icon name="eye" />
          </button>
        )}
      <section className="separated">
        <h3>Discussion</h3>
        {room.comments
          .filter((c) => c.proposalId === p.id)
          .map((c) => (
            <article key={c.id} className="comment">
              <small>
                {c.author.name} · {c.kind}
              </small>
              <p>{c.text}</p>
            </article>
          ))}
        {!room.comments.some((c) => c.proposalId === p.id) && (
          <p className="fine">No comments on this version.</p>
        )}
      </section>
      {canEdit && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await send("comment", {
                proposalId: p.id,
                kind,
                text: text.trim(),
              });
              setText("");
            });
          }}
        >
          <label className="field">
            Discussion entry
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {["comment", "question", "objection", "resolution"].map((k) => (
                <option value={k} key={k}>
                  {k[0].toUpperCase() + k.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Message
            <textarea
              required
              maxLength={480}
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <button className="btn secondary" disabled={!text.trim() || working}>
            Add to discussion
          </button>
        </form>
      )}
      {canRevise && (
        <div className="wrap-links">
          <button className="link" onClick={revise}>
            Propose a revision
          </button>
          {(p.baseHead !== room.head ||
            p.status === "stale" ||
            Object.entries(p.sourceVersions).some(
              ([id, v]) => room.sources.find((s) => s.id === id)?.version !== v,
            )) && (
            <button
              className="link"
              disabled={working}
              onClick={() =>
                run(async () =>
                  done(
                    (
                      await send<{ proposalId: string }>("refresh", {
                        proposalId: p.id,
                      })
                    ).proposalId,
                  ),
                )
              }
            >
              Refresh at current head
            </button>
          )}
          {room.actor.role === "owner" &&
            !["applied", "rejected", "superseded"].includes(p.status) && (
              <button
                className="link danger"
                onClick={() => setRejecting(!rejecting)}
              >
                Reject request
              </button>
            )}
        </div>
      )}
      {rejecting && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await send("reject", { proposalId: p.id, reason: why });
              setRejecting(false);
            });
          }}
        >
          <label className="field">
            Reason for rejection
            <input
              required
              maxLength={350}
              value={why}
              onChange={(e) => setWhy(e.target.value)}
            />
          </label>
          <button className="btn secondary" disabled={working}>
            Record rejection
          </button>
        </form>
      )}
      {error && <Notice bad>{error}</Notice>}
    </div>
  );
}
export function Share({
  room,
  send,
  boot,
}: Common & { boot: (reset?: boolean, code?: string) => Promise<void> }) {
  const [role, setRole] = useState("editor"),
    [name, setName] = useState(""),
    [code, setCode] = useState(""),
    [created, setCreated] = useState(""),
    [copied, setCopied] = useState(false);
  const { run, working, error } = useFormAction();
  const invite = created
    ? location.origin +
      location.pathname +
      "#join=" +
      encodeURIComponent(created)
    : "";
  return (
    <div className="stack">
      <p>
        Connected as <b>{room.actor.name}</b> with {room.actor.role} access. Use
        separate browser sessions for different contributors.
      </p>
      {room.actor.role === "owner" && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const r = await send<{ code: string }>("invite", {
                name: name.trim(),
                role,
              });
              setCreated(r.code);
              setCopied(false);
            });
          }}
        >
          <label className="field">
            Fictional collaborator name
            <input
              required
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rowan"
            />
          </label>
          <label className="field">
            Access
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="editor">Editor · propose and discuss</option>
              <option value="viewer">Viewer · inspect only</option>
            </select>
          </label>
          <button className="btn primary" disabled={working}>
            Create invite
          </button>
        </form>
      )}
      {created && (
        <div className="invite">
          <label className="field">
            One-time invitation link
            <input readOnly value={invite} onFocus={(e) => e.target.select()} />
          </label>
          <button
            className="link"
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(invite);
                setCopied(true);
              })
            }
          >
            {copied ? "Copied" : "Copy invitation"}
          </button>
        </div>
      )}
      {room.access
        ?.filter((a) => a.id !== room.actor.id)
        .map((a) => (
          <div key={a.id} className="ledger-link">
            <span>
              {a.name} · {a.role}
              {a.expiresAt ? " invite" : ""}
            </span>
            <button
              className="link danger"
              disabled={working}
              onClick={() =>
                run(async () => {
                  await send("revoke", { id: a.id });
                })
              }
            >
              Revoke access
            </button>
          </div>
        ))}
      <details>
        <summary>Join with an invite code</summary>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => boot(false, code.trim()));
          }}
        >
          <label className="field">
            Invite code
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button className="btn secondary" disabled={working}>
            Join room
          </button>
        </form>
      </details>
      {error && <Notice bad>{error}</Notice>}
    </div>
  );
}
export function Knowledge({
  s,
  room,
  send,
  version,
}: {
  s: Source;
  room: Room;
  send: Send;
  version?: number;
}) {
  const [editing, setEditing] = useState(false),
    [draft, setDraft] = useState(s.text);
  const { run, working, error } = useFormAction();
  return (
    <div className="stack">
      <div className="spread">
        <span className="context-line">Shared source</span>
        <code>v{s.version}</code>
      </div>
      <h3>{s.title}</h3>
      {room.sources.find((cur) => cur.id === s.id)?.version !== s.version && (
        <Notice>
          This is the version cited by the request. The current shared source
          has a newer version.
        </Notice>
      )}
      <blockquote>{s.text}</blockquote>
      <p className="fine">
        Source text supplies context. An organizer reviews proposed decisions
        separately.
      </p>
      {room.actor.role === "owner" &&
        room.sources.find((cur) => cur.id === s.id)?.version === s.version &&
        (editing ? (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await send("source", {
                  id: s.id,
                  title: s.title,
                  text: draft,
                  version: s.version,
                });
                setEditing(false);
              });
            }}
          >
            <label className="field">
              Revised source text
              <textarea
                required
                maxLength={1200}
                rows={4}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
            </label>
            <button
              className="btn secondary"
              disabled={working || draft === s.text}
            >
              Save source version
            </button>
          </form>
        ) : (
          <button className="btn secondary" onClick={() => setEditing(true)}>
            Revise source
          </button>
        ))}
      {error && <Notice bad>{error}</Notice>}
    </div>
  );
}
export function History({
  room,
  send,
  done,
  target,
}: {
  room: Room;
  send: Send;
  done: (id: string) => void;
  target?: string;
}) {
  const [restore, setRestore] = useState<number | null>(null),
    [reason, setReason] = useState("");
  const { run, working, error } = useFormAction();
  return (
    <div className="stack">
      {target && (
        <p className="context-line">
          Lineage for {label[target as Target] || target}
        </p>
      )}
      {room.revisions
        .toReversed()
        .filter((r, _i) => {
          if (!target) return true;
          const p = room.revisions.find((x) => x.head === r.parentHead);
          return (
            !p ||
            r.head === r.parentHead ||
            p.spec[target as Target] !== r.spec[target as Target]
          );
        })
        .map((r) => (
          <article key={r.head} className="revision">
            <div className="spread">
              <b>Revision {r.head}</b>
              {r.head === room.head && (
                <Status tone="good">Accepted head</Status>
              )}
            </div>
            <h3>{r.summary || "Workshop configuration"}</h3>
            <p>{r.rationale}</p>
            <div className="meta">
              {r.spec.capacity} places · {r.spec.freePlaces} free ·{" "}
              {money(r.spec.priceCents)} tickets · {money(r.spec.expenseCents)}{" "}
              cost
            </div>
            {r.proposalIds?.map((id) => {
              const p = room.proposals.find((x) => x.id === id);
              return (
                p && (
                  <p key={id} className="fine">
                    {p.author.name} requested {shortTitle(p).toLowerCase()}.
                  </p>
                )
              );
            })}
            {room.actor.role === "owner" && r.head !== room.head && (
              <button
                className="link"
                onClick={() => {
                  setRestore(r.head);
                  setReason("");
                }}
              >
                Preview restoration
              </button>
            )}
          </article>
        ))}
      {restore !== null && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () =>
              done(
                (
                  await send<{ proposalId: string }>("restore", {
                    head: restore,
                    rationale: reason,
                  })
                ).proposalId,
              ),
            );
          }}
        >
          <label className="field">
            Reason for restoring revision {restore}
            <textarea
              required
              maxLength={350}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <p className="fine">
            Registration records and original quotes will be preserved.
          </p>
          <button className="btn secondary" disabled={working}>
            Create restoration proposal
          </button>
        </form>
      )}
      {error && <Notice bad>{error}</Notice>}
    </div>
  );
}
