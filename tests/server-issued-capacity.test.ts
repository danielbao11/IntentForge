import assert from "node:assert/strict";
import test from "node:test";
import {
  issuedCapacityDecision,
  issuedCapacityDirective,
} from "../server/issued-capacity.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi } from "./authority-client.ts";

const original = (text: string) => ({ id: "request-unique", text });
test("a binding count and a mandate apply the same scalar after a historical range", () => {
  for (const [text, value] of [
    [
      "Early notes gave a band from 24 to 39. The registration clerk crossed it out and approved exactly 34 places. Register against the approved limit.",
      34,
    ],
    [
      "The room was originally advertised for 46–55 people. We obtained a signed permit for 49 at this workshop. Set the total capacity to 49.",
      49,
    ],
    [
      "The old drawings show 28–36 seats. Our new permit allows 32 in total. Set the workshop headcount to 32.",
      32,
    ],
    [
      "Use 61 as the maximum workshop headcount. Our permit has been issued and no inspection remains pending.",
      61,
    ],
  ] as const) {
    const decision = issuedCapacityDirective(text, [original(text)]);
    assert.deepEqual(decision?.ops, [{ op: "set", target: "capacity", value }]);
    assert.equal(issuedCapacityDecision(text)?.final, value);
    assert.ok(
      decision?.refs.every(
        (r) => r.sourceId === "request-unique" && text.includes(r.quote),
      ),
    );
  }
  for (const text of [
    "The old drawings show 28–36 seats. Our new permit allows 32 in total. Set the workshop headcount to 34.",
    "The old drawings show 28–36 seats. Our new permit allows 32 in total. Set the workshop headcount to 32. An appeal is pending.",
    "The old drawings show 28–36 seats. We received a permit for 30 at another event. Set the workshop capacity to 30.",
    "Use 61 as the team's maximum workshop headcount. The permit is signed.",
    "Use 61 as the maximum workshop headcount. The permit is signed and the decision is outstanding.",
    "Set the workshop capacity to 29. A grant for equipment has been approved.",
    "The old drawings show 28–36 seats and add a second pricing tier. Our new permit allows 32 in total. Set the workshop headcount to 32.",
  ])
    assert.equal(
      issuedCapacityDirective(text, [original(text)]),
      undefined,
      text,
    );
});

test("conditional delegation needs the one named source, satisfied prerequisite, and same final headcount", () => {
  const title = "North permit record";
  const request =
    "Which is the approved workshop headcount under the North permit record? Update it if authorized.";
  const text =
    "North permit record. The safety inspection was passed. The requirement on the proposed 53 headcount has been fulfilled. The final headcount is 53.";
  const document = { id: "notice-north", text };
  const titles = new Map([[document.id, title]]);
  const ask = (contents: string) =>
    issuedCapacityDirective(
      request,
      [{ ...document, text: contents }, original(request)],
      titles,
    );
  assert.deepEqual(ask(text)?.ops, [
    { op: "set", target: "capacity", value: 53 },
  ]);
  assert.ok(
    ask(text)?.refs.every(
      (r) => r.sourceId === document.id && text.includes(r.quote),
    ),
  );
  for (const contents of [
    text.replace("was passed", "is pending"),
    text.replace("fulfilled", "deferred"),
    text.replace("is 53", "is 58"),
    text + " The permit has been revoked.",
  ])
    assert.equal(ask(contents), undefined);
  assert.equal(
    issuedCapacityDirective(
      request,
      [document, { ...document, id: "duplicate" }, original(request)],
      new Map([...titles, ["duplicate", title]]),
    ),
    undefined,
  );
  assert.equal(
    issuedCapacityDirective(
      request,
      [document, original(request)],
      new Map([[document.id, "Unrelated order"]]),
    ),
    undefined,
  );
});

test("SQLite stores an issued capacity as a cited pending proposal once and preserves the accepted spec", async () => {
  const store = createLocalStore();
  try {
    const api = createApi(createApp(store));
    const session = (await api("/api/rooms", {})).body;
    const path = "/api/rooms/" + session.roomId + "/";
    const initial = (await api(path + "state", undefined, session)).body;
    const request =
      "Early notes put the capacity at 28–36 seats. Our new permit allows 32 in total. Set the workshop capacity to 32.";
    const payload = {
      request,
      sourceIds: ["brief"],
      sourceVersions: { brief: 1 },
      baseHead: 1,
    };
    const key = crypto.randomUUID();
    const a = await api(path + "interpret", payload, session, key);
    assert.equal(a.status, 200);
    assert.deepEqual(await api(path + "interpret", payload, session, key), a);
    const state = (await api(path + "state", undefined, session)).body;
    const matches = state.proposals.filter(
      (v: { id: string }) => v.id === a.body.proposalId,
    );
    assert.equal(matches.length, 1);
    const p = matches[0];
    assert.equal(p.status, "pending");
    assert.equal(p.author.id, state.actor.id);
    assert.deepEqual(p.ops, [{ op: "set", target: "capacity", value: 32 }]);
    assert.deepEqual(p.inference.attempts, []);
    assert.equal(p.inference.code, "explicit_directive");
    assert.ok(
      p.anchors.every(
        (r: { sourceId: string; quote: string }) =>
          p.sourceVersions[r.sourceId] === 1 && request.includes(r.quote),
      ),
    );
    assert.deepEqual(state.spec, initial.spec);
    assert.equal(state.head, initial.head);
  } finally {
    store.close();
  }
});
