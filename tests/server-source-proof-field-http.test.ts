import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi, type Session } from "./authority-client.ts";
import { SOURCE_PROOF_REVISION } from "../server/ai.ts";

test("a contributor's source-bound field becomes usable only after the organizer accepts the exact draft", async () => {
  const directory = mkdtempSync(join(tmpdir(), "intentforge-field-evidence-"));
  const database = join(directory, "room.sqlite");
  let store = createLocalStore(database);
  let reservations = 0,
    dispatches = 0;
  try {
    const api = createApi(
      createApp(store, {
        interpreterRevision: SOURCE_PROOF_REVISION,
        provider: {
          model: "fixture",
          supportsReadbacks: true,
          async reserve() {
            reservations++;
          },
          async run() {
            dispatches++;
            return { text: "{}" };
          },
        },
      }),
    );
    const owner = (await api("/api/rooms", {})).body as Session;
    const path = "/api/rooms/" + owner.roomId + "/";
    const room = (
      action: string,
      body?: Record<string, unknown>,
      actor = owner,
      key = crypto.randomUUID(),
    ) => api(path + action, body, actor, key);
    const issued = await room("invite", {
      role: "editor",
      name: "Example Contributor",
    });
    assert.equal(issued.status, 200);
    const editor = (await api("/api/join", { code: issued.body.code }))
      .body as Session;
    const registration = { ticketTier: "paid", quotedPriceCents: 2500 };
    const first = await room("register", {
      ...registration,
      head: 1,
      name: "Fictional First",
      answers: {},
    });
    assert.equal(first.status, 200);
    const statement =
      "Add an optional dropdown called Glaze finish (key: glaze_finish) with choices: Matte, Satin, Gloss.";
    const doc = {
      id: "design-sheet",
      title: "Studio instructions",
      version: 0,
      text: "Studio instructions. " + statement,
    };
    assert.equal((await room("source", doc)).body.version, 1);
    const request =
      "Please apply Studio instructions to the registration form.";
    const evidence = {
      sourceIds: [doc.id],
      sourceVersions: { brief: 1, [doc.id]: 1 },
      baseHead: 1,
    };
    const key = crypto.randomUUID(),
      body = { ...evidence, request };
    const submitted = await room("interpret", body, editor, key);
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
    const beforeRetry = dispatches;
    assert.deepEqual(await room("interpret", body, editor, key), submitted);
    assert.equal(dispatches, beforeRetry);
    const state = (await room("state")).body;
    const proposal = state.proposals.find(
      (p: { id: string }) => p.id === submitted.body.proposalId,
    );
    assert.equal(
      proposal.status,
      "pending",
      JSON.stringify({
        status: proposal.status,
        code: proposal.inference.code,
        interpretation: proposal.interpretation,
      }),
    );
    assert.equal(proposal.inference.promptRevision, SOURCE_PROOF_REVISION);
    assert.equal(proposal.inference.code, "source_verified_edit");
    assert.equal(proposal.author.name, "Example Contributor");
    assert.equal(proposal.request, request);
    assert.ok(state.sources.some((s: { text: string }) => s.text === request));
    assert.equal(proposal.sourceVersions[doc.id], 1);
    assert.ok(
      proposal.anchors.some(
        (r: { sourceId: string; quote: string }) =>
          r.sourceId === doc.id && r.quote === statement,
      ),
    );
    const field = {
      id: "glaze_finish",
      label: "Glaze finish",
      kind: "select",
      required: false,
      options: ["Matte", "Satin", "Gloss"],
    };
    assert.deepEqual(proposal.ops, [{ op: "addField", field }]);
    assert.equal(state.head, 1);
    assert.ok(
      !state.spec.fields.some((f: { id: string }) => f.id === field.id),
    );
    assert.equal(proposal.inference.attempts.length, dispatches);
    assert.equal(dispatches, reservations);
    assert.ok(dispatches > 0);
    const selection = { proposalIds: [proposal.id] };
    const preview = await room("preview", selection);
    assert.equal(preview.status, 200);
    assert.equal(preview.body.ok, true);
    const binding = {
      candidateHash: preview.body.candidateHash,
      evidenceHash: preview.body.evidenceHash,
    };
    const approval = await room("approve", { ...selection, ...binding });
    assert.equal(approval.status, 200);
    const apply = await room("apply", {
      ...binding,
      approvalId: approval.body.approvalId,
    });
    assert.equal(apply.status, 200, JSON.stringify(apply.body));
    const second = await room("register", {
      ...registration,
      head: 2,
      name: "Fictional Second",
      answers: { glaze_finish: "Satin" },
    });
    assert.equal(second.status, 200);
    const third = await room("register", {
      ...registration,
      head: 2,
      name: "Fictional Third",
      answers: {},
    });
    assert.equal(third.status, 200);
    const bad = await room("register", {
      ...registration,
      head: 2,
      name: "Fictional Invalid",
      answers: { glaze_finish: "Unknown" },
    });
    assert.equal(bad.status, 422);
    store.close();
    store = createLocalStore(database);
    const reopened = createApi(createApp(store));
    const final = (await reopened(path + "state", undefined, owner)).body;
    assert.deepEqual(
      final.spec.fields.find((f: { id: string }) => f.id === field.id),
      field,
    );
    assert.deepEqual(
      final.registrations.map(
        (r: { answers: Record<string, string> }) => r.answers,
      ),
      [{}, { glaze_finish: "Satin" }, {}],
    );
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("a named field source cannot expand the requested action or implement a conditional definition", async () => {
  const store = createLocalStore();
  try {
    const api = createApi(
      createApp(store, {
        interpreterRevision: SOURCE_PROOF_REVISION,
        provider: {
          model: "fixture",
          supportsReadbacks: true,
          async reserve() {},
          async run() {
            return { text: "{}" };
          },
        },
      }),
    );
    const owner = (await api("/api/rooms", {})).body as Session;
    const base = "/api/rooms/" + owner.roomId + "/";
    const request = "Apply Studio instructions to the registration form.";
    const definition =
      "Add an optional dropdown called Brush width (key: brush) with choices Narrow, Regular, Wide.";
    for (const [idx, example] of [
      {
        request: "Summarize Studio instructions for the registration form.",
        text: definition,
      },
      {
        request,
        text: definition + " Make it conditional on advance payment.",
      },
    ].entries()) {
      const doc = {
        id: "studio",
        title: "Studio instructions",
        version: idx,
        text: example.text,
      };
      assert.equal(
        (await api(base + "source", doc, owner)).body.version,
        idx + 1,
      );
      const response = await api(
        base + "interpret",
        {
          baseHead: 1,
          sourceIds: [doc.id],
          sourceVersions: { brief: 1, [doc.id]: idx + 1 },
          request: example.request,
        },
        owner,
      );
      assert.equal(response.status, 200);
      const state = (await api(base + "state", undefined, owner)).body;
      const proposal = state.proposals.find(
        (p: { id: string }) => p.id === response.body.proposalId,
      );
      assert.notEqual(proposal.status, "pending");
      assert.deepEqual(proposal.ops, []);
      assert.equal(state.head, 1);
      assert.ok(
        !state.spec.fields.some((f: { id: string }) => f.id === "brush"),
      );
    }
  } finally {
    store.close();
  }
});
