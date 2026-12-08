import {
  check,
  defaultSpec,
  initialRules,
  summarize,
  canonical,
} from "../packages/semantic-engine/index.ts";
import { demand, hash, id, now, ROOM_TTL, type Store } from "./store.ts";
import { adoptedSource } from "../packages/semantic-engine/rule-source.ts";

export type Spec = ReturnType<typeof defaultSpec>;
export type Rules = ReturnType<typeof initialRules>;
type Input = Parameters<typeof check>[0];
export type Op = Input["proposals"][number]["ops"][number];
export type Role = "owner" | "editor" | "viewer";
export type Actor = { id: string; name: string; role: Role };
export type BoundSource = {
  id: string;
  version: number;
  title: string;
  text: string;
  hash: string;
};
export type Proposal = {
  id: string;
  author: Actor;
  baseHead: number;
  sourceIds: string[];
  sourceVersions: Record<string, number>;
  ops: Op[];
  request: string;
  interpretation: string;
  mode:
    | "curated"
    | "structured"
    | "live"
    | "scope check"
    | "explicit directive";
  status: string;
  supersededBy?: string;
  createdAt: number;
  parentId?: string;
  restoreHead?: number;
  rationale?: string;
  anchors?: { sourceId: string; quote: string }[];
  priceConfirmation?: {
    literal: string;
    previousCents: number;
    assignedIndividualRateFrom?: "group" | "unclear";
  };
  inference?: Record<string, unknown>;
};
export type Registration = {
  id: string;
  name: string;
  ticketTier: "free" | "paid";
  status: "confirmed" | "waitlisted";
  quotedPriceCents: number;
  creationRevision: number;
  dataVersion: number;
  answers: Record<string, string>;
  createdAt: number;
  requestKey: string;
};
export type Revision = {
  head: number;
  parentHead: number | null;
  spec: Spec;
  rules: Rules;
  summary: string;
  rationale: string;
  proposalIds: string[];
  createdAt: number;
  approvalId?: string;
  candidateHash?: string;
  evidenceHash?: string;
  restoredFrom?: number;
  sourceVersions: Record<string, number>;
  actor: Actor;
};
export type Session = {
  hash: string;
  actor: Actor;
  bootstrap?: { keyHash: string; inviteHash: string };
};
type Invite = {
  id: string;
  hash: string;
  role: "editor" | "viewer";
  name: string;
  expiresAt: number;
};
export type Comment = {
  id: string;
  proposalId: string;
  author: Actor;
  kind: string;
  text: string;
  createdAt: number;
};
type Approval = {
  id: string;
  actor: Actor;
  selection: Selection;
  candidateHash: string;
  evidenceHash: string;
  time: number;
  applied?: number;
};
export type State = {
  roomId: string;
  expiresAt: number;
  seq: number;
  head: number;
  dataVersion: number;
  spec: Spec;
  rules: Rules;
  sources: BoundSource[];
  sourceHistory: BoundSource[];
  proposals: Proposal[];
  comments: Comment[];
  registrations: Registration[];
  revisions: Revision[];
  sessions: Session[];
  invites: Invite[];
  approvals: Approval[];
};
export type Selection = {
  proposalIds: string[];
  alternative?: "price" | "free" | "expense";
  rationale?: string;
};
export const owner = {
  id: "organizer",
  name: "Organizer",
  role: "owner",
} as const;
const maya = { id: "guided-maya", name: "Maya", role: "editor" } as const;
const leo = { id: "guided-leo", name: "Leo", role: "editor" } as const;
export function source(
  id: string,
  version: number,
  title: string,
  text: string,
): BoundSource {
  return { id, version, title, text, hash: hash(text) };
}
export function versions(s: State, ids: string[]) {
  const result: Record<string, number> = {};
  for (const key of new Set([
    s.rules.budget.sourceId,
    s.rules.price.sourceId,
    ...ids,
  ])) {
    const src = s.sources.find((x) => x.id === key);
    demand(
      src,
      422,
      "source_unknown",
      "The source reference is outside this room.",
    );
    result[key] = src.version;
  }
  return result;
}
export function checkVersionLineage(s: State, version: Proposal) {
  // Older room snapshots can contain multiple pending children of a single
  // superseded request, without a recorded winner. Require a fresh request
  // when history cannot identify a unique active branch.
  let current = version;
  while (current.parentId) {
    const parent = s.proposals.find((item) => item.id === current.parentId);
    demand(
      parent,
      409,
      "closed_proposal",
      "The earlier request is unavailable.",
    );
    const conflictingSibling =
      parent.status === "superseded" &&
      !parent.supersededBy &&
      s.proposals.some(
        (other) =>
          other.parentId === parent.id &&
          other.id !== current.id &&
          ["pending", "applied"].includes(other.status),
      );
    demand(
      parent.status !== "rejected" &&
        parent.status !== "applied" &&
        (!parent.supersededBy || parent.supersededBy === current.id) &&
        !conflictingSibling,
      409,
      "closed_proposal",
      "This branch was closed or has competing historical versions. Submit a fresh request using the current sources.",
    );
    current = parent;
  }
}
export function reviewedRules(s: State): Rules {
  const pin = (key: keyof Rules) => {
    const ref = adoptedSource(s.revisions, s.sourceHistory, key, s.rules[key]);
    demand(
      ref,
      409,
      "rule_source_unavailable",
      "The source version that authorized the accepted decision is unavailable.",
    );
    return ref.version;
  };
  return {
    budget: { ...s.rules.budget, sourceVersion: pin("budget") },
    price: { ...s.rules.price, sourceVersion: pin("price") },
  };
}
export const EVENT_ADMISSION_LIMIT = 1000;
function encodeSnapshot(s: State) {
  const state = JSON.stringify(s);
  // An already admitted provider task can still append its completion event
  // after the room fills. Budget the full width of the room's event cursor.
  const cursorHeadroom = Math.max(
    0,
    String(EVENT_ADMISSION_LIMIT).length - String(s.seq).length,
  );
  return Buffer.byteLength(state) + cursorHeadroom <= 900000
    ? state
    : undefined;
}
export function fitsAfterEvent(s: State) {
  return encodeSnapshot({ ...s, seq: s.seq + 1 }) !== undefined;
}
export function save(store: Store, s: State) {
  const state = encodeSnapshot(s);
  demand(
    state !== undefined,
    429,
    "room_full",
    "This room has reached its storage limit. Open a fresh workshop.",
  );
  store.rows(
    "INSERT INTO rooms(room,expires,state) VALUES(?,?,?) ON CONFLICT(room) DO UPDATE SET state=excluded.state",
    s.roomId,
    s.expiresAt,
    state,
  );
}
export function load(store: Store, room: string): State {
  const record = store.rows(
    "SELECT expires,state FROM rooms WHERE room=?",
    room,
  )[0];
  demand(
    record && Number(record.expires) > now(),
    410,
    "room_expired",
    "This room has expired or is unavailable. Open a new fictional workshop.",
  );
  return JSON.parse(String(record.state));
}
export function emit(
  store: Store,
  s: State,
  type: string,
  details: Record<string, unknown>,
) {
  const event = { seq: ++s.seq, type, createdAt: now(), ...details };
  store.rows(
    "INSERT INTO events(room,seq,event) VALUES(?,?,?)",
    s.roomId,
    s.seq,
    JSON.stringify(event),
  );
}
export function seed(
  store: Store,
  roomId: string,
  token: string,
  expiresAt = now() + ROOM_TTL,
) {
  const time = now(),
    spec = defaultSpec(),
    rules = initialRules();
  const sources = [
    source(
      "brief",
      1,
      "Workshop brief",
      "The workshop has 40 places, including 8 free places. Set paid tickets at $25. Modeled ticket revenue at full capacity must cover planned costs.",
    ),
    source(
      "access-note",
      1,
      "Access request",
      "Could we make the workshop more accessible? Reserve 12 free places for this workshop.",
    ),
    source(
      "cost-note",
      1,
      "Expense update",
      "The updated workshop expense is $750. Please revise the plan.",
    ),
  ];
  const s: State = {
    roomId,
    expiresAt,
    head: 1,
    dataVersion: 0,
    seq: 0,
    spec,
    rules,
    sources,
    sourceHistory: [...sources],
    proposals: [],
    comments: [],
    registrations: [],
    revisions: [],
    sessions: [{ hash: hash(token), actor: { ...owner } }],
    invites: [],
    approvals: [],
  };
  const seedRequest = (
    id: string,
    actor: Actor,
    request: string,
    status: string,
    sourceId: string,
    ops: Op[],
    parentId?: string,
  ): Proposal => ({
    id,
    author: actor,
    baseHead: 1,
    sourceIds: [sourceId],
    sourceVersions: versions(s, [sourceId]),
    ops,
    request,
    interpretation: request,
    mode: "curated",
    status,
    createdAt: time,
    parentId,
  });
  s.proposals.push(
    seedRequest(
      "maya-question",
      maya,
      "Could we make the workshop more accessible?",
      "superseded",
      "access-note",
      [],
    ),
    seedRequest(
      "maya-access",
      maya,
      "Reserve 12 free places for this workshop.",
      "pending",
      "access-note",
      [{ op: "set", target: "freePlaces", value: 12 }],
      "maya-question",
    ),
    seedRequest(
      "leo-cost",
      leo,
      "Update the planned workshop expense to $750.",
      "pending",
      "cost-note",
      [{ op: "set", target: "expenseCents", value: 75000 }],
    ),
  );
  for (const [proposalId, actor, kind, text] of [
    [
      "maya-question",
      maya,
      "comment",
      "Could we make the workshop more accessible?",
    ],
    [
      "maya-question",
      owner,
      "question",
      "How many free places should we reserve?",
    ],
    [
      "maya-access",
      maya,
      "resolution",
      "Twelve free places. Keep the total workshop capacity at 40.",
    ],
  ] as const)
    s.comments.push({
      id: id(),
      proposalId,
      author: actor,
      kind,
      text,
      createdAt: time,
    });
  s.revisions.push({
    head: 1,
    parentHead: null,
    spec,
    rules,
    summary: "Workshop opened",
    rationale: "Initial fictional team brief",
    proposalIds: [],
    createdAt: time,
    sourceVersions: versions(s, []),
    actor: { ...owner },
  });
  emit(store, s, "room.created", { revision: s.revisions[0] });
  save(store, s);
}
export const dataSummary = (s: State) =>
  summarize(s.registrations, s.dataVersion);
export function problemFreeCheck(input: Input) {
  try {
    return check(input);
  } catch (e) {
    demand(
      false,
      422,
      "invalid_proposal",
      e instanceof Error ? e.message : "Unsupported change.",
    );
  }
}
export const fingerprint = (value: unknown) => hash(canonical(value));
