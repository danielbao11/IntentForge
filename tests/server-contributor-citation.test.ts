import test from "node:test";
import assert from "node:assert/strict";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi, type Session } from "./authority-client.ts";

test("structured citations bind a human's exact passage to the reviewed revision and survive a safe refresh", async () => {
  const store = createLocalStore();
  try {
    const api = createApi(createApp(store));
    const owner = (await api("/api/rooms", {})).body as Session;
    const call = (
      route: string,
      body?: Record<string, unknown>,
      actor = owner,
      key = crypto.randomUUID(),
    ) => api("/api/rooms/" + owner.roomId + "/" + route, body, actor, key);
    const quote = "The workshop as a whole costs $683.42.";
    await call("source", {
      id: "estimate",
      title: "Final estimate",
      text: "The room alone costs $350. " + quote,
      version: 0,
    });
    const draft = {
      request: "Use the final production estimate.",
      sourceIds: ["estimate"],
      baseHead: 1,
      sourceVersions: { brief: 1, estimate: 1 },
      ops: [{ op: "set", target: "expenseCents", value: 68342 }],
      citation: { sourceId: "estimate", quote },
    };
    const before = (await call("state")).body;
    for (const changed of [
      { ...draft, citation: { sourceId: "estimate", quote: "$683.42" } },
      {
        ...draft,
        citation: { sourceId: "estimate", quote: "The workshop costs $1." },
      },
      { ...draft, citation: { sourceId: "absent", quote } },
      { ...draft, sourceVersions: undefined },
      { ...draft, baseHead: undefined },
      { ...draft, sourceVersions: { brief: 1, estimate: 2 } },
      { ...draft, citation: { sourceId: "@request", quote } },
    ])
      assert.ok((await call("propose", changed)).status >= 400);
    assert.equal(
      (await call("state")).body.proposals.length,
      before.proposals.length,
    );
    const key = crypto.randomUUID();
    const id = (await call("propose", draft, owner, key)).body.proposalId;
    assert.ok(id);
    assert.equal(
      (await call("propose", draft, owner, key)).body.proposalId,
      id,
    );
    assert.equal(
      (
        await call(
          "propose",
          {
            ...draft,
            citation: {
              sourceId: "estimate",
              quote: "The room alone costs $350.",
            },
          },
          owner,
          key,
        )
      ).status,
      409,
    );
    const refreshed = await call("refresh", { proposalId: id });
    assert.equal(refreshed.status, 200);
    const current = (await call("state")).body.proposals.find(
      (p: { id: string }) => p.id === refreshed.body.proposalId,
    );
    assert.deepEqual(current.anchors, [draft.citation]);
    assert.equal(current.sourceVersions.estimate, 1);
    assert.equal(
      (
        await call("source", {
          id: "estimate",
          title: "Updated estimate",
          version: 1,
          text: "The full estimate is now $700.",
        })
      ).status,
      200,
    );
    assert.equal(
      (await call("refresh", { proposalId: current.id })).status,
      409,
    );
    const state = (await call("state")).body;
    assert.equal(state.spec.expenseCents, 65000);
    assert.equal(
      state.sourceHistory
        .find(
          (s: { id: string; version: number }) =>
            s.id === "estimate" && s.version === 1,
        )
        .text.endsWith(quote),
      true,
    );
    const invitation = await call("invite", {
      name: "Example observer",
      role: "viewer",
    });
    const viewer = (await api("/api/join", { code: invitation.body.code }))
      .body as Session;
    assert.equal((await call("propose", draft, viewer)).status, 403);
  } finally {
    store.close();
  }
});

test("a contributor can cite their original words without discarding the source of a parent request", async () => {
  const store = createLocalStore();
  try {
    const api = createApi(createApp(store)),
      owner = (await api("/api/rooms", {})).body as Session;
    const call = (route: string, body?: Record<string, unknown>) =>
      api("/api/rooms/" + owner.roomId + "/" + route, body, owner);
    const request = "Make 13 free places available. The rest are paid.";
    const draft = {
      request,
      baseHead: 1,
      sourceIds: ["brief"],
      sourceVersions: { brief: 1 },
      citation: {
        sourceId: "@request",
        quote: "Make 13 free places available.",
      },
      ops: [{ op: "set", target: "freePlaces", value: 13 }],
    };
    const parent = (await call("propose", draft)).body.proposalId;
    const child = (await call("propose", { ...draft, parentId: parent })).body
      .proposalId;
    const state = (await call("state")).body;
    const find = (id: string) =>
      state.proposals.find((p: { id: string }) => p.id === id);
    assert.deepEqual(find(parent).anchors, find(child).anchors);
    const pinned = find(child).anchors[0].sourceId;
    assert.match(pinned, /^request-/);
    assert.equal(find(child).sourceVersions[pinned], 1);
    assert.equal(
      state.sourceHistory.filter((s: { id: string }) => s.id === pinned).length,
      1,
    );
    assert.equal(
      state.sources.find((s: { id: string }) => s.id === pinned).text,
      request,
    );
  } finally {
    store.close();
  }
});
