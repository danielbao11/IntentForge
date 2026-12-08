import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import {
  NAMED_DROPDOWN_REVISION,
  NAMED_FIELD_DECLARATION_REVISION,
} from "../server/ai.ts";
import { createApi, type Session } from "./authority-client.ts";

test("the model byte limit applies to any unresolved reading while a completed source proof needs no reservation", async () => {
  const db = createLocalStore(":memory:");
  try {
    let reserves = 0;
    const provider = {
      model: "test",
      async reserve() {
        reserves++;
        throw Error("Unexpected reservation");
      },
      async run() {
        throw Error("Unexpected dispatch");
      },
    };
    const previous = createApi(
      createApp(db, { provider, interpreterRevision: NAMED_DROPDOWN_REVISION }),
    );
    const corrected = createApi(
      createApp(db, {
        provider,
        interpreterRevision: NAMED_FIELD_DECLARATION_REVISION,
      }),
    );
    const owner = (await previous("/api/rooms", {})).body as Session;
    const prefix = "/api/rooms/" + owner.roomId + "/";
    const docs = [
      [
        "guide",
        "Binding Desk",
        "Optional dropdown “Book cloth”, ID book-cover, options Linen and Cotton, in that order.",
      ],
      ["inventory", "Shelf inventory", "冊".repeat(380)],
      ["catalog", "Material catalogue", "織".repeat(380)],
    ];
    for (const [id, title, text] of docs) {
      assert.equal(
        (
          await previous(
            prefix + "source",
            { id, title, text, version: 0 },
            owner,
            crypto.randomUUID(),
          )
        ).status,
        200,
      );
    }
    const input = {
      request:
        "Use the question exactly as written on Binding Desk as a new optional select on the workshop signup form.",
      sourceIds: docs.map(([id]) => id),
      sourceVersions: {
        brief: 1,
        ...Object.fromEntries(docs.map(([id]) => [id, 1])),
      },
      baseHead: 1,
    };
    const before = (await previous(prefix + "state", undefined, owner)).body;
    const tooLarge = await previous(
      prefix + "interpret",
      input,
      owner,
      crypto.randomUUID(),
    );
    assert.equal(tooLarge.body.error.code, "context_too_large");
    const cannotInterpret = await corrected(
      prefix + "interpret",
      { ...input, request: "What might someone else want to build?" },
      owner,
      crypto.randomUUID(),
    );
    assert.equal(cannotInterpret.status, 422);
    assert.equal(cannotInterpret.body.error.code, "context_too_large");
    const result = await corrected(
      prefix + "interpret",
      input,
      owner,
      crypto.randomUUID(),
    );
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const after = (await corrected(prefix + "state", undefined, owner)).body;
    const draft = after.proposals.find(
      (p: { id: string }) => p.id === result.body.proposalId,
    );
    assert.equal(draft.status, "pending");
    assert.equal(draft.ops[0].field.id, "book-cover");
    assert.equal(draft.anchors[0].quote, docs[0][2]);
    assert.deepEqual(draft.inference.attempts, []);
    assert.equal(after.proposals.length, before.proposals.length + 1);
    assert.deepEqual(after.spec, before.spec);
    assert.equal(reserves, 0);
  } finally {
    db.close();
  }
});
