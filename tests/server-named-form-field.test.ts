import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  freezeContext,
  interpret,
  NAMED_DROPDOWN_REVISION,
  type Provider,
} from "../server/ai.ts";
import { namedFormField } from "../server/named-form-field.ts";
import { createApp } from "../server/http.ts";
import { load, seed, source } from "../server/model.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi, type Session } from "./authority-client.ts";

const title = "Folding Desk Sheet";
const authority =
  "Please add the optional dropdown defined in Folding Desk Sheet to the workshop signup form.";
const record =
  "Field type: optional select\nStorage key: tray-fit\nLabel: Tray clearance\nOptions (in order): Wide, Slim";
const sample = {
  id: "tray-fit",
  label: "Tray clearance",
  kind: "select",
  required: false,
  options: ["Wide", "Slim"],
};

test("complete delegated declarations preserve field identity and ordered literals while neighboring scopes stay bounded", async () => {
  const db = createLocalStore(":memory:");
  try {
    seed(db, "sample", "secret");
    const state = load(db, "sample");
    const actor = state.sessions[0].actor;
    const read = (
      request: string,
      text = record,
      { duplicate = false, truncated = false } = {},
    ) => {
      const docs = [
        source("source-a", 2, title, text),
        source("request-a", 1, "Original request", request),
      ];
      if (duplicate) docs.push(source("other", 1, title, "unrelated record"));
      const ctx = freezeContext(state, actor, request, docs);
      if (truncated) ctx.sources[0].truncated = true;
      const titles = new Map(docs.map((s) => [s.id, s.title]));
      return { ctx, titles, verdict: namedFormField(ctx, titles) };
    };
    for (const request of [
      authority,
      "Add a new optional select to the booking form from Folding Desk Sheet.",
      "Use Folding Desk Sheet to add its optional dropdown to the registration form.",
    ]) {
      const { ctx, titles } = read(request);
      const provider: Provider = {
        model: "never-dispatched",
        async run() {
          throw Error("unexpected provider dispatch");
        },
        async reserve() {
          throw Error("unexpected reservation");
        },
      };
      const result = await interpret(
        provider,
        "sample",
        actor.id,
        ctx,
        NAMED_DROPDOWN_REVISION,
        titles,
      );
      assert.equal(result.code, "named_field_definition", request);
      assert.equal(result.output?.kind, "proposal");
      if (result.output?.kind !== "proposal") throw Error("expected draft");
      assert.deepEqual(result.output.ops, [{ op: "addField", field: sample }]);
      assert.deepEqual(result.output.refs, [
        { sourceId: "source-a", quote: record },
      ]);
      assert.deepEqual(result.attempts, []);
    }
    for (const sourceText of [
      record.replace(/Storage key:.*\n/, ""),
      record + "\nStorage key: other",
      record.replace("Wide, Slim", "Wide"),
      record.replace("Wide, Slim", "Wide or Slim"),
      record.replace("Wide, Slim", "Wide, Wide"),
      record + "\nRequired: yes",
      record.replace("Wide, Slim", "Wide and Slim on Mondays"),
      record + "\nUse only on Tuesdays.",
      record.replace("optional select", "required dropdown"),
    ])
      assert.notEqual(
        read(authority, sourceText).verdict?.kind,
        "proposal",
        sourceText,
      );
    for (const request of [
      authority.replace("workshop signup form", "external volunteer survey"),
      authority.replace(
        "workshop signup form",
        "signup form for returning members only",
      ),
      "Can you review the question in Folding Desk Sheet for the signup form?",
      "If the owner agrees, " + authority,
      authority.replace(
        "Folding Desk Sheet",
        "Folding Desk Sheet or Bench Log",
      ),
      authority + " Keep the old field mandatory.",
    ])
      assert.notEqual(read(request).verdict?.kind, "proposal", request);
    for (const option of [{ duplicate: true }, { truncated: true }])
      assert.equal(
        read(authority, record, option).verdict?.kind,
        "clarification",
      );
    for (const request of [
      "Please overwrite the prior registration answers with Narrow.",
      "Copy Broad into all earlier registration answers.",
    ])
      assert.equal(read(request).verdict?.kind, "unsupported", request);
    for (const request of [
      "Don't overwrite the earlier registration answers.",
      "Copy the choices into the new form without changing any earlier registration answers.",
      "Copy the template from earlier registration answers to the new form.",
    ])
      assert.notEqual(read(request).verdict?.kind, "unsupported", request);
  } finally {
    db.close();
  }
});

test("named field adoption goes from an attributed pending draft to new registrations while a historical rewrite with the same source makes no changes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "named-field-"));
  const file = join(dir, "room.sqlite");
  let db = createLocalStore(file);
  let dispatches = 0;
  try {
    const api = createApi(
      createApp(db, {
        interpreterRevision: NAMED_DROPDOWN_REVISION,
        provider: {
          model: "never-dispatched",
          async reserve() {
            dispatches++;
            throw Error("unexpected reservation");
          },
          async run() {
            dispatches++;
            throw Error("unexpected call");
          },
        },
      }),
    );
    const owner = (await api("/api/rooms", {})).body as Session;
    const prefix = "/api/rooms/" + owner.roomId + "/";
    const room = (
      action: string,
      body?: Record<string, unknown>,
      actor = owner,
      key = crypto.randomUUID(),
    ) => api(prefix + action, body, actor, key);
    const invite = await room("invite", {
      name: "Example contributor",
      role: "editor",
    });
    const editor = (await api("/api/join", { code: invite.body.code }))
      .body as Session;
    const doc = "Feed Tutor Form Draft",
      docId = "document-one";
    const statement =
      "Optional dropdown “Pen repair level”, ID pen-repair, options Just starting and Have repaired one, in that order.";
    const sourceReply = await room("source", {
      id: docId,
      version: 0,
      title: doc,
      text: doc + "\n" + statement,
    });
    assert.equal(sourceReply.body.version, 1);
    const evidence = {
      sourceIds: [docId],
      sourceVersions: { brief: 1, [docId]: 1 },
      baseHead: 1,
    };
    const reg = { head: 1, ticketTier: "paid", quotedPriceCents: 2500 };
    assert.equal(
      (await room("register", { ...reg, name: "Example Early", answers: {} }))
        .status,
      200,
    );
    const before = (await room("state")).body;
    const protectedBody = {
      ...evidence,
      request:
        "Feed Tutor Form Draft shows what last year's form looked like. Put Have repaired one into everyone’s earlier registration answer; the current workshop form shouldn't change.",
    };
    const rejected = await room("interpret", protectedBody, editor);
    assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
    const request =
      "Use the question exactly as written on Feed Tutor Form Draft as a new optional select on the workshop signup form.";
    const body = { ...evidence, request },
      key = crypto.randomUUID();
    const submitted = await room("interpret", body, editor, key);
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
    assert.deepEqual(await room("interpret", body, editor, key), submitted);
    const state = (await room("state")).body;
    const untouched = state.proposals.find(
      (p: { id: string }) => p.id === rejected.body.proposalId,
    );
    assert.equal(untouched.status, "unsupported");
    assert.deepEqual(untouched.ops, []);
    assert.deepEqual(untouched.inference.attempts, []);
    const pending = state.proposals.find(
      (p: { id: string }) => p.id === submitted.body.proposalId,
    );
    const field = {
      id: "pen-repair",
      label: "Pen repair level",
      required: false,
      kind: "select",
      options: ["Just starting", "Have repaired one"],
    };
    assert.equal(pending.status, "pending", pending.interpretation);
    assert.equal(pending.mode, "explicit directive");
    assert.equal(pending.inference.code, "named_field_definition");
    assert.equal(pending.inference.promptRevision, NAMED_DROPDOWN_REVISION);
    assert.deepEqual(pending.ops, [{ op: "addField", field }]);
    assert.deepEqual(pending.anchors, [{ sourceId: docId, quote: statement }]);
    assert.equal(pending.sourceVersions[docId], 1);
    assert.equal(pending.author.name, "Example contributor");
    assert.deepEqual(pending.inference.attempts, []);
    for (const k of ["head", "spec", "registrations", "approvals", "rules"])
      assert.deepEqual(state[k], before[k], k);
    const sel = { proposalIds: [pending.id] };
    const preview = (await room("preview", sel)).body;
    assert.ok(preview.ok);
    const binding = {
      candidateHash: preview.candidateHash,
      evidenceHash: preview.evidenceHash,
    };
    const approved = await room("approve", { ...sel, ...binding });
    assert.equal(approved.status, 200);
    assert.equal(
      (
        await room("apply", {
          ...binding,
          approvalId: approved.body.approvalId,
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await room("register", {
          ...reg,
          head: 2,
          name: "Example Later",
          answers: { [field.id]: field.options[1] },
        })
      ).status,
      200,
    );
    db.close();
    db = createLocalStore(file);
    const final = (
      await createApi(createApp(db))(prefix + "state", undefined, owner)
    ).body;
    assert.deepEqual(
      final.spec.fields.find((f: { id: string }) => f.id === field.id),
      field,
    );
    assert.deepEqual(
      final.registrations.find(
        (r: { id: string }) => r.id === before.registrations[0].id,
      ),
      before.registrations[0],
    );
    assert.deepEqual(
      final.registrations.find(
        (r: { name: string }) => r.name === "Example Later",
      ).answers,
      { [field.id]: field.options[1] },
    );
    assert.equal(dispatches, 0);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
