import assert from "node:assert/strict";
import test from "node:test";
import { defaultSpec } from "../packages/semantic-engine/index.ts";
import {
  assignedWorkshopField,
  conflictsWithRequestedField,
} from "../server/field-assignment.ts";
import { namedFinalValue } from "../server/final-workshop-value.ts";
import {
  currentCapacityDecision,
  unresolvedCapacityEdit,
} from "../server/capacity-decision.ts";
import { createApi } from "./authority-client.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";

const spec = defaultSpec();
const source = (text: string) => ({
  id: "request-assignment",
  text,
  version: 2,
});
const read = (text: string) =>
  assignedWorkshopField(text, [source(text)], spec);
test("one affirmative named setting with a typed value and compatible context supplies a pending edit with the full request citation", () => {
  const examples = [
    [
      "Please reserve 18 sponsored spots within the current workshop capacity.",
      "freePlaces",
      18,
    ],
    [
      "Use $874.19 for the overall session expense. The earlier planning figure is obsolete.",
      "expenseCents",
      87419,
    ],
    [
      "The room includes free and paid seats. Cap total registration at 71.",
      "capacity",
      71,
    ],
    [
      "Set the public workshop name to “Bread & Salt”. The coordinator approved the wording.",
      "title",
      "Bread & Salt",
    ],
  ] as const;
  for (const [text, target, value] of examples) {
    const proposal = read(text);
    if (text.startsWith("The room")) {
      assert.equal(proposal, undefined);
      continue;
    }
    assert.deepEqual(proposal?.ops, [{ op: "set", target, value }], text);
    assert.deepEqual(proposal?.refs, [
      { sourceId: source(text).id, quote: text },
    ]);
  }
  const count =
    "Cap total registration at 71, including both free and paid places.";
  assert.deepEqual(read(count)?.ops, [
    { op: "set", target: "capacity", value: 71 },
  ]);
});

test("bounded assignments abstain on alternative quantities, direction errors, partial expense, scope, extra edits and unsupported form requirements", () => {
  const requests = [
    "Set the workshop expense to $510 if the deposit clears.",
    "Use 19 as the free-place allocation for staff.",
    "Lower the total capacity to 81.",
    "Set our planned expense to USD 50 per person.",
    "Use $51 for the cost.",
    "Register 55 for the workshop.",
    "Set the registration to 53.",
    "Set the workshop capacity to 53. Also require a mailing address.",
    "Set the workshop capacity to 53. Use 44 instead.",
    "Please reserve 17 free places for printing staff.",
    "Add an optional registration dropdown. Use ID sit, label Seat, and options Front, Back for members only.",
    "Set the public workshop title to “Ocean”. Only use that wording for sponsors.",
    "Update the entire planned workshop budget to €399.",
    "Review the whole session expense of $702.16.",
  ];
  for (const text of requests) assert.equal(read(text), undefined, text);
  const q = "Use $650.12 for the overall workshop expense.";
  assert.equal(
    assignedWorkshopField(
      q,
      [{ id: "schedule", text: "Region B only." }, source(q)],
      spec,
    ),
    undefined,
  );
  assert.equal(
    assignedWorkshopField(q, [{ ...source(q), truncated: true }], spec),
    undefined,
  );
});

test("an explicitly provided dropdown identity, label and option sequence must exactly survive source interpretation", () => {
  const q =
    "The organizer approved this extra registration dropdown: give it ID cl, label Clay finish, options Satin, Matte, Gloss in that order, and make the answer optional.";
  const field = {
    id: "cl",
    label: "Clay finish",
    kind: "select" as const,
    required: false as const,
    options: ["Satin", "Matte", "Gloss"],
  };
  assert.deepEqual(read(q)?.ops, [{ op: "addField", field }]);
  assert.equal(conflictsWithRequestedField(q, field), false);
  for (const bad of [
    { ...field, id: "clay-finish" },
    { ...field, label: "Clay surface" },
    { ...field, options: ["Matte", "Satin", "Gloss"] },
    { ...field, options: ["Satin", "Matte"] },
  ])
    assert.equal(conflictsWithRequestedField(q, bad), true);
});

test("a closed historical capacity is distinct from a live range whatever order it appeared in", () => {
  for (const q of [
    "Initially considered the range 43 to 58 while awaiting inspection. Those possibilities are obsolete. Approved total workshop capacity: 48.",
    "Approved total workshop capacity: 48. Initially considered the range 43 to 58 while awaiting inspection. Those possibilities are obsolete.",
    "We have stopped discussing the range of 43–55. Total workshop capacity is firmly 48 now; please update it.",
  ])
    assert.deepEqual(currentCapacityDecision(q, true), { final: 48 }, q);
  for (const q of [
    "We initially considered 43 to 58, but are still awaiting inspection.",
    "We discussed a capacity of 43 to 58. The inspector has not approved either option.",
  ])
    assert.deepEqual(currentCapacityDecision(q, true), {}, q);
  const reopened =
    "Initially considered the range 43 to 58 while awaiting inspection. Approved total workshop capacity: 48. The current capacity is pending inspection.";
  assert.deepEqual(currentCapacityDecision(reopened, true), {});
});

test("a named final row is useful only if the request directs that source, field and release status", () => {
  const title = "Cedar memo",
    id = "memo",
    titles = new Map([
      [id, title],
      ["old", "Old sheet"],
    ]);
  const text =
    "Cedar memo. Approved total workshop capacity: 51. Initially considered the range 40 to 58 while awaiting inspection. Those possibilities are obsolete.";
  const q =
    "Enter the signed, final headcount on the Cedar memo as the total workshop capacity.";
  const src = { id, text },
    sources = [src, source(q)];
  const result = namedFinalValue(q, sources, spec, titles);
  assert.deepEqual(result?.ops, [{ op: "set", target: "capacity", value: 51 }]);
  assert.deepEqual(result?.refs, [
    { sourceId: "request-assignment", quote: q },
    { sourceId: id, quote: "Approved total workshop capacity: 51." },
  ]);
  for (const alternative of [
    text + " Use only for staff.",
    text + " Approved total workshop capacity: 56.",
    "Cedar memo. Approximate total workshop capacity: 51.",
    "Cedar memo. Approved total workshop capacity: 51 if the permit is released.",
  ]) {
    assert.equal(
      namedFinalValue(q, [{ id, text: alternative }, source(q)], spec, titles),
      undefined,
    );
  }
  const waiting =
    "Cedar memo. Capacity is between 40 and 60 pending final inspection.";
  assert.equal(
    unresolvedCapacityEdit(
      q,
      40,
      [{ sourceId: "old" }],
      [{ id, text: waiting }, { id: "old", text: "Capacity: 40." }, source(q)],
      titles,
      currentCapacityDecision,
    ),
    true,
  );
  for (const ask of [
    "Please read the Cedar memo.",
    "Do not use the final capacity in the Cedar memo.",
    "Use the final capacity from the Cedar memo if a permit arrives.",
    "Use the final title from the Cedar memo.",
  ]) {
    assert.equal(
      namedFinalValue(ask, [src, source(ask)], spec, titles),
      undefined,
    );
  }
});

test("a zero-attempt assignment is attributed, has literal source evidence, survives retry, and leaves accepted state intact", async () => {
  const store = createLocalStore();
  try {
    const api = createApi(createApp(store));
    const owner = (await api("/api/rooms", {})).body as {
      roomId: string;
      token: string;
    };
    const base = "/api/rooms/" + owner.roomId + "/";
    const request =
      "The organizer approved this extra registration dropdown: give it ID dye, label Dye bath, options Warm, Cold in that order, and make the answer optional.";
    const body = {
      request,
      sourceIds: ["brief"],
      sourceVersions: { brief: 1 },
      baseHead: 1,
    };
    const key = crypto.randomUUID();
    const reply = await api(base + "interpret", body, owner, key);
    assert.equal(reply.status, 200, JSON.stringify(reply.body));
    assert.deepEqual(await api(base + "interpret", body, owner, key), reply);
    const state = (await api(base + "state", undefined, owner)).body;
    const p = state.proposals.find(
      (p: { id: string }) => p.id === reply.body.proposalId,
    );
    assert.equal(p.status, "pending");
    assert.equal(p.author.id, state.actor.id);
    assert.equal(p.mode, "explicit directive");
    assert.equal(p.inference.promptRevision, "workshop-interpreter/21.1");
    assert.deepEqual(p.inference.attempts, []);
    assert.deepEqual(p.anchors, [
      {
        sourceId: p.sourceIds.find((id: string) => id.startsWith("request-")),
        quote: request,
      },
    ]);
    assert.equal(state.head, 1);
    assert.ok(
      !state.spec.fields.some((field: { id: string }) => field.id === "dye"),
    );
  } finally {
    store.close();
  }
});
