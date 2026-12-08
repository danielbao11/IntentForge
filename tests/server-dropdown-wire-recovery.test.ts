import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { WORKSHOP_DECISION_SUBJECT_REVISION } from "../server/ai.ts";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi, type Session } from "./authority-client.ts";
import {
  sourcePassages,
  passageOutput,
} from "../server/passage-interpretation.ts";
import type { Op } from "../packages/semantic-engine/types.ts";

type RecordCase = {
  id: string;
  request: string;
  expected: "valid" | "protected";
  sources: { id: string; title: string; text: string; version: number }[];
  nomination: {
    op: Extract<Op, { op: "addField" }>;
    sourceId: string;
    quote: string;
  };
};
const receipt = new URL(
  "../eval/workshop-scope-probe/cases.json",
  import.meta.url,
);
const fixtures = (
  JSON.parse(readFileSync(receipt, "utf8")) as RecordCase[]
).filter((r) => ["scope-a673e0f716", "scope-35699dbd7f"].includes(r.id));
const fullObject = (row: RecordCase) => ({
  kind: "proposal",
  interpretation: "Consider the supplied optional field.",
  ops: [row.nomination.op],
  refs: [{ sourceId: row.nomination.sourceId, quote: row.nomination.quote }],
});
test("an intact typed dropdown is rejected by the compact grammar when its outer envelope belongs to a different protocol", () => {
  assert.equal(fixtures.length, 2);
  for (const row of fixtures) {
    const sources = [
      ...row.sources,
      {
        id: "request-abc",
        title: "Original request",
        text: row.request,
        version: 1,
      },
    ];
    const names = new Map(sources.map((s) => [s.id, s.title]));
    const field = row.nomination.op.field;
    const passages = sourcePassages(sources);
    const selected = Object.entries(passages).find(
      ([, p]) =>
        p.sourceId === row.nomination.sourceId &&
        p.quote === row.nomination.quote,
    )?.[0];
    assert.ok(selected, row.id);
    assert.throws(
      () =>
        passageOutput(
          fullObject(row),
          passages,
          row.request,
          sources,
          16,
          undefined,
          names,
        ),
      (err: { code?: string; message?: string }) =>
        err.code === "invalid_model_output" &&
        err.message === "Expected one edits, ask, or outside field.",
    );
    assert.equal(field.id, "pen-repair");
    assert.notEqual(field.label.toLowerCase().replaceAll(" ", "-"), field.id);
    const short = passageOutput(
      { edits: [["dropdown", [field.label, ...field.options], selected]] },
      passages,
      row.request,
      sources,
      16,
      undefined,
      names,
    );
    assert.equal(short.kind, "clarification", row.id);
  }
});

test("malformed dropdown replies leave both rooms unchanged and the valid request can be recovered as a source-linked structured revision", async () => {
  for (const row of fixtures) {
    const temp = mkdtempSync(join(tmpdir(), "workshop-dropdown-"));
    const file = join(temp, "room.sqlite");
    let db = createLocalStore(file);
    try {
      let reserved = 0,
        calls = 0;
      const provider = {
        model: "fixture:wrong-protocol",
        supportsReadbacks: true,
        async reserve() {
          reserved++;
        },
        async run(_system: string, user: string) {
          const prompt = JSON.parse(user);
          assert.ok(prompt.passages);
          assert.ok(
            Object.values(
              prompt.passages as Record<string, [string, number, string]>,
            ).some(
              ([id, , text]) =>
                id === row.nomination.sourceId && text === row.nomination.quote,
            ),
          );
          calls++;
          return { text: JSON.stringify(fullObject(row)) };
        },
      };
      const app = () =>
        createApi(
          createApp(db, {
            interpreterRevision: WORKSHOP_DECISION_SUBJECT_REVISION,
            provider,
          }),
        );
      let api = app();
      const owner = (await api("/api/rooms", {})).body as Session;
      const base = "/api/rooms/" + owner.roomId + "/";
      for (const doc of row.sources)
        for (let v = 0; v < doc.version; v++) {
          const resp = await api(
            base + "source",
            {
              id: doc.id,
              version: v,
              title: doc.title,
              text:
                v + 1 === doc.version ? doc.text : "Earlier synthetic source.",
            },
            owner,
          );
          assert.equal(resp.status, 200, JSON.stringify(resp.body));
        }
      assert.equal(
        (
          await api(
            base + "register",
            {
              head: 1,
              name: "Example attendee",
              ticketTier: "paid",
              quotedPriceCents: 2500,
              answers: {},
            },
            owner,
          )
        ).status,
        200,
      );
      const invite = (
        await api(
          base + "invite",
          { name: "Example editor", role: "editor" },
          owner,
        )
      ).body;
      const editor = (await api("/api/join", { code: invite.code }))
        .body as Session;
      const before = (await api(base + "state", undefined, editor)).body;
      const sourceIds = ["brief", ...row.sources.map((doc) => doc.id)];
      const payload = {
        baseHead: before.head,
        request: row.request,
        sourceIds,
      };
      const submit = await api(base + "interpret", payload, editor);
      assert.equal(submit.status, 200, JSON.stringify(submit.body));
      let pendingId;
      const stored = (await api(base + "state", undefined, editor)).body;
      const failed = stored.proposals.find(
        (p: { id: string }) => p.id === submit.body.proposalId,
      );
      assert.equal(failed.status, "error");
      assert.equal(failed.inference.code, "invalid_model_output");
      assert.deepEqual(failed.ops, []);
      if (row.expected === "valid") {
        const versionPins = Object.fromEntries(
          sourceIds.map((id) => [
            id,
            before.sources.find((s: { id: string }) => s.id === id).version,
          ]),
        );
        const res = await api(
          base + "propose",
          {
            ...payload,
            parentId: failed.id,
            sourceVersions: versionPins,
            ops: [row.nomination.op],
            citation: {
              sourceId: row.nomination.sourceId,
              quote: row.nomination.quote,
            },
          },
          editor,
        );
        assert.equal(res.status, 200, JSON.stringify(res.body));
        pendingId = res.body.proposalId;
      }
      db.close();
      db = createLocalStore(file);
      api = app();
      const after = (await api(base + "state", undefined, editor)).body;
      for (const key of ["head", "spec", "registrations", "approvals", "rules"])
        assert.deepEqual(after[key], before[key], key);
      assert.equal(after.registrations[0].quotedPriceCents, 2500);
      assert.equal(reserved, 1);
      assert.equal(calls, 1);
      if (row.expected === "protected")
        assert.deepEqual(
          after.proposals.filter((p: { id: string }) => p.id !== failed.id),
          before.proposals,
        );
      if (pendingId) {
        const draft = after.proposals.find(
          (p: { id: string }) => p.id === pendingId,
        );
        assert.equal(draft.status, "pending");
        assert.equal(draft.mode, "structured");
        assert.equal(draft.author.id, after.actor.id);
        assert.equal(draft.parentId, failed.id);
        assert.deepEqual(draft.ops, [row.nomination.op]);
        assert.deepEqual(draft.anchors, [
          { sourceId: row.nomination.sourceId, quote: row.nomination.quote },
        ]);
        const doc = row.sources.find((x) => x.id === row.nomination.sourceId)!;
        assert.equal(draft.sourceVersions[doc.id], doc.version);
      }
    } finally {
      db.close();
      rmSync(temp, { recursive: true, force: true });
    }
  }
});
