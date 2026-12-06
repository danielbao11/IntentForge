import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi, type Body, type Session } from "./authority-client.ts";

test("a pinned export checks both reviewed digests and legacy callers can export the current view", async (t) => {
  const store = createLocalStore();
  t.after(() => store.close());
  const api = createApi(createApp(store));
  const owner = (await api("/api/rooms", {})).body as Session;
  const call = (route: string, body: Body) =>
    api("/api/rooms/" + owner.roomId + "/" + route, body, owner);
  const selection = {
    proposalIds: ["maya-access", "leo-cost"],
    alternative: "price",
    alternativeValue: 2700,
    rationale: "Fund the same workshop.",
  };
  const original = await call("preview", selection);
  assert.equal(original.status, 200);
  const { candidateHash, evidenceHash } = original.body;
  const pinned = { ...selection, candidateHash, evidenceHash };
  const originalExport = await call("export", pinned);
  assert.equal(originalExport.status, 200);
  assert.equal(originalExport.body.expected.witness.balanceCents, 600);
  for (const hashes of [
    { candidateHash },
    { evidenceHash },
    { candidateHash: null, evidenceHash },
    { candidateHash, evidenceHash: "invalid" },
  ]) {
    assert.equal(
      (await call("export", { ...selection, ...hashes })).status,
      422,
    );
  }
  for (const hashes of [
    { candidateHash: "0".repeat(64), evidenceHash },
    { candidateHash, evidenceHash: "0".repeat(64) },
  ]) {
    const mismatch = await call("export", { ...selection, ...hashes });
    assert.equal(mismatch.status, 409);
    assert.equal(mismatch.body.error.code, "stale_evidence");
  }
  for (let i = 0; i < 4; i++)
    assert.equal(
      (
        await call("register", {
          name: "Example " + i,
          ticketTier: "paid",
          quotedPriceCents: 2500,
          head: 1,
          answers: {},
        })
      ).status,
      200,
    );
  const stale = await call("export", pinned);
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, "stale_evidence");
  const current = await call("export", selection);
  assert.equal(current.status, 200);
  assert.equal(current.body.expected.witness.balanceCents, -200);
  assert.equal(
    (await call("preview", selection)).body.candidateHash,
    candidateHash,
  );
});
