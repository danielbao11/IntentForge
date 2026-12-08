import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi, type Session } from "./authority-client.ts";

test("a pasted multiline note retains its original paragraphs, revision and exact citation after reopening SQLite", async () => {
  const dir = mkdtempSync(join(tmpdir(), "workshop-paste-"));
  const db = join(dir, "workshop.sqlite");
  let store = createLocalStore(db);
  try {
    let api = createApi(createApp(store));
    const owner = (await api("/api/rooms", {})).body as Session;
    const path = "/api/rooms/" + owner.roomId + "/";
    const quote = "The workshop's full planned expense is $688.40.";
    const text = "Wednesday meeting\r\n\tAttendance is unchanged.\n" + quote;
    const note = await api(
      path + "source",
      { id: "minutes", title: "Wednesday minutes", version: 0, text },
      owner,
    );
    assert.equal(note.status, 200);
    const draft = await api(
      path + "propose",
      {
        request: "Use the approved expense from the minutes.",
        baseHead: 1,
        sourceIds: ["minutes"],
        sourceVersions: { brief: 1, minutes: 1 },
        ops: [{ op: "set", target: "expenseCents", value: 68840 }],
        citation: { sourceId: "minutes", quote },
      },
      owner,
    );
    assert.equal(draft.status, 200, JSON.stringify(draft.body));
    store.close();
    store = createLocalStore(db);
    api = createApi(createApp(store));
    const state = (await api(path + "state", undefined, owner)).body;
    const p = state.proposals.find(
      (v: { id: string }) => v.id === draft.body.proposalId,
    );
    assert.equal(
      state.sources.find((v: { id: string }) => v.id === "minutes").text,
      text,
    );
    assert.equal(p.status, "pending");
    assert.equal(p.sourceVersions.minutes, 1);
    assert.deepEqual(p.anchors, [{ sourceId: "minutes", quote }]);
    assert.equal(state.spec.expenseCents, 65000);
    for (const invalid of [
      " \r\n\t",
      "a".repeat(1601),
      "A\u0000B",
      "A\u001bB",
      "A\u007fB",
    ]) {
      const bad = await api(
        path + "source",
        {
          id: "minutes",
          title: "Wednesday minutes",
          version: 1,
          text: invalid,
        },
        owner,
      );
      assert.equal(bad.status, 422);
    }
    assert.equal(
      (
        await api(
          path + "source",
          { id: "minutes", title: "Two\nlines", version: 1, text },
          owner,
        )
      ).status,
      422,
    );
    const again = (await api(path + "state", undefined, owner)).body;
    assert.equal(
      again.sources.find((v: { id: string }) => v.id === "minutes").version,
      1,
    );
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
