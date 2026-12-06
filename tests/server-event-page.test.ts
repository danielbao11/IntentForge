import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalStore } from "../server/local-store.ts";
import { authenticated, createApp } from "../server/http.ts";
import { command } from "../server/commands.ts";
import { save } from "../server/model.ts";
import { createApi, observe } from "./authority-client.ts";

test("a replay page cannot include a registration committed after its advertised cursor", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "intentforge-page-"));
  const file = join(dir, "room.sqlite");
  const reader = createLocalStore(file),
    writer = createLocalStore(file);
  t.after(() => {
    reader.close();
    writer.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const setup = createApi(createApp(reader));
  const { body: owner } = await setup("/api/rooms", {});
  const { roomId, token } = owner;
  const path = "/api/rooms/" + roomId;
  const before = (await setup(path + "/state", undefined, { roomId, token }))
    .body.seq;
  let registered = false;
  // Force the independent WAL commit between the snapshot read and replay SELECT.
  const api = createApi(
    createApp({
      transaction: reader.transaction,
      rows(query, ...args) {
        if (!registered && query.includes("SELECT event FROM events")) {
          writer.transaction(() => {
            const { s, actor } = authenticated(writer, roomId, token);
            command(
              writer,
              s,
              actor,
              "register",
              {
                name: "Example attendee",
                ticketTier: "paid",
                head: 1,
                quotedPriceCents: 2500,
                answers: {},
              },
              crypto.randomUUID(),
              token,
            );
            save(writer, s);
          });
          registered = true;
        }
        return reader.rows(query, ...args);
      },
    }),
  );
  const replay = async (after: number) => {
    const result = await api(path + "/events?after=" + after, undefined, {
      roomId,
      token,
    });
    assert.equal(result.status, 200);
    return result.body;
  };
  const first = await replay(0);
  assert.ok(registered);
  assert.equal(first.seq, before);
  assert.equal(first.events.at(-1).seq, first.seq);
  assert.equal(first.more, false);
  const second = await replay(first.seq);
  assert.deepEqual(
    second.events.map((e: { seq: number; type: string }) => [e.seq, e.type]),
    [[before + 1, "registration.created"]],
  );
  assert.equal(second.seq, before + 1);
  assert.equal(second.more, false);
  observe(t, "cursor-boundary", {
    initialCursor: before,
    firstPageCursor: first.seq,
    lastEventOnFirstPage: first.events.at(-1).seq,
    secondPageCursor: second.seq,
    nextEventTypes: second.events.map((e: { type: string }) => e.type),
  });
});
