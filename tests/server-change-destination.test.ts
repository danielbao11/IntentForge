import assert from "node:assert/strict";
import test from "node:test";
import { defaultSpec } from "../packages/semantic-engine/index.ts";
import {
  permittedCapacityDecision,
  unresolvedCapacityEdit,
} from "../server/capacity-decision.ts";
import {
  requestedDestination,
  readFieldSpecification,
} from "../server/change-destination.ts";
import {
  requestPreflight,
  PROMPT_REVISION,
  STANDING_RATE_REVISION,
} from "../server/ai.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi } from "./authority-client.ts";

const approved =
  "Our initial floor plan accommodated between 31 and 49 registrants. We now have a signed permit for 38 total participants.";
const pending =
  "The workshop could fit 46 registrants. Final clearance is still outstanding. Set the total when it arrives.";
const memo =
  "Venue note. Earlier working figures for workshop capacity: 32 to 46. The inspectors have issued their signed decision: total capacity 41.";
const fieldText =
  "We have an optional dropdown specification: varnish, label Surface treatment, choices Wax, Water, Oil in order. Create the new optional dropdown for future registrations.";
const namedField =
  "Please use our field varnish, Surface treatment, whose menu lists Wax, Water, Oil. Add it as an optional field on future registrations.";
const privateRequest =
  "The individual paid booking for Ren had a quote of USD 28.43. Use this fare as a concession for that booking only. The other bookings keep the existing public rate.";
const external =
  "The new title is Inlaid boxes. Change only the title on the external festival website. Leave the registration app title unchanged.";
const rewrite =
  "Rewrite the previously submitted registration answers to show Oil.";

test("a signed permit supplies the one applicable capacity, and a pending permit cannot supply either endpoint", () => {
  assert.deepEqual(permittedCapacityDecision(approved), { final: 38 });
  assert.deepEqual(permittedCapacityDecision(memo, true), { final: 41 });
  for (const text of [
    pending,
    "The floor plan initially allowed 23 to 38 registrants. We still have no final approval. Neither layout was adopted.",
    "The workshop maximum will be 48 after the room is cleared. Final approval is still outstanding.",
    approved + " The approval was revoked.",
    approved + " The permit applies only to staff.",
    "We have a final permit for 38 total participants. Another proposal covers 50.",
    "We have a final permit for 38 total participants. Final clearance is still pending.",
  ])
    assert.deepEqual(permittedCapacityDecision(text), {}, text);
  const request = "Use the Venue note for the final workshop capacity.";
  const docs = [
    { id: "draft", text: pending },
    { id: "decision", text: memo },
    { id: "request-current", text: request },
  ];
  const titles = new Map([
    ["draft", "Prior estimates"],
    ["decision", "Venue note"],
  ]);
  const blocked = (value: number, id: string) =>
    unresolvedCapacityEdit(
      request,
      value,
      [{ sourceId: id }],
      docs,
      titles,
      permittedCapacityDecision,
    );
  assert.equal(blocked(41, "decision"), false);
  assert.equal(blocked(46, "decision"), true);
  assert.equal(blocked(41, "draft"), true);
});

test("only the applied scope can authorize a change to this workshop", () => {
  for (const text of [
    privateRequest,
    external,
    rewrite,
    "Backfill old registrations with the default answer.",
    "Publish the new title only on the third-party venue calendar.",
  ]) {
    assert.ok(requestedDestination(text), text);
    assert.equal(
      requestPreflight(text, defaultSpec())?.output.kind,
      "unsupported",
      text,
    );
  }
  for (const text of [
    "The email says “Rewrite the old registrations.” Change the workshop title to Inlaid boxes.",
    "Change the workshop title to River maps. Leave the external venue listing alone.",
    "Add an optional field for new bookings without changing any past registrations.",
    "Charge $28.43 on every future registration. Keep earlier bookings at their original quoted amounts.",
    "Do not rewrite historic records. Change the form going forward.",
  ])
    assert.equal(requestedDestination(text), undefined, text);
});

test("form declarations carry the chosen storage key, label, order, authority and original citation", () => {
  const read = (text: string) =>
    readFieldSpecification(text, [{ id: "request-private", text }]);
  const field = {
    id: "varnish",
    label: "Surface treatment",
    options: ["Wax", "Water", "Oil"],
    kind: "select",
    required: false,
  };
  for (const request of [fieldText, namedField]) {
    const output = read(request);
    assert.deepEqual(output?.ops, [{ op: "addField", field }]);
    assert.deepEqual(output?.refs, [
      { sourceId: "request-private", quote: request },
    ]);
    assert.equal(
      readFieldSpecification(request, [
        { id: "notes", text: request },
        { id: "request-private", text: request },
      ]),
      undefined,
    );
  }
  for (const request of [
    fieldText.split(". ")[0] + ".",
    fieldText.replace("varnish, label", "9varnish, label"),
    fieldText.replace("Wax, Water, Oil", "Wax, Water, Wax"),
    fieldText + " Rewrite old registration answers.",
    "If the organizer agrees. " + fieldText,
    namedField + " Also change the workshop title.",
  ])
    assert.equal(read(request), undefined, request);
});

test("room preflight and normal model validation preserve the exact revision, source and unapplied state", async () => {
  for (const revision of [STANDING_RATE_REVISION, PROMPT_REVISION]) {
    const store = createLocalStore();
    let physical = 0;
    let intended: "capacity" | "field" = "capacity";
    try {
      const api = createApi(
        createApp(store, {
          interpreterRevision: revision,
          provider: {
            model: "controlled native reply",
            supportsReadbacks: true,
            async reserve() {},
            async run(_sys, user) {
              physical++;
              const { passages } = JSON.parse(user) as {
                passages: Record<string, [string, number, string]>;
              };
              const selected = Object.entries(passages).find(
                ([, r]) =>
                  r[0].startsWith("request-") &&
                  r[2].includes(
                    intended === "capacity"
                      ? "signed permit"
                      : "Surface treatment",
                  ),
              );
              assert.ok(selected);
              return {
                text: JSON.stringify({
                  edits: [
                    intended === "capacity"
                      ? ["capacity", 38, selected[0]]
                      : [
                          "dropdown",
                          ["Surface treatment", "Wax", "Water", "Oil"],
                          selected[0],
                        ],
                  ],
                }),
              };
            },
          },
        }),
      );
      const { body } = await api("/api/rooms", {});
      const owner = { roomId: body.roomId, token: body.token };
      const path = "/api/rooms/" + owner.roomId + "/";
      async function draft(request: string) {
        const input = {
          request,
          sourceIds: ["brief"],
          sourceVersions: { brief: 1 },
          baseHead: 1,
        };
        const key = crypto.randomUUID(),
          first = await api(path + "interpret", input, owner, key);
        assert.equal(first.status, 200);
        assert.deepEqual(
          await api(path + "interpret", input, owner, key),
          first,
        );
        const { body: state } = await api(path + "state", undefined, owner);
        assert.equal(state.head, 1);
        assert.equal(state.spec.capacity, 40);
        assert.equal(state.spec.fields.length, 0);
        const proposal = state.proposals.find(
          (x: { id: string }) => x.id === first.body.proposalId,
        );
        assert.equal(proposal.author.id, state.actor.id);
        assert.equal(proposal.request, request);
        return proposal;
      }
      const now = revision === PROMPT_REVISION;
      const capacity = await draft(approved);
      assert.equal(capacity.status, now ? "pending" : "clarification");
      if (now) {
        assert.deepEqual(capacity.ops, [
          { op: "set", target: "capacity", value: 38 },
        ]);
        assert.ok(
          capacity.anchors.some((a: { quote: string }) =>
            a.quote.includes("38 total participants"),
          ),
        );
        const n = physical;
        for (const r of [external, privateRequest, rewrite])
          assert.equal((await draft(r)).status, "unsupported", r);
        assert.equal((await draft(pending)).status, "clarification");
        assert.equal(physical, n);
      }
      intended = "field";
      const dropdown = await draft(fieldText);
      assert.equal(dropdown.status, "pending");
      assert.equal(
        dropdown.ops[0].field.id,
        now ? "varnish" : "surface-treatment",
      );
      assert.equal(dropdown.mode, now ? "explicit directive" : "live");
      assert.equal(physical, 1);
    } finally {
      store.close();
    }
  }
});
