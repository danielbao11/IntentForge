import assert from "node:assert/strict";
import test from "node:test";
import {
  SOURCE_AUTHORITY_REVISION,
  WORKSHOP_ASSIGNMENT_REVISION,
} from "../server/ai.ts";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi, type Session } from "./authority-client.ts";

const requests = [
  {
    request:
      "Charge $48 on Rowan's paid stool-weaving booking only, and keep the posted class price as is.",
    field: "priceCents",
    value: 4800,
    passage: "Rowan's",
  },
  {
    request:
      "Give each person at the milk paint workshop twelve free jars of chalk; don't change the workshop's seat allocation.",
    field: "freePlaces",
    value: "12",
    passage: "free jars",
  },
] as const;

// Reissue the two saved native nominations using the passage IDs of this actual room.
test("two separately authorized editors cannot turn an individual quote or free supplies into a room-wide setting", async () => {
  for (const revision of [
    SOURCE_AUTHORITY_REVISION,
    WORKSHOP_ASSIGNMENT_REVISION,
  ]) {
    const store = createLocalStore();
    let observed = 0,
      reserved = 0;
    try {
      const app = createApp(store, {
        interpreterRevision: revision,
        provider: {
          model: "fixture:archived-nominations",
          supportsReadbacks: true,
          async reserve() {
            reserved++;
          },
          async run(_system, body) {
            const entries = Object.entries(
              JSON.parse(body).passages as Record<
                string,
                [string, number, string]
              >,
            );
            const { field, value, passage } = requests[observed++];
            const id = entries.find(
              ([, p]) => p[0].startsWith("request-") && p[2].includes(passage),
            )?.[0];
            assert.ok(id);
            return { text: JSON.stringify({ edits: [[field, value, id]] }) };
          },
        },
      });
      const api = createApi(app);
      const owner = (await api("/api/rooms", {})).body as Session;
      const path = "/api/rooms/" + owner.roomId + "/";
      for (const [index, sample] of requests.entries()) {
        const invite = await api(
          path + "invite",
          { role: "editor", name: "Example editor " + (index + 1) },
          owner,
        );
        const editor = (await api("/api/join", { code: invite.body.code }))
          .body as Session;
        const res = await api(
          path + "interpret",
          { request: sample.request, sourceIds: ["brief"], baseHead: 1 },
          editor,
        );
        assert.equal(res.status, 200);
        const state = (await api(path + "state", undefined, editor)).body;
        const p = state.proposals.find(
          (x: { id: string }) => x.id === res.body.proposalId,
        );
        assert.equal(p.author.id, state.actor.id);
        if (revision === SOURCE_AUTHORITY_REVISION) {
          assert.equal(p.status, "pending", p.interpretation);
          assert.equal(p.ops[0].target, sample.field);
        } else {
          assert.equal(p.status, "unsupported", p.interpretation);
          assert.deepEqual(p.ops, []);
        }
        assert.equal(state.head, 1);
        assert.equal(state.spec.freePlaces, 8);
        assert.equal(state.spec.priceCents, 2500);
        assert.deepEqual(state.approvals, []);
      }
      assert.equal(observed, reserved);
    } finally {
      store.close();
    }
  }
});

test("a contributor's sourced form edit and a future-price request draft their actual settings without inference", async () => {
  const store = createLocalStore();
  try {
    const api = createApi(
      createApp(store, { interpreterRevision: WORKSHOP_ASSIGNMENT_REVISION }),
    );
    const owner = (await api("/api/rooms", {})).body as Session;
    const path = "/api/rooms/" + owner.roomId + "/";
    for (const [id, title, text] of [
      [
        "inventory",
        "Cabin Kit",
        "Cabin Kit. The cabin holds whistles marked A, B and C; the long one has a slight dent.",
      ],
      [
        "decision",
        "Steam Tutor Card",
        "Steam Tutor Card. Add the optional dropdown “Preferred whistle” (whistle-type) to registrations. Offer Short whistle before Long whistle.",
      ],
    ])
      assert.equal(
        (await api(path + "source", { id, title, text, version: 0 }, owner))
          .status,
        200,
      );
    const ask = async (request: string, sourceIds: string[]) => {
      const res = await api(
        path + "interpret",
        { request, sourceIds, baseHead: 1 },
        owner,
      );
      assert.equal(res.status, 200, JSON.stringify(res.body));
      const s = (await api(path + "state", undefined, owner)).body;
      const p = s.proposals.find(
        (entry: { id: string }) => entry.id === res.body.proposalId,
      );
      assert.equal(p.status, "pending", p.interpretation);
      assert.equal(p.inference.code, "source_verified_edit");
      assert.deepEqual(p.inference.attempts, []);
      assert.equal(s.head, 1);
      assert.equal(s.spec.priceCents, 2500);
      assert.equal(s.approvals.length, 0);
      return p;
    };
    const form = await ask(
      "Update the booking question in Steam Tutor Card. Cabin Kit is an inventory of what we can lend.",
      ["brief", "decision", "inventory"],
    );
    assert.deepEqual(form.ops, [
      {
        op: "addField",
        field: {
          id: "whistle-type",
          label: "Preferred whistle",
          kind: "select",
          required: false,
          options: ["Short whistle", "Long whistle"],
        },
      },
    ]);
    assert.equal(form.anchors[0].sourceId, "decision");
    assert.equal(form.sourceVersions.decision, 1);
    const price = await ask(
      "Please make every new paid stool-weaving registration $48 even. The demonstrator's stool is on loan.",
      ["brief"],
    );
    assert.deepEqual(price.ops, [
      { op: "set", target: "priceCents", value: 4800 },
    ]);
    assert.equal(
      price.anchors[0].quote,
      "Please make every new paid stool-weaving registration $48 even.",
    );
  } finally {
    store.close();
  }
});
