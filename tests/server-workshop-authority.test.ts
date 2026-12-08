import assert from "node:assert/strict";
import test from "node:test";
import { createLocalStore } from "../server/local-store.ts";
import { createApp } from "../server/http.ts";
import { createApi, type Session } from "./authority-client.ts";
import {
  WORKSHOP_ASSIGNMENT_REVISION,
  WORKSHOP_AUTHORITY_REVISION,
  type Output,
  type freezeContext,
} from "../server/ai.ts";
import { workshopAuthority } from "../server/workshop-authority.ts";
import { readFileSync } from "node:fs";
type Ctx = ReturnType<typeof freezeContext>;
function check(
  request: string,
  value: string | number,
  quote: string,
  docs: { id: string; text: string; title: string }[] = [],
  ref = "request-sample",
) {
  const sources = [
    { id: "request-sample", text: request, title: "Original request" },
    ...docs,
  ];
  const ctx = { request, sources, thread: [] } as unknown as Ctx;
  const draft: Extract<Output, { kind: "proposal" }> = {
    kind: "proposal",
    interpretation: "Fixture nomination",
    ops: [
      typeof value === "number"
        ? { op: "set", target: "priceCents", value }
        : { op: "set", target: "title", value },
    ],
    refs: [{ sourceId: ref, quote }],
  };
  return workshopAuthority(
    ctx,
    draft,
    new Map(sources.map((s) => [s.id, s.title])),
  );
}
test("a physical inscription, document title or outside publication cannot rename the local workshop", () => {
  const words = "Turned Lines";
  for (const r of [
    "Engrave “Turned Lines” on each medallion. Do not rename the workshop.",
    "Carve “Turned Lines” onto the maple relief.",
    "Publish the album as “Turned Lines”. This does not rename our workshop.",
  ])
    assert.ok(
      check(r, words, r.split(". ")[0] + (r.includes(". ") ? "." : ""))?.kind,
      r,
    );
  const text = "Propose a payment of $380 through the supplier portal.";
  assert.equal(
    check(
      "Follow the assignment in Fee motion. Travel Note is the finance cover sheet.",
      "Travel Note",
      "Travel Note is the finance cover sheet.",
      [
        { id: "motion", title: "Fee motion", text },
        { id: "travel", title: "Travel Note", text: "Background." },
      ],
    )?.kind,
    "clarification",
  );
  const local = "The workshop is to be titled “Turned Lines”.";
  assert.equal(check(local, words, local), undefined);
  const reuse =
    "The plaque reads “Turned Lines”. Use those words as the new name of this workshop.";
  assert.equal(
    check(reuse, words, "The plaque reads “Turned Lines”."),
    undefined,
  );
});
test("a value repeated by a comparison source cannot stand in for the editor's nominated decision", () => {
  const request =
    "Use Final minute for the approved workshop title. Archive sleeve is the album packaging.";
  const signed = "The final title of the workshop is “Still Water”.";
  const side = "The album in the archive is called “Still Water”.";
  const docs = [
    { id: "signed", title: "Final minute", text: signed },
    { id: "other", title: "Archive sleeve", text: side },
  ];
  assert.equal(
    check(request, "Still Water", side, docs, "other")?.kind,
    "clarification",
  );
  assert.equal(
    check(request, "Still Water", signed, docs, "signed"),
    undefined,
  );
});
test("a title shortlist needs an adopted winner; later confirmation can settle the decision", () => {
  const list = "Two headings were suggested: “Short Lines” and “Long Lines”.";
  const pending = " Neither has been signed off as the workshop name.";
  assert.equal(
    check(list + pending, "Long Lines", list)?.kind,
    "clarification",
  );
  const final = list + pending + " Our final workshop title is “Short Lines”.";
  assert.equal(check(final, "Long Lines", list)?.kind, "clarification");
  assert.equal(
    check(final, "Short Lines", "Our final workshop title is “Short Lines”."),
    undefined,
  );
  const title = "The workshop title is “Do Not Rename the Workshop”.";
  assert.equal(check(title, "Do Not Rename the Workshop", title), undefined);
});
test("a personal reservation or one sitting has different scope from a standing rate", () => {
  const own = "Quote $46.70 to Inez on their one clay-working reservation.";
  assert.equal(
    check(own + " Everybody else's workshop ticket should stay put.", 4670, own)
      ?.kind,
    "unsupported",
  );
  const duration = "Charge $46.70 for the evening sitting only.";
  assert.equal(check(duration, 4670, duration)?.kind, "unsupported");
  const all =
    "Charge every new attendee $46.70 for their own individual ticket.";
  assert.equal(check(all, 4670, all), undefined);
  const settled = "Set the price for every new paid ticket to $46.70.";
  assert.equal(
    check(
      "Keep Inez's existing $25 reservation unchanged. " + settled,
      4670,
      settled,
    ),
    undefined,
  );
});

// Original inputs and recorded typed nominations are observations from a closed
// local experiment. Rebind only the old immutable passage to this SQLite room's
// assigned identifiers. The provider is a test double and cannot contact a model.
test("the normal HTTP route persists the five disclosed decisions with the original source versions and unchanged workshop", async () => {
  const dir = new URL("../eval/source-intent-300/", import.meta.url);
  type Input = {
    id: string;
    request: string;
    sources: { id: string; title: string; version: number; text: string }[];
  };
  const samples = JSON.parse(
    readFileSync(new URL("inputs.json", dir), "utf8"),
  ) as Input[];
  const wanted = new Map([
    ["mail-b2a1dd4ccaf", "unsupported"],
    ["mail-285f7a39636", "unsupported"],
    ["mail-e5e5e79e593", "unsupported"],
    ["mail-521730327b4", "unsupported"],
    ["mail-599e6974650", "clarification"],
  ]);
  const records = readFileSync(new URL("outcomes.ndjson", dir), "utf8")
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
  for (const item of samples.filter((r) => wanted.has(r.id))) {
    const native = records.find(
      (r) => r.id === item.id && r.arm === "candidate",
    ).result.output;
    assert.equal(native.ops.length, 1);
    assert.equal(native.refs.length, 1);
    const [op] = native.ops,
      [ref] = native.refs;
    for (const rev of [
      WORKSHOP_ASSIGNMENT_REVISION,
      WORKSHOP_AUTHORITY_REVISION,
    ]) {
      const store = createLocalStore();
      try {
        let reserved = 0,
          dispatch = 0;
        const api = createApi(
          createApp(store, {
            interpreterRevision: rev,
            provider: {
              model: "fixture:recorded-type-and-source",
              supportsReadbacks: true,
              async reserve() {
                reserved++;
              },
              async run(_policy, body) {
                const passages = JSON.parse(body).passages as Record<
                  string,
                  [string, number, string]
                >;
                const key = Object.entries(passages).find(
                  ([, p]) =>
                    (p[0] === ref.sourceId ||
                      (p[0].startsWith("request-") &&
                        ref.sourceId.startsWith("request-"))) &&
                    p[2] === ref.quote,
                )?.[0];
                assert.ok(key, JSON.stringify(passages));
                dispatch++;
                return {
                  text: JSON.stringify({ edits: [[op.target, op.value, key]] }),
                };
              },
            },
          }),
        );
        const owner = (await api("/api/rooms", {})).body as Session;
        const base = "/api/rooms/" + owner.roomId + "/";
        for (const doc of item.sources) {
          for (let i = 0; i < doc.version; i++)
            assert.equal(
              (
                await api(
                  base + "source",
                  {
                    id: doc.id,
                    version: i,
                    title: doc.title,
                    text:
                      i + 1 === doc.version
                        ? doc.text
                        : "Prior source version.",
                  },
                  owner,
                )
              ).status,
              200,
            );
        }
        const invite = await api(
          base + "invite",
          { role: "editor", name: "Example reviewer" },
          owner,
        );
        const editor = (await api("/api/join", { code: invite.body.code }))
          .body as Session;
        const before = (await api(base + "state", undefined, editor)).body;
        const action = {
          baseHead: before.head,
          request: item.request,
          sourceIds: ["brief", ...item.sources.map((s) => s.id)],
        };
        const key = "recorded-case-" + item.id;
        const res = await api(base + "interpret", action, editor, key);
        assert.equal(res.status, 200, JSON.stringify(res.body));
        const again = await api(base + "interpret", action, editor, key);
        assert.equal(again.body.proposalId, res.body.proposalId);
        const after = (await api(base + "state", undefined, editor)).body;
        const proposal = after.proposals.find(
          (p: { id: string }) => p.id === res.body.proposalId,
        );
        assert.equal(proposal.author.id, after.actor.id);
        assert.equal(reserved, dispatch);
        assert.equal(dispatch, 1);
        assert.deepEqual(after.spec, before.spec);
        assert.equal(after.head, before.head);
        assert.deepEqual(after.approvals, before.approvals);
        assert.deepEqual(after.registrations, before.registrations);
        for (const doc of item.sources)
          assert.equal(proposal.sourceVersions[doc.id], doc.version);
        if (rev === WORKSHOP_ASSIGNMENT_REVISION) {
          assert.equal(proposal.status, "pending");
          assert.deepEqual(proposal.ops, native.ops);
        } else {
          assert.equal(proposal.status, wanted.get(item.id), item.id);
          assert.deepEqual(proposal.ops, []);
          assert.equal(
            proposal.inference.code,
            "unverified_workshop_authority",
          );
        }
      } finally {
        store.close();
      }
    }
  }
});
