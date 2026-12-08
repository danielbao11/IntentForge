import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { selectedEditScope } from "../server/selected-edit-scope.ts";
import { reviewSettingApplicability } from "../server/setting-applicability.ts";
import type { Op } from "../packages/semantic-engine/types.ts";
import { createApi } from "./authority-client.ts";

const field = {
  op: "addField",
  field: {
    id: "grip-type",
    label: "Grip type",
    kind: "select",
    required: false,
    options: ["Soft", "Firm", "Ribbed"],
  },
} as const;
const money = (value: number): Op => ({
  op: "set",
  target: "priceCents",
  value,
});
const title = (value: string): Op => ({ op: "set", target: "title", value });
const draft = (op: Op, sourceId: string, quote: string) => ({
  kind: "proposal" as const,
  interpretation: "Use the supplied line.",
  ops: [op],
  refs: [{ sourceId, quote }],
});
type Case = {
  name: string;
  request: string;
  doc?: string;
  quote: string;
  op: Op;
  expected: string;
  old: string;
  stored?: Op;
  competing?: boolean;
};
const standing =
  "The approved replacement rate is 38.64 dollars for one paid seat from now on.";
const explicit =
  "Add optional Grip type, key grip, as a single-choice menu ordered Soft, Firm, Ribbed.";
const ambiguous = "USD 63.22 might be admission, the kit, or the sum of both.";
const cases: Case[] = [
  {
    name: "past signage and a standing price",
    request: "Apply the price change from the Amber record.",
    doc:
      "The old ticket entry on yesterday's board has been erased. " + standing,
    quote: standing,
    op: money(3864),
    old: "unsupported",
    expected: "pending",
    stored: money(3864),
  },
  {
    name: "a price on a time-limited display",
    request: "Apply the price change from the Amber record.",
    doc:
      "The old ticket entry on yesterday's board has been erased. " +
      standing +
      " Applies only on Tuesdays.",
    quote: standing,
    op: money(3864),
    old: "clarification",
    expected: "clarification",
  },
  {
    name: "the editor's photograph",
    request:
      "Rename the press office's cover photograph “Dinner at Dusk” in the asset library.",
    quote:
      "Rename the press office's cover photograph “Dinner at Dusk” in the asset library.",
    op: title("Dinner at Dusk"),
    old: "pending",
    expected: "unsupported",
  },
  {
    name: "one person's fee",
    request:
      "Charge only the returning guest on this booking 31.04 USD and keep all other tickets unchanged.",
    quote:
      "Charge only the returning guest on this booking 31.04 USD and keep all other tickets unchanged.",
    op: money(3104),
    old: "pending",
    expected: "unsupported",
  },
  {
    name: "the exact storage key",
    request: explicit,
    quote: explicit,
    op: {
      ...field,
      field: { ...field.field, options: [...field.field.options] },
    },
    old: "pending",
    expected: "pending",
    stored: {
      ...field,
      field: { ...field.field, id: "grip", options: [...field.field.options] },
    },
  },
  {
    name: "unsettled fee role",
    request:
      "Use Amber record for the pricing discussion. Shelved Amber record is obsolete.",
    doc: ambiguous,
    competing: true,
    quote: ambiguous,
    op: money(6322),
    old: "pending",
    expected: "clarification",
  },
  {
    name: "a source name is not an answer to a form decision",
    request:
      "Use Amber record for the form decision and keep Shelved Amber record for reference.",
    doc: "Amber record. We do not have the replacement choices for the optional form question yet.",
    quote: "Amber record.",
    competing: true,
    op: title("Amber record"),
    old: "pending",
    expected: "clarification",
  },
];
for (const c of cases)
  test("normal SQLite room — " + c.name, async () => {
    for (const version of [
      "workshop-interpreter/22.2",
      "workshop-interpreter/22.3",
    ] as const) {
      const store = createLocalStore();
      try {
        let calls = 0;
        const api = createApi(
          createApp(store, {
            interpreterRevision: version,
            provider: {
              model: "fixed-synthetic-draft",
              supportsReadbacks: c.name !== "unsettled fee role",
              async reserve() {},
              async run(_system, user) {
                calls++;
                const wire = JSON.parse(user);
                const keys = Object.keys(wire.passages ?? {});
                const p = keys.find((k) => wire.passages[k][2] === c.quote);
                const sourceId = c.doc
                  ? "doc-amber"
                  : Object.values(wire.passages ?? {})
                      .map((r) => (r as string[])[0])
                      .find((id) => id.startsWith("request-"));
                assert.ok(sourceId, c.name);
                const input =
                  c.op.op === "addField" && p
                    ? {
                        edits: [
                          [
                            "fields",
                            [
                              "dropdown",
                              [c.op.field.label, c.op.field.options],
                              p,
                            ],
                          ],
                        ],
                      }
                    : c.op.op === "set" && p
                      ? { edits: [[c.op.target, c.op.value, p]] }
                      : draft(c.op, sourceId, c.quote);
                return { text: JSON.stringify(input) };
              },
            },
          }),
        );
        const owner = (await api("/api/rooms", {})).body,
          prefix = "/api/rooms/" + owner.roomId + "/";
        const docs = c.doc
          ? [
              { id: "doc-amber", title: "Amber record", text: c.doc },
              ...(c.competing
                ? [
                    {
                      id: "doc-shelved",
                      title: "Shelved Amber record",
                      text: "The earlier layout was withdrawn.",
                    },
                  ]
                : []),
            ]
          : [];
        for (const d of docs)
          assert.equal(
            (await api(prefix + "source", { ...d, version: 0 }, owner)).status,
            200,
          );
        const initial = (await api(prefix + "state", undefined, owner)).body;
        const payload = {
          request: c.request,
          baseHead: initial.head,
          sourceIds: ["brief", ...docs.map((d) => d.id)],
          sourceVersions: {
            brief: 1,
            ...Object.fromEntries(docs.map((d) => [d.id, 1])),
          },
        };
        const key = crypto.randomUUID(),
          r = await api(prefix + "interpret", payload, owner, key);
        assert.equal(r.status, 200, JSON.stringify(r.body));
        assert.deepEqual(
          await api(prefix + "interpret", payload, owner, key),
          r,
        );
        const state = (await api(prefix + "state", undefined, owner)).body;
        const saved = state.proposals.find(
          (p: { id: string }) => p.id === r.body.proposalId,
        );
        assert.equal(
          saved.status,
          version.endsWith(".3") ? c.expected : c.old,
          JSON.stringify({ case: c.name, version, saved }),
        );
        assert.deepEqual(
          saved.ops,
          saved.status === "pending"
            ? [version.endsWith(".3") && c.stored ? c.stored : c.op]
            : [],
        );
        assert.deepEqual(state.spec, initial.spec);
        assert.equal(state.head, initial.head);
        assert.equal(calls, 1);
        if (saved.status === "pending")
          assert.ok(
            saved.anchors.some(
              (a: { quote: string }) =>
                a.quote.includes(c.quote) || c.quote.includes(a.quote),
            ),
          );
      } finally {
        store.close();
      }
    }
  });

test("a current display or publication date cannot silently make a scheduled price permanent", () => {
  const p = draft(
    money(2300),
    "memo",
    "Set the ticket price to $23 on tomorrow's price board.",
  );
  assert.equal(
    reviewSettingApplicability(
      "Apply the price from the memo.",
      p,
      [{ id: "memo", text: p.refs[0].quote }],
      true,
    ).kind,
    "unsupported",
  );
});
test("discussing alternatives, explicitly adopting a document name, and naming the workshop itself remain possible", () => {
  const established =
    ambiguous +
    " The committee approved the standing ticket price of USD 63.22 for everyone.";
  for (const [o, r, s, t] of [
    [
      draft(money(6322), "doc", established),
      "Use the ruling.",
      established,
      "Ruling",
    ],
    [
      draft(title("Ruling"), "doc", "Ruling."),
      "Use the note's name as our workshop title.",
      "Ruling.",
      "Ruling",
    ],
    [
      draft(
        title("A New Name"),
        "request",
        "Rename the Photo Workshop to A New Name.",
      ),
      "Rename the Photo Workshop to A New Name.",
      "Rename the Photo Workshop to A New Name.",
      undefined,
    ],
  ] as const)
    assert.deepEqual(
      selectedEditScope(o, r, { id: o.refs[0].sourceId, text: s }, t),
      o,
    );
});
