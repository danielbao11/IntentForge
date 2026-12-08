import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import {
  DIRECTIVE_REVISION,
  PROMPT_REVISION,
  RATE_DIRECTIVE_REVISION,
} from "../server/ai.ts";
import { createApi } from "./authority-client.ts";

test("one native integer in cents without a passage creates an exactly cited price draft only after the ordinary decoder verifies the request", async () => {
  const request =
    "Today's price for one paid place, approved by the organizer, is USD 41.63. Set all newly issued single tickets accordingly.";
  const cases = [
    {
      revision: DIRECTIVE_REVISION,
      raw: { edits: [["priceCents", 4163]] },
      expected: "clarification",
    },
    {
      revision: RATE_DIRECTIVE_REVISION,
      raw: { edits: [["priceCents", 4163]] },
      expected: "clarification",
    },
    {
      revision: PROMPT_REVISION,
      raw: { edits: [["priceCents", 4163]] },
      expected: "pending",
    },
    {
      revision: PROMPT_REVISION,
      raw: { ask: "Does this price start today?" },
      expected: "clarification",
    },
    {
      revision: PROMPT_REVISION,
      raw: { edits: [["priceCents", 4162]] },
      expected: "clarification",
    },
  ] as const;
  for (const fixture of cases) {
    const store = createLocalStore();
    let reservations = 0,
      dispatches = 0;
    try {
      const api = createApi(
        createApp(store, {
          interpreterRevision: fixture.revision,
          provider: {
            model: "fixture",
            supportsReadbacks: true,
            async reserve() {
              reservations++;
            },
            async run() {
              dispatches++;
              return { text: JSON.stringify(fixture.raw) };
            },
          },
        }),
      );
      const owner = (await api("/api/rooms", {})).body as {
          roomId: string;
          token: string;
        },
        base = "/api/rooms/" + owner.roomId + "/";
      const key = crypto.randomUUID(),
        body = {
          request,
          sourceIds: ["brief"],
          baseHead: 1,
          sourceVersions: { brief: 1 },
        };
      const response = await api(base + "interpret", body, owner, key);
      assert.equal(response.status, 200, JSON.stringify(response.body));
      assert.deepEqual(
        await api(base + "interpret", body, owner, key),
        response,
      );
      const state = (await api(base + "state", undefined, owner)).body,
        draft = state.proposals.find(
          (p: { id: string }) => p.id === response.body.proposalId,
        );
      assert.equal(draft.status, fixture.expected, JSON.stringify(draft));
      assert.equal(draft.mode, "live");
      assert.equal(draft.inference.model, "fixture");
      assert.equal(draft.inference.attempts.length, 1);
      assert.equal(reservations, 1);
      assert.equal(dispatches, 1);
      assert.equal(state.spec.priceCents, 2500);
      if (fixture.expected === "pending") {
        assert.deepEqual(draft.ops, [
          { op: "set", target: "priceCents", value: 4163 },
        ]);
        const original = state.sources.find(
          (s: { text: string }) => s.text === request,
        );
        assert.equal(draft.sourceVersions[original.id], original.version);
        assert.ok(
          draft.anchors.some(
            (ref: { sourceId: string; quote: string }) =>
              ref.sourceId === original.id && ref.quote === request,
          ),
        );
      } else {
        assert.deepEqual(draft.ops, []);
        if ("ask" in fixture.raw)
          assert.equal(draft.interpretation, fixture.raw.ask);
      }
    } finally {
      store.close();
    }
  }
});
