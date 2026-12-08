import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  WORKSHOP_AUTHORITY_REVISION,
  WORKSHOP_DECISION_SUBJECT_REVISION,
  type freezeContext,
  type Output,
} from "../server/ai.ts";
import { workshopAuthority } from "../server/workshop-authority.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi, type Session } from "./authority-client.ts";

const historical = new URL("../eval/transfer/", import.meta.url);
const id = "t05";
const item = (
  JSON.parse(readFileSync(new URL("inputs.json", historical), "utf8")) as {
    id: string;
    request: string;
  }[]
).find((x) => x.id === id)!;
const receipt = readFileSync(
  new URL("results/receipts.ndjson", historical),
  "utf8",
)
  .trim()
  .split("\n")
  .map((s) => JSON.parse(s))
  .find((r) => r.id === id && r.arm === "previous");
const draft = receipt.output as Extract<Output, { kind: "proposal" }>;
const original = draft.refs[0];
test("the original observed t05 value and sentence remain valid independently of the opening hours", () => {
  const check = (text: string, scoped: boolean) =>
    workshopAuthority(
      {
        request: text,
        sources: [{ id: original.sourceId, text, version: 1 }],
        thread: [],
      } as unknown as ReturnType<typeof freezeContext>,
      draft,
      undefined,
      scoped,
    );
  assert.equal(
    item.request,
    "Change the public workshop name to “Type at 6”. The doors still open at five.",
  );
  assert.deepEqual(draft.ops, [
    { op: "set", target: "title", value: "Type at 6" },
  ]);
  assert.equal(check(item.request, false)?.kind, "clarification");
  assert.equal(check(item.request, true), undefined);
  for (const time of [
    "Our doors will still open at noon.",
    "The windows still open at 9:30 am.",
    "The ticket desk is still open until six tomorrow.",
  ])
    assert.equal(check(original.quote + " " + time, true), undefined, time);
  for (const decision of [
    "The decision is still open at five.",
    "The workshop title is still open.",
    "These title alternatives are still open at noon.",
    "The doors still open at five, but the proposed title is still open.",
    "Neither heading has been signed off as the workshop name.",
  ])
    assert.equal(
      check(original.quote + " " + decision, true)?.kind,
      "clarification",
      decision,
    );
});
test("the same SQLite room entrypoint clarifies an unresolved title and drafts the historically sourced rename", async () => {
  for (const revision of [
    WORKSHOP_AUTHORITY_REVISION,
    WORKSHOP_DECISION_SUBJECT_REVISION,
  ]) {
    const store = createLocalStore();
    try {
      let attempts = 0,
        reservations = 0;
      const api = createApi(
        createApp(store, {
          interpreterRevision: revision,
          provider: {
            model: "fixture:t05-receipt",
            supportsReadbacks: true,
            async reserve() {
              reservations++;
            },
            async run(_p, txt) {
              attempts++;
              const passages = Object.entries(
                JSON.parse(txt).passages as Record<
                  string,
                  [string, number, string]
                >,
              );
              const key = passages.find(
                ([, p]) =>
                  p[0].startsWith("request-") && p[2] === original.quote,
              )?.[0];
              assert.ok(key);
              return {
                text: JSON.stringify({ edits: [["title", "Type at 6", key]] }),
              };
            },
          },
        }),
      );
      const owner = (await api("/api/rooms", {})).body as Session,
        base = "/api/rooms/" + owner.roomId + "/";
      const before = (await api(base + "state", undefined, owner)).body;
      for (const [request, expected] of [
        [
          item.request,
          revision === WORKSHOP_AUTHORITY_REVISION
            ? "clarification"
            : "pending",
        ],
        [
          original.quote + " The title decision is still open at five.",
          "clarification",
        ],
      ]) {
        const res = await api(
          base + "interpret",
          { request, sourceIds: ["brief"], baseHead: before.head },
          owner,
        );
        assert.equal(res.status, 200, JSON.stringify(res.body));
        const state = (await api(base + "state", undefined, owner)).body;
        const proposal = state.proposals.find(
          (p: { id: string }) => p.id === res.body.proposalId,
        );
        assert.equal(proposal.status, expected, request);
        assert.deepEqual(proposal.ops, expected === "pending" ? draft.ops : []);
        if (expected === "pending")
          assert.ok(
            proposal.anchors.some(
              (a: { quote: string }) => a.quote === original.quote,
            ),
          );
        assert.equal(state.head, before.head);
        assert.deepEqual(state.spec, before.spec);
        assert.deepEqual(state.approvals, before.approvals);
      }
      assert.equal(reservations, attempts);
    } finally {
      store.close();
    }
  }
});
