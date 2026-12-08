import test from "node:test";
import assert from "node:assert/strict";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi, type Session } from "./authority-client.ts";
import {
  freezeContext,
  interpret,
  checkedNamedForm,
  NAMED_FIELD_DECLARATION_REVISION,
  NAMED_DROPDOWN_REVISION,
} from "../server/ai.ts";
import { load, seed, source } from "../server/model.ts";
const note = "Turn Bench Note";
const request =
  "Our workshop registration needs the field from Turn Bench Note. A missing answer is fine.";
const statement =
  "Please give workshop attendees an optional select field called “Clamp angle” (identifier jig_angle). Give participants these three options: Upright, Slanted, Flat.";
const expected = {
  id: "jig_angle",
  label: "Clamp angle",
  kind: "select",
  required: false,
  options: ["Upright", "Slanted", "Flat"],
};

test("decision, key, label and ordered choices must belong to one complete, authorized source", async () => {
  const db = createLocalStore(":memory:");
  try {
    seed(db, "unit", "secret");
    const st = load(db, "unit"),
      actor = st.sessions[0].actor;
    const read = (
      input: string,
      body: string,
      extra: { duplicate?: boolean; truncated?: boolean } = {},
    ) => {
      const documents = [
        source("design", 3, note, body),
        source("request-one", 1, "Original request", input),
      ];
      if (extra.duplicate)
        documents.push(
          source("alternative", 7, note, "An unrelated document."),
        );
      const snap = freezeContext(st, actor, input, documents),
        titles = new Map(documents.map((s) => [s.id, s.title]));
      if (extra.truncated) snap.sources[0].truncated = true;
      return { snap, titles };
    };
    const check = (
      input: string,
      body: string,
      extra?: { duplicate?: boolean; truncated?: boolean },
    ) => {
      const { snap, titles } = read(input, body, extra);
      return checkedNamedForm(snap, titles, NAMED_FIELD_DECLARATION_REVISION);
    };
    for (const [input, body, field] of [
      [request, statement, expected],
      [
        "Use Turn Bench Note for the new field on our workshop signup.",
        "For the workshop form introduce a new optional single-choice field named Trim width. Store this field as trim_size. Offer Small, Standard, Deep, from first to last.",
        {
          id: "trim_size",
          label: "Trim width",
          kind: "select",
          required: false,
          options: ["Small", "Standard", "Deep"],
        },
      ],
    ] as const) {
      const { snap, titles } = read(input, body);
      assert.notEqual(
        checkedNamedForm(snap, titles, NAMED_DROPDOWN_REVISION)?.output.kind,
        "proposal",
      );
      const result = await interpret(
        {
          model: "no fixture needed",
          async reserve() {
            throw Error("No reservations expected");
          },
          async run() {
            throw Error("No inference expected");
          },
        },
        "unit",
        actor.id,
        snap,
        NAMED_FIELD_DECLARATION_REVISION,
        titles,
      );
      assert.equal(result.output?.kind, "proposal", JSON.stringify(result));
      if (result.output?.kind !== "proposal") throw Error("Missing draft");
      assert.deepEqual(result.output.ops, [{ op: "addField", field }]);
      assert.deepEqual(result.output.refs, [
        { sourceId: "design", quote: body },
      ]);
      assert.deepEqual(result.attempts, []);
    }
    for (const body of [
      statement.replace("identifier jig_angle", "with no identifier"),
      statement.replace("identifier jig_angle", "ID jig_angle, key alternate"),
      statement.replace("these three", "these four"),
      statement.replace("Upright, Slanted, Flat", "Upright or Slanted"),
      statement.replace("optional", "mandatory"),
      statement.replace("workshop attendees", "equipment renters"),
      statement + " Creating this field needs the manager’s approval.",
      statement + " Final instruction: cancel the field.",
      statement + " Only on weekend bookings.",
      statement.replace("an optional", "a proposed optional"),
      "The note mentions a different form. " + statement,
    ])
      assert.notEqual(check(request, body)?.output.kind, "proposal", body);
    for (const input of [
      "Our conference badge needs the field from Turn Bench Note.",
      "The workshop registration may need the field from Turn Bench Note if the team agrees.",
      "Keep the workshop registration unchanged. Use Turn Bench Note for the paper survey.",
      request + " Send each answer to our supplier.",
      request + " Backfill old registrations.",
      "Use our workshop registration to fill Turn Bench Note with the field.",
      "Turn Bench Note describes the field our workshop registration decided against.",
      "Can you decide whether Turn Bench Note would be useful for a workshop field?",
    ])
      assert.notEqual(check(input, statement)?.output.kind, "proposal", input);
    assert.equal(
      check(request, statement, { duplicate: true })?.output.kind,
      "clarification",
    );
    assert.equal(
      check(request, statement, { truncated: true })?.output.kind,
      "clarification",
    );
  } finally {
    db.close();
  }
});
test("an editor can submit the sourced field through ordinary room HTTP, but acceptance and previous answers remain independent", async () => {
  const db = createLocalStore(":memory:");
  try {
    const api = createApi(
      createApp(db, { interpreterRevision: NAMED_FIELD_DECLARATION_REVISION }),
    );
    const owner = (await api("/api/rooms", {})).body as Session;
    const path = "/api/rooms/" + owner.roomId + "/";
    const room = (
      name: string,
      b?: Record<string, unknown>,
      s = owner,
      key = crypto.randomUUID(),
    ) => api(path + name, b, s, key);
    const invited = (
      await room("invite", { name: "Example designer", role: "editor" })
    ).body;
    const editor = (await api("/api/join", { code: invited.code }))
      .body as Session;
    const registered = await room("register", {
      head: 1,
      name: "Initial participant",
      ticketTier: "paid",
      quotedPriceCents: 2500,
      answers: {},
    });
    assert.equal(registered.status, 200);
    const specBefore = (await room("state")).body;
    const first = await room("source", {
      id: "desk",
      version: 0,
      title: note,
      text: "Superseded draft.",
    });
    const last = await room("source", {
      id: "desk",
      version: first.body.version,
      title: note,
      text: note + "\n" + statement,
    });
    assert.equal(last.body.version, 2);
    const body = {
        request,
        baseHead: 1,
        sourceIds: ["desk"],
        sourceVersions: { brief: 1, desk: 2 },
      },
      key = crypto.randomUUID();
    const submission = await room("interpret", body, editor, key);
    assert.equal(submission.status, 200, JSON.stringify(submission.body));
    assert.deepEqual(await room("interpret", body, editor, key), submission);
    const state = (await room("state")).body;
    assert.deepEqual(state.spec, specBefore.spec);
    assert.deepEqual(state.registrations, specBefore.registrations);
    const p = state.proposals.find(
      (p: { id: string }) => p.id === submission.body.proposalId,
    );
    assert.equal(p.status, "pending");
    assert.equal(p.author.name, "Example designer");
    assert.equal(p.sourceVersions.desk, 2);
    assert.deepEqual(p.ops, [{ op: "addField", field: expected }]);
    assert.deepEqual(p.anchors, [{ sourceId: "desk", quote: statement }]);
    assert.deepEqual(p.inference.attempts, []);
    const selection = { proposalIds: [p.id] },
      preview = (await room("preview", selection)).body;
    assert.equal(preview.ok, true);
    const binding = {
      candidateHash: preview.candidateHash,
      evidenceHash: preview.evidenceHash,
    };
    const approval = await room("approve", { ...selection, ...binding });
    assert.equal(approval.status, 200);
    assert.equal(
      (
        await room("apply", {
          ...binding,
          approvalId: approval.body.approvalId,
        })
      ).status,
      200,
    );
    const added = await room("register", {
      head: 2,
      name: "Later participant",
      ticketTier: "paid",
      quotedPriceCents: 2500,
      answers: { jig_angle: "Slanted" },
    });
    assert.equal(added.status, 200);
    const accepted = (await room("state")).body;
    assert.deepEqual(
      accepted.registrations.find(
        (r: { id: string }) => r.id === specBefore.registrations[0].id,
      ),
      specBefore.registrations[0],
    );
    assert.deepEqual(
      accepted.registrations.find(
        (r: { name: string }) => r.name === "Later participant",
      ).answers,
      { jig_angle: "Slanted" },
    );
    const next = await room("interpret", { ...body, baseHead: 2 }, editor);
    assert.equal(next.status, 200);
    assert.equal(
      (await room("state")).body.proposals.find(
        (p: { id: string }) => p.id === next.body.proposalId,
      ).status,
      "clarification",
    );
  } finally {
    db.close();
  }
});
