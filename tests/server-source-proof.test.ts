import { test } from "node:test";
import assert from "node:assert/strict";
import { SOURCE_PROOF_REVISION, SELECTED_EDIT_REVISION } from "../server/ai.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi } from "./authority-client.ts";
import { proofSource } from "../server/proof-source.ts";
import { sourceBoundScalar } from "../server/source-proof.ts";
import type { Spec } from "../packages/semantic-engine/types.ts";

const standard: Spec = {
  schemaVersion: 1,
  title: "Block printing",
  capacity: 40,
  freePlaces: 8,
  priceCents: 2500,
  expenseCents: 65000,
  fields: [],
};
const base = "The stage crew replaced the lighting. ";
const expense =
  "Set the total workshop expense to five hundred and sixty-six dollars and thirty-one cents.";
const formula = (
  request: string,
  docs: { id: string; title: string; text: string }[] = [],
) => {
  const source = {
    id: "request-test",
    text: request,
    title: "Original request",
  };
  const scope = proofSource(
    request,
    [...docs, source],
    new Map([...docs, source].map((s) => [s.id, s.title])),
  );
  return scope && sourceBoundScalar(scope, standard);
};

test("each recovered amount needs a source, a fully qualified workshop field and an assignment", () => {
  for (const [line, target, value] of [
    [expense, "expenseCents", 56631],
    [
      "Reserve a total of 11 free admissions across this workshop.",
      "freePlaces",
      11,
    ],
    ["Set the overall workshop capacity to 47 people.", "capacity", 47],
    [
      "Enter USD 38.19 as the price of every future paid ticket.",
      "priceCents",
      3819,
    ],
    [
      "Set this workshop's formal name to “Evening Ink Studies”.",
      "title",
      "Evening Ink Studies",
    ],
  ] as const) {
    const result = formula(base + line);
    assert.deepEqual(result?.ops, [{ op: "set", target, value }], line);
    assert.deepEqual(
      result?.refs,
      [{ sourceId: "request-test", quote: line }],
      line,
    );
  }
  for (const text of [
    "For comparison only. " + expense,
    "This is a draft for discussion. " + expense,
    "The next sentence illustrates our proposed wording. " + expense,
    "The instructor explained how to do the following exercise. " + expense,
    base + expense + " The treasurer withdrew that decision.",
    base +
      expense.replace(
        "total workshop expense",
        "expense for one workshop participant",
      ),
    base + expense.replace("total workshop expense", "invoice amount"),
    base + expense.replace("five hundred", "five thousand five hundred"),
    base + expense.replace("thirty-one cents", "thirty-one cents plus tax"),
    "Set the overall workshop capacity for one guest to 19.",
    "Set the regular ticket price for one particular booking to $72.",
    "Cap total registrations per afternoon at 21.",
    "Reserve 11 free seats for staff only.",
    "Rename the poster “Folding Studies”.",
    "Set our workshop's formal name to “Ink A” or “Ink B”.",
    "Set the total workshop cost to $500 and the price of each new ticket to $23.",
  ])
    assert.equal(formula(text), undefined, text);
});

test("an explicit named source supplies only its delegated field", () => {
  const current = {
    id: "new",
    title: "Adopted budget",
    text: "Adopted budget. " + base + expense,
  };
  const retired = {
    id: "old",
    title: "Shelved budget",
    text: "Set the total workshop expense to USD 790.",
  };
  const request =
    "Apply the total workshop cost in Adopted budget. Shelved budget records the previous decision.";
  assert.deepEqual(formula(request, [current, retired])?.refs, [
    { sourceId: "new", quote: expense },
  ]);
  for (const text of [
    "Inspect Adopted budget for possible costs.",
    "Use Adopted budget to translate the cost entry.",
    "Apply the ticket price in Adopted budget.",
    "Use the workshop cost in Adopted budget and Shelved budget.",
    "Use the workshop cost in Adopted budget if enrollment increases.",
    "Explain how to use the workshop cost in Adopted budget.",
    "Use the workshop cost in Adopted budget for the grant application.",
    "Adopt the cost in Adopted budget for the school after it receives approval.",
    "Set the ticket price using the approved workshop expense in Adopted budget.",
    "Use the workshop cost in Adopted budget to inform a book chapter.",
  ])
    assert.equal(formula(text, [current, retired]), undefined, text);
});

test("normal authenticated room preserves the failed model attempt, source version and exact pending operation", async () => {
  for (const revision of [
    SELECTED_EDIT_REVISION,
    SOURCE_PROOF_REVISION,
  ] as const) {
    const store = createLocalStore();
    try {
      let calls = 0,
        reservations = 0;
      const api = createApi(
        createApp(store, {
          interpreterRevision: revision,
          provider: {
            model: "fixed-missing-citation",
            supportsReadbacks: true,
            async reserve() {
              reservations++;
            },
            async run() {
              calls++;
              return { text: '{"edits":[["expenseCents",56631]]}' };
            },
          },
        }),
      );
      const owner = (await api("/api/rooms", {})).body;
      const route = "/api/rooms/" + owner.roomId + "/";
      const invitation = (
        await api(
          route + "invite",
          { role: "editor", name: "Example editor" },
          owner,
        )
      ).body;
      const editor = (await api("/api/join", { code: invitation.code })).body;
      const source = {
        id: "budget",
        version: 0,
        title: "Adopted budget",
        text: "Adopted budget. " + base + expense,
      };
      assert.equal((await api(route + "source", source, owner)).status, 200);
      const old = (await api(route + "state", undefined, editor)).body;
      const payload = {
        request: "Apply the total workshop cost in Adopted budget.",
        baseHead: old.head,
        sourceIds: ["brief", "budget"],
        sourceVersions: { brief: 1, budget: 1 },
      };
      const key = crypto.randomUUID();
      const reply = await api(route + "interpret", payload, editor, key);
      assert.equal(reply.status, 200, JSON.stringify(reply.body));
      assert.deepEqual(
        await api(route + "interpret", payload, editor, key),
        reply,
      );
      const state = (await api(route + "state", undefined, editor)).body;
      const draft = state.proposals.find(
        (p: { id: string }) => p.id === reply.body.proposalId,
      );
      assert.equal(calls, 1);
      assert.equal(reservations, 1);
      assert.equal(draft.inference.attempts.length, 1);
      assert.deepEqual(state.spec, old.spec);
      assert.deepEqual(state.revisions, old.revisions);
      assert.deepEqual(draft.author, old.actor);
      if (revision === SELECTED_EDIT_REVISION) {
        assert.notEqual(draft.status, "pending");
        continue;
      }
      assert.equal(draft.status, "pending");
      assert.equal(draft.inference.code, "source_verified_edit");
      assert.deepEqual(draft.ops, [
        { op: "set", target: "expenseCents", value: 56631 },
      ]);
      assert.deepEqual(draft.anchors, [{ sourceId: "budget", quote: expense }]);
      assert.equal(draft.sourceVersions.budget, 1);
      assert.equal(
        (
          await api(
            route + "source",
            { ...source, version: 1, text: "A later draft." },
            owner,
          )
        ).status,
        200,
      );
      const changed = (await api(route + "state", undefined, editor)).body;
      assert.equal(
        changed.proposals.find((p: { id: string }) => p.id === draft.id)
          .sourceVersions.budget,
        1,
      );
    } finally {
      store.close();
    }
  }
});
