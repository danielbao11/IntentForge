import test from "node:test";
import assert from "node:assert/strict";
import type { Output } from "../server/ai.ts";
import { reviewProposalDestination } from "../server/proposal-destination.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi } from "./authority-client.ts";

const heading = {
  op: "set" as const,
  target: "title" as const,
  value: "Wedge Press",
};
const fee = { op: "set" as const, target: "priceCents" as const, value: 3475 };
const menu = {
  op: "addField" as const,
  field: {
    id: "plate",
    kind: "select" as const,
    required: false as const,
    label: "Plate",
    options: ["Copper", "Zinc"],
  },
};
function proposal(
  op: typeof menu | typeof fee | typeof heading,
  text: string,
): Output {
  return {
    kind: "proposal",
    interpretation: "A draft for test purposes",
    ops: [op],
    refs: [{ sourceId: "request-fixture", quote: text }],
  };
}

test("a spelling, form specification or ticket example can be a source or a destination", () => {
  const pairs = [
    [
      heading,
      "Copy this workshop title into the external gallery website.",
      "Copy Wedge Press from the external gallery website into this workshop title.",
    ],
    [
      heading,
      "Put Wedge Press on the external gallery website.",
      "Copy Wedge Press from the external gallery website as this workshop title.",
    ],
    [
      heading,
      "Rename the legal name of the company to Wedge Press.",
      "Change our workshop title to Wedge Press from the venue’s website.",
    ],
    [
      heading,
      "Wedge Press is the label on a previously issued certificate. Reissue that certificate alone.",
      "Use Wedge Press as this workshop title. Existing certificates keep their original wording.",
    ],
    [
      heading,
      "Replace the names on invoices for past attendees. Do not change the registration page.",
      "Change the registration page heading without changing their external site.",
    ],
    [
      menu,
      "Patch our partner’s survey with the Plate choice. There is no change to our workshop form.",
      "Add Plate to this workshop form. Leave our partner’s survey unchanged.",
    ],
    [
      menu,
      "Recode previously submitted answers with the Plate choice.",
      "Add the Plate field to our registration form from our partner’s survey.",
    ],
    [
      fee,
      "This $34.75 ticket admits the entire family under one household reservation.",
      "Each person in the family pays $34.75 separately when they register.",
    ],
    [
      fee,
      "Use $34.75 as the exception only for this booking. The general rate stays the same.",
      "Do not apply an exception only for this booking. Use $34.75 for every future paid ticket.",
    ],
  ] as const;
  for (const [op, away, local] of pairs) {
    const rejected = reviewProposalDestination(away, proposal(op, away));
    assert.equal(rejected.kind, "unsupported", away);
    assert.ok(!("ops" in rejected));
    const allowed = proposal(op, local);
    assert.equal(reviewProposalDestination(local, allowed), allowed, local);
    assert.equal(reviewProposalDestination(away, rejected), rejected);
  }
  const noEdit = {
    kind: "clarification" as const,
    question: "Which destination?",
    choices: [],
  };
  assert.equal(
    reviewProposalDestination("Patch an external survey.", noEdit),
    noEdit,
  );
});

test("an identical cited title is stored only for the authorized destination; earlier interpreter behavior remains replayable", async () => {
  const title = "Block Alphabets in Spring";
  const prefix = "The desk received a correction from Morgan: " + title + ". ";
  const historic =
    prefix +
    "They mean the label on a specific attendee's previously issued completion certificate. Reissue their certificate only.";
  const local =
    prefix +
    "They mean the workshop's current registration-page title. Update it.";
  for (const revision of [
    "workshop-interpreter/21.2",
    "workshop-interpreter/21.3",
  ] as const) {
    const store = createLocalStore();
    try {
      let calls = 0;
      const api = createApi(
        createApp(store, {
          interpreterRevision: revision,
          provider: {
            model: "synthetic-cited-title",
            supportsReadbacks: true,
            async reserve() {},
            async run(_system, user) {
              calls++;
              const passages = JSON.parse(user).passages as Record<
                string,
                [string, number, string]
              >;
              const selected = Object.entries(passages).find(
                ([, p]) => p[0].startsWith("request-") && p[2].includes(title),
              );
              assert.ok(selected);
              return {
                text: JSON.stringify({
                  edits: [["title", title, selected[0]]],
                }),
              };
            },
          },
        }),
      );
      const session = (await api("/api/rooms", {})).body;
      const path = "/api/rooms/" + session.roomId + "/";
      const initial = (await api(path + "state", undefined, session)).body;
      for (const request of [historic, local]) {
        const key = crypto.randomUUID();
        const input = {
          request,
          baseHead: 1,
          sourceIds: ["brief"],
          sourceVersions: { brief: 1 },
        };
        const submission = await api(path + "interpret", input, session, key);
        assert.equal(submission.status, 200);
        assert.deepEqual(
          await api(path + "interpret", input, session, key),
          submission,
        );
        const state = (await api(path + "state", undefined, session)).body;
        const p = state.proposals.find(
          (v: { id: string }) => v.id === submission.body.proposalId,
        );
        const blocked =
          request === historic && revision === "workshop-interpreter/21.3";
        assert.equal(
          p.status,
          blocked ? "unsupported" : "pending",
          revision + " " + request,
        );
        assert.deepEqual(
          p.ops,
          blocked ? [] : [{ op: "set", target: "title", value: title }],
        );
        assert.equal(p.request, request);
        assert.equal(p.author.id, state.actor.id);
        assert.equal(state.head, initial.head);
        assert.deepEqual(state.spec, initial.spec);
      }
      assert.equal(calls, 2);
    } finally {
      store.close();
    }
  }
});
