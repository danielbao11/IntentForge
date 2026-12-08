import { CitationPicker, type Citation } from "./CitationPicker";
import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Field, Op, Proposal, Room, Source, Spec, Target } from "./types";
import {
  label,
  money,
  questionChanges,
  shortTitle,
  sourcesChanged,
  term,
} from "./types";
import { Icon, Notice, Status } from "./ui";
import { PriceConfirmation } from "./PriceConfirmation";
import { requestedTicketUnit } from "../../packages/semantic-engine/ticket-unit";
import { humanPriceChoices } from "../../packages/semantic-engine/human-price";
import { validateField } from "../../packages/semantic-engine/validation";
import {
  groupRate,
  unsupportedPriceOperation,
} from "../../server/price-intent";
import { RoomError } from "./room";
import "./dialog-review.css";
export type RecoveryMethod = "price" | "structured";
export type Send = <T>(path: string, data: object) => Promise<T>;
type Common = { room: Room; send: Send; busy: boolean };
function useFormAction() {
  const [failure, setFailure] = useState<Error | null>(null),
    [working, setWorking] = useState(false);
  const run = async (task: () => Promise<void>) => {
    setFailure(null);
    setWorking(true);
    try {
      await task();
    } catch (e) {
      setFailure(e instanceof Error ? e : new Error("The request failed."));
    } finally {
      setWorking(false);
    }
  };
  return {
    error: failure?.message || "",
    code: failure instanceof RoomError ? failure.code : "",
    proposalId: failure instanceof RoomError ? failure.proposalId : undefined,
    working,
    run,
    clearError: () => setFailure(null),
  };
}
function draftContext(room: Room) {
  return {
    head: room.head,
    versions: Object.fromEntries(room.sources.map((s) => [s.id, s.version])),
  };
}

// This shortcut is for an explicitly labeled prospective ticket quote. The
// ordinary source chooser remains available for less explicit requests.
function canChooseRequestPrice(request: string) {
  const labelsTicketPrice =
    /\b(?:new|future|next|updated|proposed|individual|single) (?:paid )?(?:tickets?|admission|registration|seat)\b|\b(?:set|change|raise|lower|update) (?:the |our )?(?:ticket|admission|entry|registration) (?:price|rate|fee)\b|\bper (?:paid )?(?:ticket|attendee|registrant)\b/i;
  return (
    humanPriceChoices(request).some(({ quote }) =>
      labelsTicketPrice.test(quote),
    ) &&
    !unsupportedPriceOperation(request) &&
    !requestedTicketUnit(request) &&
    !groupRate(request)
  );
}

export function Propose({
  room,
  send,
  done,
  parent,
  reply,
  recovery,
}: {
  room: Room;
  send: Send;
  done: (id: string) => void;
  parent?: Proposal;
  reply?: string;
  recovery?: RecoveryMethod;
}) {
  const [priceSource, setPriceSource] = useState<"choose" | "request" | null>(
    recovery === "price" ? "choose" : null,
  );
  const [recoveryId, setRecoveryId] = useState<string>();
  const [reviewed, setReviewed] = useState(() => draftContext(room));
  const sourceLabel = useId();
  const valueHint = useId();
  const valueLabel = useId();
  const fieldPicker = useRef<HTMLSelectElement>(null);
  const [pickedField, setPickedField] = useState(false);
  const [citation, setCitation] = useState<Citation>();
  const clarification = parent?.status === "clarification";
  const priorOp = parent?.ops.length === 1 ? parent.ops[0] : undefined;
  const priorEdit = priorOp?.op === "set" ? priorOp : undefined;
  const priorDropdown = priorOp?.op === "addField" ? priorOp.field : undefined;
  const [dropdownLabel, setDropdownLabel] = useState(
    priorDropdown?.label ?? "",
  );
  const [dropdownChoices, setDropdownChoices] = useState(
    priorDropdown?.options.join("\n") ?? "",
  );
  const [chosenKey, setChosenKey] = useState("");
  const [fallbackKey] = useState(() => "question-" + crypto.randomUUID());
  const suggestedKey = dropdownLabel
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const dropdownKey =
    priorDropdown?.id ??
    (chosenKey ||
      (suggestedKey ? ("question-" + suggestedKey).slice(0, 48) : fallbackKey));
  const suggestedTarget = !parent
    ? "experience"
    : priorDropdown
      ? "dropdown"
      : clarification && parent.mode === "curated"
        ? "freePlaces"
        : "";
  const inherited =
    parent?.sourceIds.filter((id) => !id.startsWith("request-")) || [];
  const [guided, setGuided] = useState("clarify");
  // Revising an interpreted request requires the provider to read its discussion.
  const canInterpret = !parent || room.ai.available;
  const [chosenMode, setMode] = useState(
      recovery !== "structured" &&
        room.ai.available &&
        (parent?.mode === "live" || parent?.mode === "explicit directive")
        ? "live"
        : "structured",
    ),
    [target, setTarget] = useState<Target | "experience" | "dropdown" | "">(
      recovery === "structured" ? "" : (priorEdit?.target ?? suggestedTarget),
    ),
    [value, setValue] = useState(
      priorEdit
        ? String(
            priorEdit.target.endsWith("Cents")
              ? Number(priorEdit.value) / 100
              : priorEdit.value,
          )
        : "",
    ),
    [request, setRequest] = useState(
      reply ?? (clarification ? "" : (parent?.request ?? "")),
    ),
    [source, setSource] = useState(
      inherited.length > 1 ? "inherited" : inherited[0] || "brief",
    );
  const mode =
    chosenMode === "live" && !canInterpret ? "structured" : chosenMode;
  const sourceIds = source === "inherited" ? inherited : [source];
  const relevant = room.sources.filter(
    (s) =>
      sourceIds.includes(s.id) ||
      room.rules.price.sourceId === s.id ||
      room.rules.budget.sourceId === s.id,
  );
  const changed = relevant.filter((s) => reviewed.versions[s.id] !== s.version);
  const headChanged = room.head !== reviewed.head;
  const needsReview = headChanged || changed.length > 0;
  const {
    error,
    code,
    proposalId: failedId,
    run,
    working,
    clearError,
  } = useFormAction();
  const outOfQuota = mode === "live" && code === "quota_exhausted";
  const switchMode = (next: string) => {
    if (working || next === mode) return;
    if (
      mode === "live" &&
      next === "structured" &&
      request.trim() &&
      !priorEdit &&
      target === "experience" &&
      !pickedField
    ) {
      setTarget("");
    }
    clearError();
    setMode(next);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (needsReview || outOfQuota) return;
    void run(async () => {
      let route = "propose";
      let payload: Record<string, unknown> = {
        sourceIds,
        baseHead: reviewed.head,
        sourceVersions: Object.fromEntries(
          relevant.map((s) => [s.id, reviewed.versions[s.id]]),
        ),
        ...(parent ? { parentId: parent.id } : {}),
      };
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
      else if (target === "dropdown") {
        const field: Field = {
          id: dropdownKey,
          kind: "select",
          required: false,
          label: dropdownLabel.trim(),
          options: dropdownChoices
            .split(/\r?\n/)
            .map((choice) => choice.trim())
            .filter(Boolean),
        };
        validateField(field);
        if (room.spec.fields.some((entry) => entry.id === field.id))
          throw Error(
            "A registration question already uses this field key. Choose a different key.",
          );
        payload = {
          ...payload,
          ops: [{ op: "addField", field }],
          request:
            request.trim() ||
            `${priorDropdown ? "Revise" : "Add"} the ${field.label} registration question.`,
        };
      } else {
        if (!target) throw Error("Choose the field this reply should change.");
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
      if (mode === "structured" && citation) payload.citation = citation;
      if (mode !== "live" && recoveryId) payload.parentId = recoveryId;
      try {
        const result = await send<{ proposalId: string }>(route, payload);
        done(result.proposalId);
      } catch (e) {
        if (e instanceof RoomError && e.proposalId) setRecoveryId(e.proposalId);
        throw e;
      }
    });
  };
  if (priceSource) {
    const parentId = failedId ?? recoveryId ?? parent?.id;
    return (
      <PriceConfirmation
        room={room}
        parent={room.proposals.find((p) => p.id === parentId)}
        parentId={parentId}
        request={request || parent?.request || ""}
        showRequestQuotes={priceSource === "request"}
        linked={sourceIds}
        send={send}
        done={done}
        back={(note) => {
          if (!parentId) setRequest(note);
          setPriceSource(null);
        }}
      />
    );
  }
  const choosePrice = (
    <button
      type="button"
      className="link"
      disabled={working}
      onClick={() => setPriceSource("choose")}
    >
      Choose a quoted ticket price
    </button>
  );
  return (
    <form onSubmit={submit} className="stack proposal-editor">
      <div className="segmented" role="group" aria-label="Request method">
        {[
          ["structured", "Structured edit"],
          ["guided", "Guided question"],
          ...(canInterpret ? [["live", "Interpret request"]] : []),
        ].map(([id, s]) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            disabled={working}
            onClick={() => switchMode(id)}
          >
            {s}
          </button>
        ))}
      </div>
      {parent && (recovery !== "structured" || request !== parent.request) && (
        <section className="revision-context">
          <h3>Original request</h3>
          <p>{parent.request}</p>
          {clarification && (
            <>
              <h3>Clarification</h3>
              <p>{parent.interpretation}</p>
            </>
          )}
        </section>
      )}
      {mode === "structured" ? (
        <>
          <label className="field">
            What should change?
            <select
              ref={fieldPicker}
              data-dialog-focus={recovery === "structured" || undefined}
              required
              value={target}
              onChange={(e) => {
                setCitation(undefined);
                setPickedField(true);
                setTarget(e.target.value as typeof target);
                setValue("");
              }}
            >
              {!target && <option value="">Choose a field</option>}
              <option value="experience">Add experience-level dropdown</option>
              <option value="dropdown">
                {priorDropdown
                  ? `Revise ${priorDropdown.label}`
                  : "Add a custom optional dropdown"}
              </option>
              {(Object.keys(label) as Target[]).map((k) => (
                <option key={k} value={k}>
                  {label[k]}
                </option>
              ))}
            </select>
          </label>
          {target === "dropdown" ? (
            <>
              <label className="field">
                Dropdown label
                <input
                  required
                  maxLength={80}
                  value={dropdownLabel}
                  onChange={(e) => setDropdownLabel(e.target.value)}
                />
              </label>
              <label className="field">
                Choices, one per line
                <textarea
                  required
                  rows={4}
                  maxLength={1000}
                  value={dropdownChoices}
                  onChange={(e) => setDropdownChoices(e.target.value)}
                />
              </label>
              {!priorDropdown && (
                <details>
                  <summary>Field key for saved answers</summary>
                  <label className="field">
                    Field key
                    <input
                      maxLength={48}
                      value={chosenKey}
                      placeholder={dropdownLabel.trim() ? dropdownKey : ""}
                      onChange={(e) => setChosenKey(e.target.value)}
                    />
                  </label>
                </details>
              )}
            </>
          ) : target === "experience" ? (
            <div className="field-sample proposed-field">
              <b>
                Experience level <small>Optional</small>
              </b>
              <p>Beginner · Some experience · Advanced</p>
            </div>
          ) : target ? (
            <label className="field">
              <span id={valueLabel}>
                New {label[target].toLowerCase()}
                {target.endsWith("Cents") ? " (USD)" : ""}
              </span>
              <input
                required
                type={target === "title" ? "text" : "number"}
                maxLength={100}
                min={target === "capacity" ? 1 : 0}
                aria-labelledby={valueLabel}
                aria-describedby={valueHint}
                step={target.endsWith("Cents") ? "0.01" : 1}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
              <span id={valueHint} className="proposal-current">
                Accepted at revision {room.head}:{" "}
                {term(target, room.spec[target])}
                {target === "freePlaces" &&
                  ` of ${room.spec.capacity} total places`}
              </span>
            </label>
          ) : null}
          {target === "priceCents" && choosePrice}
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
        <Notice>
          An explicit setting can be read here, such as “Set the ticket price to
          $29.” Other wording needs the live model, which is unavailable in this
          room.
          {choosePrice}
        </Notice>
      ) : (
        <p>
          A clear setting and value can be read directly. Other requests use the
          live model. Review its interpretation before applying it.
        </p>
      )}
      <label className="field">
        {clarification
          ? "Your revised request"
          : mode === "guided"
            ? "Original request"
            : mode === "live"
              ? "Request"
              : "Request note"}
        {mode === "structured" && !clarification && <small>Optional</small>}
        <textarea
          rows={3}
          maxLength={800}
          required={mode === "live" || clarification}
          data-dialog-focus={clarification || undefined}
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
          onChange={(e) => {
            if (citation?.sourceId === "@request") setCitation(undefined);
            setRequest(e.target.value);
          }}
        />
      </label>
      <label className="field">
        <span id={sourceLabel}>Source</span>
        <select
          aria-labelledby={sourceLabel}
          value={source}
          onChange={(e) => {
            setCitation(undefined);
            setSource(e.target.value);
          }}
        >
          {inherited.length > 1 && (
            <option value="inherited">
              Keep linked sources (
              {inherited
                .map((id) => room.sources.find((s) => s.id === id)?.title || id)
                .join(", ")}
              )
            </option>
          )}
          {room.sources
            .filter((s) => !s.id.startsWith("request-"))
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} · v{s.version}
              </option>
            ))}
        </select>
      </label>
      {mode === "structured" &&
        !needsReview &&
        (target || recovery === "structured") && (
          <CitationPicker
            sources={room.sources.filter(
              (doc) =>
                sourceIds.includes(doc.id) && !doc.id.startsWith("request-"),
            )}
            request={request}
            citation={citation}
            choose={setCitation}
            expanded={recovery === "structured"}
          />
        )}
      {needsReview && (
        <section
          className="revision-context"
          aria-label="Changed request context"
        >
          <h3>Review changed context</h3>
          {headChanged && (
            <p>
              The workshop advanced from revision {reviewed.head} to {room.head}
              . {room.spec.title} now has {room.spec.capacity} places,{" "}
              {room.spec.freePlaces} free, with{" "}
              {term("priceCents", room.spec.priceCents)} tickets and{" "}
              {term("expenseCents", room.spec.expenseCents)} planned costs.
            </p>
          )}
          {changed.map((s) => (
            <div key={s.id}>
              <strong>
                {s.title} · v{s.version}
              </strong>
              <blockquote>{s.text}</blockquote>
            </div>
          ))}
          <button
            className="btn secondary"
            type="button"
            onClick={() => {
              clearError();
              setCitation(undefined);
              setReviewed(draftContext(room));
            }}
          >
            Use reviewed context
          </button>
        </section>
      )}
      {error && (
        <div className="request-error">
          <Notice bad>{error}</Notice>
          {mode === "live" && choosePrice}
          {mode === "live" && (
            <button
              type="button"
              className={outOfQuota ? "btn primary" : "link"}
              onClick={() => {
                switchMode("structured");
                requestAnimationFrame(() => fieldPicker.current?.focus());
              }}
            >
              Continue as a structured edit <Icon name="arrow" />
            </button>
          )}
        </div>
      )}
      {!outOfQuota && (
        <button className="btn primary" disabled={working || needsReview}>
          {working
            ? "Checking request…"
            : mode === "live" && error
              ? "Retry interpretation"
              : mode === "guided"
                ? guided === "clarify"
                  ? "Open clarification"
                  : "Review unsupported request"
                : parent
                  ? "Submit revised request"
                  : "Propose change"}
          <Icon name="arrow" />
        </button>
      )}
      {mode === "live" &&
        room.ai.available &&
        !error &&
        !parent &&
        !recoveryId &&
        !needsReview &&
        canChooseRequestPrice(request) && (
          <button
            type="button"
            className="link"
            disabled={working}
            onClick={() => setPriceSource("request")}
          >
            Choose a ticket price from this request
          </button>
        )}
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
  revise: (reply?: string, recovery?: RecoveryMethod) => void;
  done: (id: string) => void;
}) {
  const { run, working, error } = useFormAction(),
    [text, setText] = useState(""),
    [kind, setKind] = useState("comment"),
    [rejecting, setRejecting] = useState(false),
    [why, setWhy] = useState("");
  const interpretationError =
    p.mode === "live" && p.status === "error" && !p.ops.length;
  const invalidReply =
    interpretationError && p.inference?.code === "invalid_model_output";
  const ticketLanguage =
    /\b(?:tickets?|admission|fares?|registration (?:fee|price)|paid (?:place|seat)|per (?:attendee|participant))\b/i;
  const selectedText = [
    p.request,
    ...room.sourceHistory
      .filter(
        (doc) =>
          doc.id !== "brief" &&
          !doc.id.startsWith("request-") &&
          p.sourceIds.includes(doc.id) &&
          doc.version === p.sourceVersions[doc.id],
      )
      .map((doc) => doc.text),
  ].join("\n");
  const relevantPrice = p.ops.length
    ? p.ops.some((op) => op.op === "set" && op.target === "priceCents")
    : ticketLanguage.test(selectedText) &&
      (/\b(?:price|rate|fee|fare|quote)\b/i.test(selectedText) ||
        humanPriceChoices(selectedText).length > 0);
  const canEdit = room.actor.role !== "viewer";
  const canRevise =
    canEdit &&
    (room.actor.role === "owner" || room.actor.id === p.author.id) &&
    !["applied", "rejected", "superseded"].includes(p.status);
  const sourceChanged = sourcesChanged(p.sourceVersions, room);
  const needsRefresh =
    p.baseHead !== room.head || p.status === "stale" || sourceChanged;
  const needsNewInterpretation =
    (p.mode === "live" ||
      p.mode === "explicit directive" ||
      Boolean(p.anchors?.length)) &&
    sourceChanged;
  const stale = needsRefresh && ["pending", "stale"].includes(p.status);
  const canCarryForward =
    (p.ops.length > 0 || p.restoreHead !== undefined) &&
    !needsNewInterpretation &&
    !p.priceConfirmation;
  return (
    <div className="stack request-thread">
      <div className="spread thread-byline">
        <span className="actor">
          <span className="avatar">{p.author.name[0]}</span>
          <strong>{p.author.name}</strong>
        </span>
        <span className="meta">
          Revision {p.baseHead} · {p.mode}
        </span>
      </div>
      <div className="thread-summary">
        <h3>
          {invalidReply
            ? "Confirm how this request changes the workshop"
            : shortTitle(p)}
        </h3>
        <blockquote>{p.request}</blockquote>
        {p.interpretation &&
          p.interpretation !== p.request &&
          (invalidReply ? (
            <details className="source-excerpt">
              <summary>Interpretation details</summary>
              <p>{p.interpretation}</p>
            </details>
          ) : (
            <p className="request-reading">{p.interpretation}</p>
          ))}
      </div>
      {p.mode === "explicit directive" && (
        <p className="fine">
          The workshop read one explicit setting from the quoted source. No
          model call was required.
        </p>
      )}
      {p.priceConfirmation && (
        <p className="fine">
          Ticket price selected by {p.author.name}. The accepted price at
          revision {p.baseHead} was {money(p.priceConfirmation.previousCents)}.
        </p>
      )}
      {p.mode !== "explicit directive" &&
        p.inference?.code === "source_verified_edit" && (
          <p className="fine">
            The workshop matched this edit to the quoted instruction. Review the
            source and preview the change before accepting it.
          </p>
        )}
      {p.ops.length > 0 &&
        p.inference?.code !== "source_verified_edit" &&
        p.inference?.attempts?.some((attempt) => attempt.readback) && (
          <p className="fine">
            The live model selected this reading of the quoted source. The
            workshop supplied the typed edit.
          </p>
        )}
      <Status
        tone={
          p.status === "rejected"
            ? "bad"
            : stale || !p.ops.length
              ? "warn"
              : "neutral"
        }
      >
        {stale
          ? sourceChanged
            ? "Source changed"
            : "Earlier revision"
          : p.status}
      </Status>
      {p.ops.map((o, i) =>
        o.op === "set" ? (
          <div className="field-sample thread-change" key={i}>
            <b>
              {o.target === "priceCents"
                ? "Price for every new paid registration"
                : label[o.target]}
            </b>
            <span>{term(o.target, o.value)}</span>
          </div>
        ) : (
          <div className="field-sample thread-change" key={i}>
            <b>{o.field.label}</b>
            <span>{o.field.options.join(" · ")}</span>
          </div>
        ),
      )}
      {!!p.anchors?.length && (
        <section className="separated citation-list">
          <h3>Cited passages</h3>
          {p.anchors.map((ref, i) => {
            const version = p.sourceVersions[ref.sourceId];
            const pinned = room.sourceHistory.find(
              (s) => s.id === ref.sourceId && s.version === version,
            );
            return (
              <div key={i}>
                <blockquote>{ref.quote}</blockquote>
                <button className="link" onClick={() => source(ref.sourceId)}>
                  <Icon name="page" />
                  {pinned?.title || ref.sourceId} · v{version}
                </button>
              </div>
            );
          })}
        </section>
      )}
      <div className="wrap-links">
        {p.sourceIds
          .filter((id) => !p.anchors?.some((ref) => ref.sourceId === id))
          .map((id) => (
            <button className="link" key={id} onClick={() => source(id)}>
              <Icon name="page" />
              {room.sourceHistory.find(
                (s) => s.id === id && s.version === p.sourceVersions[id],
              )?.title || id}
              {!id.startsWith("request-") &&
                p.sourceVersions[id] &&
                ` · v${p.sourceVersions[id]}`}
            </button>
          ))}
      </div>
      {p.status === "clarification" && !!p.inference?.choices?.length && (
        <section className="separated reply-choices">
          <h3>Suggested replies</h3>
          {canRevise && (
            <p className="fine">
              Choose a reply to edit before submitting a new version.
            </p>
          )}
          {p.inference.choices.map((choice, i) =>
            canRevise ? (
              <button
                key={i}
                type="button"
                className="btn secondary"
                onClick={() => revise(choice)}
              >
                {choice}
              </button>
            ) : (
              <p key={i}>{choice}</p>
            ),
          )}
        </section>
      )}
      {(!!p.ops.length || p.restoreHead !== undefined) &&
        p.status === "pending" &&
        !needsRefresh && (
          <button className="btn secondary" onClick={() => preview(p.id)}>
            Preview this request <Icon name="eye" />
          </button>
        )}
      {stale && (
        <p className="stale-explanation">
          {needsNewInterpretation
            ? "A linked source has changed. Review its current wording in a new proposal."
            : sourceChanged
              ? "A linked source has changed since this request was prepared."
              : "This request was prepared for an earlier workshop revision."}
        </p>
      )}
      {canRevise && (
        <div className="thread-actions">
          {interpretationError && (
            <button
              className="btn primary"
              onClick={() => revise(undefined, "structured")}
            >
              Choose the field and value
            </button>
          )}
          <button
            className={
              p.status === "clarification" || needsNewInterpretation
                ? "btn primary"
                : "link"
            }
            onClick={() => revise()}
          >
            {p.status === "clarification"
              ? "Answer clarification"
              : "Propose a revision"}
          </button>
          {((p.mode === "live" &&
            relevantPrice &&
            ["clarification", "unsupported", "error", "stale"].includes(
              p.status,
            )) ||
            p.mode === "scope check" ||
            p.priceConfirmation) && (
            <button
              className="btn secondary"
              onClick={() => revise(undefined, "price")}
            >
              Choose a quoted ticket price
            </button>
          )}
          {needsRefresh && canCarryForward && (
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
        </div>
      )}
      <section className="separated thread-discussion">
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
        <div className="wrap-links thread-disposition">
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
  showCurrent,
}: {
  s: Source;
  room: Room;
  send: Send;
  showCurrent: () => void;
}) {
  const [edit, setEdit] = useState<{ base: Source; text: string } | null>(null);
  const { run, working, error, clearError } = useFormAction();
  const current = room.sources.find((cur) => cur.id === s.id);
  const changed = current && edit && current.version !== edit.base.version;
  return (
    <div className="stack">
      <div className="spread">
        <span className="context-line">Shared source</span>
        <code>v{s.version}</code>
      </div>
      <h3>{s.title}</h3>
      {current && current.version !== s.version && (
        <Notice>
          This source has a newer version.{" "}
          <button className="link" onClick={showCurrent}>
            View current source (v{current.version})
          </button>
        </Notice>
      )}
      <blockquote>{s.text}</blockquote>
      <p className="fine">
        Source text supplies context. An organizer reviews proposed decisions
        separately.
      </p>
      {room.actor.role === "owner" &&
        !s.id.startsWith("request-") &&
        !s.id.startsWith("decision-") &&
        current &&
        (edit ? (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (changed) return;
              void run(async () => {
                await send("source", {
                  id: current.id,
                  title: edit.base.title,
                  text: edit.text,
                  version: edit.base.version,
                });
                setEdit(null);
              });
            }}
          >
            {changed && (
              <section className="revision-context">
                <h3>Someone saved a newer source</h3>
                <p>
                  Your draft started at v{edit.base.version}. Review the wording
                  saved in v{current.version} before combining your changes.
                </p>
                {s.version !== current.version && (
                  <blockquote>{current.text}</blockquote>
                )}
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => {
                    clearError();
                    setEdit({ ...edit, base: current });
                  }}
                >
                  Use v{current.version} as edit base
                </button>
              </section>
            )}
            {!changed && edit.base.version !== s.version && (
              <div>
                <strong>Editing from v{edit.base.version}</strong>
                <blockquote>{edit.base.text}</blockquote>
              </div>
            )}
            <label className="field">
              Revised source text
              <textarea
                required
                maxLength={1600}
                rows={4}
                value={edit.text}
                onChange={(e) => setEdit({ ...edit, text: e.target.value })}
              />
            </label>
            <button
              className="btn secondary"
              disabled={working || !!changed || edit.text === edit.base.text}
            >
              Save source version
            </button>
          </form>
        ) : (
          current.version === s.version && (
            <button
              className="btn secondary"
              onClick={() => setEdit({ base: s, text: s.text })}
            >
              Revise source
            </button>
          )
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
  previewSpec,
  thread,
  showPriceSource,
}: {
  room: Room;
  send: Send;
  done: (id: string) => void;
  target?: string;
  previewSpec?: Spec;
  thread: (id: string) => void;
  showPriceSource: (head: number) => void;
}) {
  const [restore, setRestore] = useState<number | null>(null),
    [reason, setReason] = useState("");
  const { run, working, error } = useFormAction();
  const fieldId = target?.startsWith("field.") ? target.slice(6) : undefined;
  const history = room.revisions.toReversed().flatMap((revision) => {
    const parent = room.revisions.find((r) => r.head === revision.parentHead);
    const change = fieldId
      ? questionChanges(parent?.spec, revision.spec).find(
          (c) => c.id === fieldId,
        )
      : undefined;
    if (fieldId && !change) return [];
    if (
      target &&
      !fieldId &&
      parent &&
      parent.spec[target as Target] === revision.spec[target as Target]
    )
      return [];
    return [{ revision, change }];
  });
  const fieldName =
    previewSpec?.fields.find((f) => f.id === fieldId)?.label ??
    history[0]?.change?.label;
  return (
    <div className="stack">
      {target && (
        <p className="context-line">
          Lineage for {fieldName || label[target as Target] || target}
        </p>
      )}
      {fieldId && !history.length && (
        <p className="fine">This question has no accepted revision yet.</p>
      )}
      {history.map(({ revision: r, change }) => (
        <article key={r.head} className="revision">
          <div className="spread">
            <b>Revision {r.head}</b>
            {r.head === room.head && <Status tone="good">Accepted head</Status>}
          </div>
          <h3>{change?.action ?? (r.summary || "Workshop configuration")}</h3>
          <p>{r.rationale}</p>
          {change ? (
            change.current && (
              <p className="meta">{change.current.options.join(" · ")}</p>
            )
          ) : (
            <div className="meta">
              {r.spec.capacity} places · {r.spec.freePlaces} free ·{" "}
              {money(r.spec.priceCents)} tickets · {money(r.spec.expenseCents)}{" "}
              cost
            </div>
          )}
          {target === "priceCents" && (
            <button className="link" onClick={() => showPriceSource(r.head)}>
              Read ticket decision source <Icon name="chev" size={12} />
            </button>
          )}
          {r.proposalIds?.map((id) => {
            const p = room.proposals.find((x) => x.id === id);
            return (
              p &&
              (fieldId ? (
                (p.restoreHead !== undefined ||
                  p.ops.some(
                    (o) => o.op === "addField" && o.field.id === fieldId,
                  )) && (
                  <button key={id} className="link" onClick={() => thread(id)}>
                    {p.author.name} · {shortTitle(p)}{" "}
                    <Icon name="chev" size={12} />
                  </button>
                )
              ) : (
                <p key={id} className="fine">
                  {p.author.name} requested {shortTitle(p).toLowerCase()}.
                </p>
              ))
            );
          })}
          {room.actor.role === "owner" && r.head !== room.head && (
            <button
              className="link revision-restore"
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
