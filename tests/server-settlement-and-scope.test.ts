import test from "node:test";
import assert from "node:assert/strict";
import { defaultSpec } from "../packages/semantic-engine/index.ts";
import {
  assignedWorkshopField,
  conflictsWithRequestedField,
} from "../server/field-assignment.ts";
import {
  effectiveCapacityDecision,
  settledCapacityDecision,
  unresolvedCapacityEdit,
} from "../server/capacity-decision.ts";
import {
  decisionApplicability,
  individualRateRequest,
} from "../server/decision-applicability.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi } from "./authority-client.ts";
import {
  PROMPT_REVISION,
  DECISION_APPLICABILITY_REVISION,
} from "../server/ai.ts";

const capacityA =
  "We needed to know which room we'd get before changing capacity. The session lead confirms the room is assigned and the permitted limit is 55. The earlier 39 to 59 placeholders can be discarded.";
const capacityB =
  "Reserve at most 29 workshop places in Folded Lamps. Our former estimate between 28 and 39 no longer applies.";
const privateA =
  "Quote Jules's individual Pocket Atlases booking at $31.40 as a one-off exception. Every other new registrant still pays the old standard amount.";
const privateB =
  "Our design tutor promised a private 41.70 USD admission to Emery at Tile Finishes. Implement a special quote for that visitor without changing what anyone else sees.";
const question =
  "Avery was quoted $21 for one booking at night class. I haven't been told whether it was a concession or the new workshop default. Ask before changing the regular rate.";
const fieldRequest =
  "My extension to Flute Making's form is an optional select question: ID ear, label Hearing protection, ordered answers Own, Borrow, Unsure.";
const field = {
  id: "ear",
  label: "Hearing protection",
  kind: "select" as const,
  required: false as const,
  options: ["Own", "Borrow", "Unsure"],
};

test("a retired interval constrains the provider to the actual selected capacity in either arrangement", () => {
  for (const [request, expected] of [
    [capacityA, 55],
    [capacityB, 29],
    [
      "The former estimate of between 22 and 44 is obsolete. Allow up to 36 total participants.",
      36,
    ],
  ] as const) {
    assert.deepEqual(effectiveCapacityDecision(request), {});
    assert.deepEqual(settledCapacityDecision(request), { final: expected });
    const ref = [{ sourceId: "request-example" }],
      docs = [{ id: "request-example", text: request }];
    assert.equal(
      unresolvedCapacityEdit(
        request,
        expected,
        ref,
        docs,
        undefined,
        settledCapacityDecision,
      ),
      false,
    );
    assert.equal(
      unresolvedCapacityEdit(
        request,
        expected + 1,
        ref,
        docs,
        undefined,
        settledCapacityDecision,
      ),
      true,
    );
  }
  const old = "Our former estimate between 28 and 39 no longer applies.";
  for (const request of [
    "Reserve at most 29 workshop places. Our former estimate between 28 and 39 still applies.",
    "Reserve at most 29 workshop places. Our former estimate between 28 and 39 no longer applies unless the second room closes.",
    "Reserve at most 29 workshop places for staff. " + old,
    "Our permitted limit is 29 dollars. " + old,
    "The chair is unsure whether the permitted limit is 29. " + old,
    "Do not tell registrants that the permitted limit is 29. " + old,
    "Reserve at most 29 workshop places. Our former estimate between 28 and 39 can be discarded only after inspection.",
    "The final capacity is 29 if the permit arrives. " + old,
    "We may reserve at most 29 workshop places. " + old,
    "Reserve at most 29 workshop places. Allow up to 31 total people. " + old,
    old +
      " The venue permit is still pending. Reserve at most 29 workshop places.",
  ])
    assert.notEqual(settledCapacityDecision(request, true)?.final, 29, request);
});

test("a single visitor's requested exception does not establish a public price, and describing an example receipt is insufficient to classify the user's intent", () => {
  for (const req of [
    privateA,
    privateB,
    "Offer a personal discount for this attendee: $32. The rest are unchanged.",
    "Enter a private $34.21 admission for Mica. All other registrants still pay the usual price.",
  ]) {
    assert.equal(individualRateRequest(req), true, req);
  }
  for (const req of [
    question,
    "Charge $31.40 for every new ticket. Earlier bookings keep their quotes.",
    "The organiser approved the general rate. Set the normal public admission to $41.70.",
    "The earlier $18 quote for that visitor is historical. Charge $34 for every new ticket.",
    "Charge $30 for that visitor if the board agrees.",
  ])
    assert.equal(individualRateRequest(req), false, req);
  const allFuture = "Apply $31.40 to this visitor and every future registrant.";
  assert.equal(
    decisionApplicability(
      allFuture,
      [{ op: "set", target: "priceCents", value: 3140 }],
      [{ sourceId: "r", quote: allFuture }],
      [{ id: "r", text: allFuture }],
      true,
    ),
    undefined,
  );
  const generic = "Current paid ticket for one attendee: $31.40.";
  assert.equal(
    decisionApplicability(
      "Use the current price from the sheet.",
      [{ op: "set", target: "priceCents", value: 3140 }],
      [{ sourceId: "r", quote: generic }],
      [{ id: "r", text: generic }],
      true,
    ),
    undefined,
  );
  const request = "Use the current price in the rate memo.";
  const publicLine = "The standing workshop fare is $31.40.";
  const doc = publicLine + " " + privateA;
  const docs = [
    { id: "memo", text: doc },
    { id: "request-1", text: request },
  ];
  const ops = [
    { op: "set" as const, target: "priceCents" as const, value: 3140 },
  ];
  assert.equal(
    decisionApplicability(
      request,
      ops,
      [{ sourceId: "memo", quote: publicLine }],
      docs,
      true,
    ),
    undefined,
  );
  assert.ok(
    decisionApplicability(
      request,
      ops,
      [{ sourceId: "memo", quote: "$31.40 as a one-off exception." }],
      docs,
      true,
    ),
  );
});

test("optional field declarations preserve key, label and ordered choices independently", () => {
  const parse = (t: string) =>
    assignedWorkshopField(
      t,
      [{ id: "request-original", text: t }],
      defaultSpec(),
      true,
    );
  for (const req of [
    fieldRequest,
    "Add an optional dropdown: label Hearing protection; options Own | Borrow | Unsure; field identifier ear.",
  ]) {
    const out = parse(req);
    assert.deepEqual(out?.ops, [{ op: "addField", field }]);
    assert.deepEqual(out?.refs, [{ sourceId: "request-original", quote: req }]);
    assert.equal(
      conflictsWithRequestedField(
        req,
        { ...field, id: "hearing-protection" },
        true,
      ),
      true,
    );
    assert.equal(
      conflictsWithRequestedField(
        req,
        { ...field, options: ["Own", "Unsure", "Borrow"] },
        true,
      ),
      true,
    );
  }
  for (const request of [
    "Optional selector; key sleeve; label Sleeve size; choices Short, Tall.",
    "Add the optional single-select field agreed by the workshop director. Its ID is sleeve. Its label is Sleeve size. Its menu, from top to bottom, is Short, Tall.",
    "The workshop director approved a new registration dropdown. Give it the field ID sleeve, the label Sleeve size and the choices Short, Tall in order. People may skip it.",
    "Create an optional select menu: choices Short | Tall; identifier sleeve; label Sleeve size.",
  ])
    assert.deepEqual(
      parse(request)?.ops,
      [
        {
          op: "addField",
          field: {
            id: "sleeve",
            label: "Sleeve size",
            kind: "select",
            required: false,
            options: ["Short", "Tall"],
          },
        },
      ],
      request,
    );
  for (const malformed of [
    fieldRequest.replace("ID ear", "ID ear, ID spare"),
    fieldRequest.replace("ID ear", "ID 9-ear"),
    fieldRequest.replace("ID ear", "ID ear or spare"),
  ]) {
    assert.equal(conflictsWithRequestedField(malformed, field, true), true);
  }
  for (const req of [
    "If approved, " + fieldRequest,
    fieldRequest.replace("optional", "required"),
    fieldRequest.replace("ID ear", "ID ear, ID ear2"),
    fieldRequest.replace("Unsure", "Borrow"),
    fieldRequest + " Also raise the ticket price.",
    fieldRequest.replace(
      "My extension",
      "A historical example of an extension",
    ),
  ])
    assert.equal(parse(req), undefined, req);
});

test("room behavior preserves version 20.1 and routes scope, final capacity and field declarations to 21 with real proposal provenance", async () => {
  for (const revision of [DECISION_APPLICABILITY_REVISION, PROMPT_REVISION]) {
    const store = createLocalStore();
    let physical = 0;
    let returnField = false;
    try {
      const api = createApi(
        createApp(store, {
          interpreterRevision: revision,
          provider: {
            model: "controlled stored response",
            supportsReadbacks: true,
            async reserve() {},
            async run(_sys, body) {
              physical++;
              const p = JSON.parse(body).passages as Record<
                string,
                [string, number, string]
              >;
              const [id] = Object.entries(p).find(
                ([, s]) =>
                  s[0].startsWith("request-") &&
                  (returnField
                    ? s[2].includes("optional select question")
                    : s[2].includes("permitted limit is 55")),
              )!;
              return {
                text: JSON.stringify({
                  edits: [
                    returnField
                      ? [
                          "dropdown",
                          ["Hearing protection", "Own", "Borrow", "Unsure"],
                          id,
                        ]
                      : ["capacity", 55, id],
                  ],
                }),
              };
            },
          },
        }),
      );
      const owner = (await api("/api/rooms", {})).body as {
        roomId: string;
        token: string;
      };
      const room = "/api/rooms/" + owner.roomId + "/";
      const interpret = async (request: string) => {
        const key = crypto.randomUUID();
        const body = {
          request,
          sourceIds: ["brief"],
          sourceVersions: { brief: 1 },
          baseHead: 1,
        };
        const response = await api(room + "interpret", body, owner, key);
        assert.equal(response.status, 200);
        assert.deepEqual(
          await api(room + "interpret", body, owner, key),
          response,
        );
        const state = (await api(room + "state", undefined, owner)).body;
        assert.equal(state.head, 1);
        assert.equal(state.spec.capacity, 40);
        const draft = state.proposals.find(
          (x: { id: string }) => x.id === response.body.proposalId,
        );
        assert.equal(draft.request, request);
        assert.equal(draft.author.id, state.actor.id);
        return draft;
      };
      const cap = await interpret(capacityA);
      const current = revision === PROMPT_REVISION;
      assert.equal(cap.status, current ? "pending" : "clarification");
      assert.equal(physical, current ? 1 : 0);
      if (current) {
        assert.deepEqual(cap.ops, [
          { op: "set", target: "capacity", value: 55 },
        ]);
        assert.ok(
          cap.anchors.some((a: { quote: string }) =>
            a.quote.includes("permitted limit is 55"),
          ),
        );
        const priv = await interpret(privateB);
        assert.equal(priv.status, "unsupported");
        assert.equal(physical, 1);
      }
      returnField = true;
      const dropdown = await interpret(fieldRequest);
      assert.equal(dropdown.status, "pending");
      assert.equal(
        dropdown.ops[0].field.id,
        current ? "ear" : "hearing-protection",
      );
      assert.equal(dropdown.mode, current ? "explicit directive" : "live");
      assert.equal(physical, 1);
    } finally {
      store.close();
    }
  }
});
