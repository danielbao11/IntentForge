import { citationPassages } from "../packages/semantic-engine/citation-passages.ts";
import type { Op } from "../packages/semantic-engine/types.ts";
import { id, now, hash, derived, demand, type Store } from "./store.ts";
import {
  type State,
  type Actor,
  type Proposal,
  type Registration,
  checkVersionLineage,
  source,
  versions,
  dataSummary,
  emit,
  fingerprint,
} from "./model.ts";
import { prepare, type ReviewSelection } from "./review.ts";

import {
  humanPriceChoices,
  humanTicketUnit,
} from "../packages/semantic-engine/human-price.ts";

export type Body = Record<string, unknown>;
export function keys(b: Body, allowed: string[]) {
  demand(
    Object.keys(b).every((k) => allowed.includes(k)),
    422,
    "unknown_field",
    "The request contains an unsupported field.",
  );
}
export function txt(
  v: unknown,
  label: string,
  max = 600,
  layout: "line" | "document" = "line",
): string {
  // A pasted document may contain tabs, LF and CRLF. Keep its exact interior
  // bytes for versioned citations. Single-line identifiers and titles stay strict.
  const invalid =
    layout === "document"
      ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
      : /[\u0000-\u001f\u007f]/;
  demand(
    typeof v === "string" && v.trim() && v.length <= max && !invalid.test(v),
    422,
    "invalid_input",
    label + " is required and must fit within " + max + " characters.",
  );
  return v.trim();
}
export function strings(v: unknown, max: number): string[] {
  demand(
    Array.isArray(v) &&
      v.length <= max &&
      v.every((x) => typeof x === "string" && x.length <= 96) &&
      new Set(v).size === v.length,
    422,
    "invalid_input",
    "Expected a bounded list of distinct identifiers.",
  );
  return v;
}
export const canWrite = (actor: Actor) =>
  demand(
    actor.role !== "viewer",
    403,
    "permission_denied",
    "This session can inspect the room. An editor or organizer can make changes.",
  );
export const canDecide = (actor: Actor) =>
  demand(
    actor.role === "owner",
    403,
    "permission_denied",
    "Only the organizer can authorize this decision.",
  );
export const selKeys = [
  "proposalIds",
  "alternative",
  "alternativeValue",
  "rationale",
  "replacePrice",
];
export function selection(b: Body): ReviewSelection {
  const out: ReviewSelection = { proposalIds: strings(b.proposalIds, 3) };
  if (b.rationale !== undefined && b.rationale !== "")
    out.rationale = txt(b.rationale, "Rationale", 800);
  if (b.alternative !== undefined && b.alternative !== null) {
    demand(
      b.alternative === "price" ||
        b.alternative === "free" ||
        b.alternative === "expense",
      422,
      "invalid_alternative",
      "Choose a supported alternative.",
    );
    out.alternative = b.alternative;
  }
  if (b.alternativeValue !== undefined) {
    demand(
      out.alternative &&
        typeof b.alternativeValue === "number" &&
        Number.isSafeInteger(b.alternativeValue),
      422,
      "invalid_alternative",
      "A pinned value needs a selected alternative.",
    );
    out.alternativeValue = b.alternativeValue;
  }
  if (b.replacePrice !== undefined) {
    demand(
      typeof b.replacePrice === "boolean",
      422,
      "invalid_input",
      "Malformed replacement choice.",
    );
    out.replacePrice = b.replacePrice;
  }
  return out;
}
// Clients that began a draft against a visible room send the exact revision
// and source versions they reviewed. Check them before creating a request.
export function checkDraftContext(s: State, body: Body, sourceIds: string[]) {
  demand(
    body.baseHead === undefined || body.baseHead === s.head,
    409,
    "stale_proposal",
    "The accepted workshop changed. Review the new revision.",
  );
  if (body.sourceVersions !== undefined)
    demand(
      fingerprint(body.sourceVersions) === fingerprint(versions(s, sourceIds)),
      409,
      "stale_source",
      "A source changed while you were drafting. Review its current wording.",
    );
}
export function lookup(s: State, k: unknown) {
  const p = s.proposals.find((x) => x.id === k);
  demand(p, 404, "proposal_missing", "Choose an existing proposal.");
  return p;
}
function newProposal(
  s: State,
  actor: Actor,
  props: Partial<Proposal> & Pick<Proposal, "request" | "ops" | "sourceIds">,
) {
  demand(
    s.proposals.length < 96,
    429,
    "room_full",
    "This room has reached its proposal limit. Open a fresh workshop.",
  );
  const p: Proposal = {
    id: id(),
    author: actor,
    baseHead: s.head,
    interpretation: props.request,
    status: "pending",
    mode: "structured",
    createdAt: now(),
    ...props,
    sourceVersions: versions(s, props.sourceIds),
  };
  s.proposals.push(p);
  return p;
}
function contributorCitation(
  s: State,
  b: Body,
  src: string[],
  request: string,
  parent?: Proposal,
) {
  demand(
    b.citation && typeof b.citation === "object" && !Array.isArray(b.citation),
    422,
    "invalid_citation",
    "Select a source passage.",
  );
  demand(
    Number.isSafeInteger(b.baseHead) &&
      b.sourceVersions &&
      typeof b.sourceVersions === "object",
    422,
    "missing_context",
    "A citation needs the reviewed workshop and source versions.",
  );
  const citation = b.citation as Body;
  keys(citation, ["sourceId", "quote"]);
  const fromRequest = citation.sourceId === "@request";
  const doc = s.sources.find(
    (item) => src.includes(item.id) && item.id === citation.sourceId,
  );
  const content = fromRequest ? request : doc?.text;
  demand(
    content &&
      typeof citation.quote === "string" &&
      citationPassages(content).includes(citation.quote),
    422,
    "invalid_citation",
    "Choose a complete passage from the request or a linked source.",
  );
  if (doc) return { sourceId: doc.id, quote: citation.quote };
  const pinned = parent?.sourceIds
    .map((id) => s.sources.find((item) => item.id === id))
    .find((item) => item?.id.startsWith("request-") && item.text === request);
  const original =
    pinned ?? source("request-" + id(), 1, "Original request", request);
  if (!pinned) {
    s.sources.push(original);
    s.sourceHistory.push(original);
  }
  return { sourceId: original.id, quote: citation.quote };
}

export function closedVersion(p: Proposal) {
  return ["applied", "rejected", "superseded"].includes(p.status);
}
export function mayRevise(s: State, actor: Actor, p: Proposal) {
  demand(
    actor.role === "owner" || p.author.id === actor.id,
    403,
    "permission_denied",
    "Only the requester or organizer can replace this version.",
  );
  demand(
    !closedVersion(p),
    409,
    "closed_proposal",
    "This request is already closed.",
  );
  checkVersionLineage(s, p);
}
// Retire unfinished branches when an intent is replaced, withdrawn or applied.
// The accepted successor and every historical version remain in the room.
function closeVersion(
  s: State,
  p: Proposal,
  status: "superseded" | "applied" | "rejected",
  successor?: Proposal,
) {
  p.status = status;
  if (successor) p.supersededBy = successor.id;
  for (const child of s.proposals) {
    if (child.parentId === p.id && child !== successor && !closedVersion(child))
      closeVersion(s, child, "superseded");
  }
}
export function activateRevision(s: State, version: Proposal) {
  let child = version;
  while (child.parentId) {
    const parent = lookup(s, child.parentId);
    if (closedVersion(parent)) break;
    closeVersion(s, parent, "superseded", child);
    child = parent;
  }
}
export function command(
  store: Store,
  s: State,
  actor: Actor,
  route: string,
  b: Body,
  key: string,
  token: string,
) {
  canWrite(actor);
  switch (route) {
    case "register": {
      keys(b, ["name", "ticketTier", "answers", "head", "quotedPriceCents"]);
      demand(
        s.registrations.length < 512,
        429,
        "room_full",
        "The room has reached its registration limit.",
      );
      demand(
        b.ticketTier === "free" || b.ticketTier === "paid",
        422,
        "invalid_input",
        "Choose the free or paid ticket tier.",
      );
      const price = b.ticketTier === "free" ? 0 : s.spec.priceCents;
      demand(
        b.head === s.head && b.quotedPriceCents === price,
        409,
        "terms_changed",
        "The form or quote has changed. Review the latest terms before registering.",
      );
      const answers = b.answers ?? {};
      demand(
        typeof answers === "object" && !Array.isArray(answers),
        422,
        "invalid_input",
        "Expected a set of form answers.",
      );
      const normalized: Record<string, string> = {};
      for (const [name, value] of Object.entries(answers)) {
        const field = s.spec.fields.find((x) => x.id === name);
        demand(
          field &&
            typeof value === "string" &&
            (value === "" || field.options.includes(value)),
          422,
          "invalid_answer",
          "A dropdown answer does not match the current form.",
        );
        if (value) normalized[name] = value;
      }
      const d = dataSummary(s),
        free = b.ticketTier === "free";
      const available = free
        ? s.spec.freePlaces - d.freeConfirmed
        : s.spec.capacity - s.spec.freePlaces - d.paidConfirmed;
      const row: Registration = {
        id: id(),
        name: txt(b.name, "Fictional name", 80),
        ticketTier: b.ticketTier,
        quotedPriceCents: price,
        creationRevision: s.head,
        dataVersion: ++s.dataVersion,
        createdAt: now(),
        requestKey: key,
        status: available > 0 ? "confirmed" : "waitlisted",
        answers: normalized,
      };
      s.registrations.push(row);
      emit(store, s, "registration.created", {
        registration: row,
        dataVersion: s.dataVersion,
      });
      return { registration: row };
    }
    case "confirmprice": {
      keys(b, [
        "request",
        "parentId",
        "sourceIds",
        "sourceId",
        "quote",
        "literal",
        "baseHead",
        "sourceVersions",
        "assignIndividualRate",
      ]);
      const parent =
        b.parentId === undefined ? undefined : lookup(s, b.parentId);
      if (parent) mayRevise(s, actor, parent);
      const request = txt(b.request, "Original request", 800);
      demand(
        !parent || request === parent.request,
        409,
        "original_request_changed",
        "This confirmation must preserve the original request.",
      );
      const linked = strings(b.sourceIds, 6);
      demand(
        linked.length &&
          linked.every((id) => !id.startsWith("request-")) &&
          (!parent ||
            parent.sourceIds.every(
              (id) => id.startsWith("request-") || linked.includes(id),
            )),
        422,
        "source_missing",
        "Keep the documents linked to the original request.",
      );
      demand(
        Number.isSafeInteger(b.baseHead) &&
          b.sourceVersions &&
          typeof b.sourceVersions === "object",
        422,
        "missing_context",
        "Choose a price from the reviewed workshop and source versions.",
      );
      checkDraftContext(s, b, linked);
      const evidence =
        b.sourceId === "@request"
          ? { text: request }
          : s.sources.find(
              (doc) => doc.id === b.sourceId && linked.includes(doc.id),
            );
      const selected =
        evidence &&
        humanPriceChoices(evidence.text, { allowOlderLabels: true }).find(
          (option) => option.quote === b.quote && option.literal === b.literal,
        );
      demand(
        selected,
        422,
        "unquoted_price",
        "Select a complete USD amount and passage from the reviewed source.",
      );
      const sourceUnit = humanTicketUnit(
        evidence.text,
        selected.quote,
        selected.cents,
      );
      demand(
        sourceUnit
          ? b.assignIndividualRate === true
          : b.assignIndividualRate === undefined,
        422,
        "review_ticket_unit",
        "Confirm that you are proposing a new rate for one attendee using the amount from this passage.",
      );
      const pinned = parent?.sourceIds
        .map((id) => s.sources.find((doc) => doc.id === id))
        .find((doc) => doc?.id.startsWith("request-") && doc.text === request);
      const original =
        pinned ?? source("request-" + id(), 1, "Original request", request);
      if (!pinned) {
        s.sources.push(original);
        s.sourceHistory.push(original);
      }
      const p = newProposal(s, actor, {
        request,
        ops: [{ op: "set", target: "priceCents", value: selected.cents }],
        sourceIds: [...linked, original.id],
        ...(parent ? { parentId: parent.id } : {}),
        anchors: [
          {
            sourceId:
              b.sourceId === "@request" ? original.id : String(b.sourceId),
            quote: selected.quote,
          },
        ],
        priceConfirmation: {
          literal: selected.literal,
          previousCents: s.spec.priceCents,
          ...(sourceUnit ? { assignedIndividualRateFrom: sourceUnit } : {}),
        },
        interpretation: sourceUnit
          ? actor.name +
            " proposed " +
            selected.literal +
            " as a new individual rate. The source passage " +
            (sourceUnit === "group"
              ? "quotes a group price."
              : "leaves the ticket unit open.")
          : actor.name +
            " selected " +
            selected.literal +
            " from the cited passage for one future paid ticket.",
      });
      prepare(s, { proposalIds: [p.id] });
      activateRevision(s, p);
      emit(store, s, "proposal.created", {
        proposalId: p.id,
        author: actor,
        mode: p.mode,
        parentId: parent?.id ?? null,
      });
      return { proposalId: p.id };
    }
    case "propose": {
      keys(b, [
        "request",
        "ops",
        "sourceIds",
        "parentId",
        "preset",
        "baseHead",
        "sourceVersions",
        "citation",
      ]);
      const src =
        b.sourceIds === undefined ? ["brief"] : strings(b.sourceIds, 6);
      demand(
        src.length,
        422,
        "source_missing",
        "Choose a versioned source for this request.",
      );
      checkDraftContext(s, b, src);
      let ops = b.ops as Op[],
        status = "pending",
        interpretation: string | undefined;
      if (b.preset !== undefined) {
        demand(
          b.ops === undefined,
          422,
          "invalid_input",
          "Choose a structured edit or a curated request.",
        );
        if (b.preset === "experience")
          ops = [
            {
              op: "addField",
              field: {
                id: "experience",
                label: "Experience level",
                kind: "select",
                required: false,
                options: ["Beginner", "Some experience", "Advanced"],
              },
            },
          ];
        else if (b.preset === "clarify") {
          ops = [];
          status = "clarification";
          interpretation = "How many free places should the workshop reserve?";
        } else if (b.preset === "unsupported") {
          ops = [];
          status = "unsupported";
          interpretation =
            "This workshop supports registration and planning. External payments and messages are outside its scope.";
        } else demand(false, 422, "invalid_preset", "Unknown curated request.");
      }
      const request =
        b.request === undefined && b.preset === "experience"
          ? "Add an optional experience-level dropdown."
          : txt(b.request, "Request", 800);
      const parent =
        b.parentId === undefined ? undefined : lookup(s, b.parentId);
      if (parent) mayRevise(s, actor, parent);
      demand(
        b.citation === undefined || status === "pending",
        422,
        "invalid_citation",
        "Only a pending workshop edit can carry a contributor citation.",
      );
      const cited =
        b.citation === undefined
          ? undefined
          : contributorCitation(s, b, src, request, parent);
      const p = newProposal(s, actor, {
        request,
        interpretation: interpretation ?? request,
        ops,
        sourceIds: cited ? [...new Set([...src, cited.sourceId])] : src,
        ...(cited ? { anchors: [cited] } : {}),
        status,
        mode: b.preset ? "curated" : "structured",
        ...(parent ? { parentId: parent.id } : {}),
      });
      if (status === "pending") prepare(s, { proposalIds: [p.id] });
      activateRevision(s, p);
      emit(store, s, "proposal.created", {
        proposalId: p.id,
        actor: actor.id,
        parentId: parent?.id ?? null,
      });
      return { proposalId: p.id };
    }
    case "refresh": {
      keys(b, ["proposalId"]);
      const old = lookup(s, b.proposalId);
      mayRevise(s, actor, old);
      demand(
        old.ops.length || old.restoreHead !== undefined,
        422,
        "clarification_needed",
        "Submit a clarified proposal with specific changes.",
      );
      demand(
        !old.priceConfirmation,
        409,
        "price_review_required",
        "Choose the cited price again against the current workshop and sources.",
      );
      if (
        old.anchors?.length ||
        old.mode === "live" ||
        old.mode === "explicit directive"
      )
        demand(
          fingerprint(old.sourceVersions) ===
            fingerprint(versions(s, old.sourceIds)),
          409,
          "stale_source",
          "A source changed. Submit a revised request using the current source before reviewing these changes.",
        );
      const p = newProposal(s, actor, {
        request: old.request,
        interpretation:
          "Carried forward for review by " +
          actor.name +
          " from an earlier request.",
        sourceIds: old.sourceIds,
        ...(old.mode === "structured" && old.anchors?.length
          ? { anchors: old.anchors }
          : {}),
        ops: old.ops,
        parentId: old.id,
        mode: "structured",
        rationale: old.rationale,
        ...(old.restoreHead === undefined
          ? {}
          : { restoreHead: old.restoreHead }),
      });
      prepare(s, { proposalIds: [p.id] });
      activateRevision(s, p);
      emit(store, s, "proposal.refreshed", {
        proposalId: p.id,
        parentId: old.id,
      });
      return { proposalId: p.id };
    }
    case "comment":
    case "reject": {
      if (route === "reject") keys(b, ["proposalId", "reason"]);
      else keys(b, ["proposalId", "kind", "text"]);
      const p = lookup(s, b.proposalId);
      demand(
        s.comments.length < 256,
        429,
        "room_full",
        "The discussion has reached its limit.",
      );
      let kind = "rejection";
      if (route === "reject") {
        mayRevise(s, actor, p);
        closeVersion(s, p, "rejected");
      } else {
        kind = String(b.kind);
        demand(
          ["comment", "question", "objection", "resolution"].includes(kind),
          422,
          "invalid_input",
          "Choose a discussion action.",
        );
      }
      const entry = {
        id: id(),
        proposalId: p.id,
        author: actor,
        kind,
        text: txt(route === "reject" ? b.reason : b.text, "Comment", 800),
        createdAt: now(),
      };
      s.comments.push(entry);
      emit(store, s, "discussion.added", {
        commentId: entry.id,
        proposalId: p.id,
        kind,
      });
      return { proposalId: p.id, commentId: entry.id };
    }
    case "source": {
      canDecide(actor);
      keys(b, ["id", "title", "text", "version"]);
      const key = txt(b.id, "Source ID", 48);
      demand(
        /^[a-z][a-z0-9-]*$/.test(key) &&
          !Object.hasOwn(Object.prototype, key) &&
          !key.startsWith("decision-") &&
          !key.startsWith("request-"),
        422,
        "invalid_input",
        "Choose a short source identifier.",
      );
      const old = s.sources.find((x) => x.id === key);
      demand(
        old ? old.version === b.version : b.version === 0,
        409,
        "stale_source",
        "The source version has changed.",
      );
      demand(
        s.sourceHistory.length < 96 &&
          (old ||
            s.sources.filter(
              (x) =>
                !x.id.startsWith("decision-") && !x.id.startsWith("request-"),
            ).length < 8),
        429,
        "room_full",
        "The room has reached its source limit.",
      );
      const next = source(
        key,
        (old?.version ?? 0) + 1,
        txt(b.title, "Title", 80),
        txt(b.text, "Source text", 1600, "document"),
      );
      s.sources = s.sources.filter((x) => x.id !== key).concat(next);
      s.sourceHistory.push(next);
      emit(store, s, "source.revised", {
        sourceId: key,
        version: next.version,
      });
      return { sourceId: key, version: next.version };
    }
    case "restore": {
      canDecide(actor);
      keys(b, ["head", "rationale"]);
      const revision = s.revisions.find((x) => x.head === b.head);
      demand(
        revision && revision.head !== s.head,
        422,
        "invalid_input",
        "Choose an earlier accepted revision.",
      );
      const rationale = txt(b.rationale, "Restoration rationale", 800);
      const p = newProposal(s, actor, {
        request: "Restore configuration from revision " + revision.head,
        restoreHead: revision.head,
        ops: [],
        sourceIds: ["brief"],
        rationale,
      });
      prepare(s, { proposalIds: [p.id], rationale });
      emit(store, s, "restoration.proposed", {
        proposalId: p.id,
        restoredFrom: revision.head,
      });
      return { proposalId: p.id };
    }
    case "approve": {
      canDecide(actor);
      keys(b, [...selKeys, "candidateHash", "evidenceHash"]);
      const selected = selection(b),
        review = prepare(s, selected);
      demand(
        review.view.candidateHash === b.candidateHash &&
          review.view.evidenceHash === b.evidenceHash,
        409,
        "stale_evidence",
        "The preview has changed. Recheck current evidence and approve again.",
      );
      demand(
        review.view.ok,
        422,
        "requirement_failed",
        "The candidate violates an accepted decision. Inspect the consequence and choose an alternative.",
      );
      demand(
        !(review.decision || selected.alternative) ||
          review.selection.rationale,
        422,
        "rationale_required",
        "Explain the decision before authorizing this alternative.",
      );
      demand(
        s.approvals.length < 128,
        429,
        "room_full",
        "The room has reached its review limit.",
      );
      const approval = {
        id: id(),
        actor,
        selection: review.selection,
        candidateHash: review.view.candidateHash,
        evidenceHash: review.view.evidenceHash,
        time: now(),
        input: review.input,
        witness: review.result.witness,
      };
      s.approvals.push(approval);
      emit(store, s, "candidate.approved", {
        approvalId: approval.id,
        candidateHash: approval.candidateHash,
        evidenceHash: approval.evidenceHash,
      });
      return { approvalId: approval.id };
    }
    case "apply": {
      canDecide(actor);
      keys(b, ["approvalId", "candidateHash", "evidenceHash"]);
      const a = s.approvals.find((x) => x.id === b.approvalId);
      demand(
        a &&
          a.actor.id === actor.id &&
          !a.applied &&
          a.candidateHash === b.candidateHash &&
          a.evidenceHash === b.evidenceHash,
        409,
        "invalid_approval",
        "This approval does not authorize the requested candidate.",
      );
      const r = prepare(s, a.selection);
      const dollars = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
      }).format(r.result.witness.balanceCents / 100);
      demand(
        r.view.candidateHash === a.candidateHash &&
          r.view.evidenceHash === a.evidenceHash,
        409,
        "stale_evidence",
        "Evidence changed. This exact candidate now models " +
          dollars +
          " at full capacity. Review again.",
      );
      demand(
        r.view.ok,
        422,
        "requirement_failed",
        "The complete candidate no longer satisfies the accepted decisions.",
      );
      const prior = s.head;
      s.head++;
      s.spec = r.result.spec;
      const rationale =
        a.selection.rationale ??
        lookup(s, a.selection.proposalIds[0]).rationale ??
        "Accepted the reviewed request.";
      const revisionSources = { ...r.input.sourceVersions };
      if (r.decision) {
        const oldPrice = (s.rules.price.valueCents / 100).toFixed(2);
        const newPrice = (r.decision.valueCents / 100).toFixed(2);
        const ref = source(
          "decision-" + s.head,
          1,
          "Ticket price decision · revision " + s.head,
          "Replace the $" +
            oldPrice +
            " ticket with a $" +
            newPrice +
            " ticket. " +
            rationale,
        );
        s.sources.push(ref);
        s.sourceHistory.push(ref);
        revisionSources[ref.id] = ref.version;
        s.rules = {
          ...s.rules,
          price: {
            ...s.rules.price,
            sourceId: ref.id,
            version: s.rules.price.version + 1,
            valueCents: r.decision.valueCents,
          },
        };
      }
      const restored = lookup(s, a.selection.proposalIds[0]).restoreHead;
      const revision = {
        head: s.head,
        parentHead: prior,
        summary:
          restored !== undefined
            ? "Restored revision " + restored
            : a.selection.alternative
              ? "Resolved the combined requests"
              : lookup(s, a.selection.proposalIds[0]).request,
        spec: s.spec,
        rules: s.rules,
        rationale,
        proposalIds: a.selection.proposalIds,
        approvalId: a.id,
        candidateHash: a.candidateHash,
        evidenceHash: a.evidenceHash,
        sourceVersions: revisionSources,
        actor,
        createdAt: now(),
        ...(restored === undefined ? {} : { restoredFrom: restored }),
      };
      for (const pid of a.selection.proposalIds)
        closeVersion(s, lookup(s, pid), "applied");
      s.revisions.push(revision);
      a.applied = s.head;
      emit(store, s, "revision.applied", { revision });
      return { head: s.head, revision };
    }
    case "invite": {
      canDecide(actor);
      keys(b, ["role", "name"]);
      demand(
        b.role === "editor" || b.role === "viewer",
        422,
        "invalid_input",
        "Choose editor or viewer access.",
      );
      s.invites = s.invites.filter((x) => x.expiresAt > now());
      demand(
        s.invites.length < 12 && s.sessions.length < 16,
        429,
        "room_full",
        "The room has reached its session or invitation limit.",
      );
      const capability = derived(token, "invite/" + s.roomId + "/" + key);
      const invite = {
        id: id(),
        hash: hash(capability),
        role: b.role,
        name: txt(b.name, "Fictional collaborator name", 64),
        expiresAt: Math.min(s.expiresAt, now() + 600000),
      } as const;
      s.invites.push(invite);
      emit(store, s, "invite.created", {
        inviteId: invite.id,
        role: invite.role,
      });
      // Idempotency stores only this descriptor. The HTTP adapter derives the secret for delivery.
      return { inviteId: invite.id, expiresAt: invite.expiresAt };
    }
    case "revoke": {
      canDecide(actor);
      keys(b, ["id"]);
      demand(
        b.id !== actor.id &&
          (s.invites.some((x) => x.id === b.id) ||
            s.sessions.some((x) => x.actor.id === b.id)),
        404,
        "session_missing",
        "Choose an active invitation or another session.",
      );
      s.invites = s.invites.filter((x) => x.id !== b.id);
      s.sessions = s.sessions.filter((x) => x.actor.id !== b.id);
      emit(store, s, "access.revoked", { id: b.id });
      return { revoked: true };
    }
    default:
      demand(false, 404, "not_found", "Unknown room action.");
  }
}
