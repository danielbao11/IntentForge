import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi, type Session } from "./authority-client.ts";
import { quotedPriceChoices } from "../packages/semantic-engine/quoted-usd.ts";

test("a human selects an immutable price from a quota-limited request with unchanged authorization", async () => {
  const store = createLocalStore();
  let attempts = 0,
    reservations = 0;
  const app = createApp(store, {
    provider: {
      model: "fixture:daily-limit",
      supportsReadbacks: true,
      async reserve() {
        reservations++;
        throw Error("The daily inference allowance was reached.");
      },
      async run() {
        attempts++;
        throw Error("No provider call was authorized.");
      },
    },
  });
  const api = createApi(app);
  try {
    const owner = (await api("/api/rooms", {})).body as Session;
    const room = (
      route: string,
      data?: Record<string, unknown>,
      session = owner,
      key = crypto.randomUUID(),
    ) => api("/api/rooms/" + owner.roomId + "/" + route, data, session, key);
    async function join(name: string, role: string) {
      const invitation = await room("invite", { name, role });
      return (await api("/api/join", { code: invitation.body.code }))
        .body as Session;
    }
    const editor = await join("Example Contributor", "editor"),
      another = await join("Example Teammate", "editor"),
      viewer = await join("Observer", "viewer");
    const quote = "A future paid place costs $32.74.",
      sourceIds = ["blue-sign", "supplies"];
    assert.equal(
      (
        await room("source", {
          id: sourceIds[0],
          title: "Blue admission sign",
          text: quote,
          version: 0,
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await room("source", {
          id: sourceIds[1],
          title: "Supplies slip",
          text: "The paper cost $43.25.",
          version: 0,
        })
      ).status,
      200,
    );
    const request =
      "The counter slip is for supplies. For paid workshop seats use the amount on the blue sign.";
    const draft = await room("interpret", { request, sourceIds }, editor);
    assert.equal(draft.status, 429);
    assert.equal(draft.body.error.code, "quota_exhausted");
    const initial = (await room("state")).body;
    const old = initial.proposals.find(
      (p: any) => p.id === draft.body.proposalId,
    );
    assert.equal(old.status, "error");
    const sourceVersions = Object.fromEntries(
      [
        ...new Set([
          initial.rules.budget.sourceId,
          initial.rules.price.sourceId,
          ...sourceIds,
        ]),
      ].map((id) => [
        id,
        initial.sources.find((s: any) => s.id === id).version,
      ]),
    );
    const payload = {
      request,
      parentId: old.id,
      sourceId: sourceIds[0],
      sourceIds,
      quote,
      literal: "$32.74",
      baseHead: initial.head,
      sourceVersions,
    };
    for (const [patch, code] of [
      [{ sourceId: "brief" }, "unquoted_price"],
      [
        { literal: "$32.7", quote: "A future paid place costs $32.7" },
        "unquoted_price",
      ],
      [{ request: "An edited original." }, "original_request_changed"],
      [{ sourceIds: [sourceIds[0]] }, "source_missing"],
      [{ baseHead: 0 }, "stale_proposal"],
      [{ sourceVersions: {} }, "stale_source"],
    ] as const)
      assert.equal(
        (await room("confirmprice", { ...payload, ...patch }, editor)).body
          .error.code,
        code,
      );
    for (const user of [another, viewer])
      assert.equal((await room("confirmprice", payload, user)).status, 403);
    const key = crypto.randomUUID();
    const good = await room("confirmprice", payload, editor, key);
    assert.equal(good.status, 200);
    assert.deepEqual(
      (await room("confirmprice", payload, editor, key)).body,
      good.body,
    );
    assert.equal(
      (
        await room(
          "confirmprice",
          { ...payload, literal: "$43.25" },
          editor,
          key,
        )
      ).status,
      409,
    );
    const s = (await room("state")).body,
      p = s.proposals.find((p: any) => p.id === good.body.proposalId);
    assert.equal(p.mode, "structured");
    assert.equal(p.author.id, old.author.id);
    assert.equal(p.parentId, old.id);
    assert.equal(p.inference, undefined);
    assert.equal(p.request, request);
    assert.deepEqual(p.sourceIds, old.sourceIds);
    assert.deepEqual(p.priceConfirmation, {
      literal: "$32.74",
      previousCents: 2500,
    });
    assert.deepEqual(p.ops, [{ op: "set", target: "priceCents", value: 3274 }]);
    assert.deepEqual(p.anchors, [{ sourceId: "blue-sign", quote }]);
    assert.equal(
      s.proposals.find((p: any) => p.id === old.id).supersededBy,
      p.id,
    );
    assert.equal(s.head, 1);
    const selection = {
      proposalIds: [p.id],
      replacePrice: true,
      rationale: "Confirm the posted quote for one new booking.",
    };
    const preview = (await room("preview", selection)).body;
    assert.equal(preview.ok, true);
    assert.equal(preview.spec.priceCents, 3274);
    const hashes = {
      candidateHash: preview.candidateHash,
      evidenceHash: preview.evidenceHash,
    };
    assert.equal(
      (await room("approve", { ...selection, ...hashes }, editor)).status,
      403,
    );
    const approval = await room("approve", { ...selection, ...hashes });
    assert.equal(approval.status, 200);
    assert.equal(
      (
        await room("source", {
          id: "blue-sign",
          title: "Blue admission sign",
          text: "A future paid place costs $35.",
          version: 1,
        })
      ).status,
      200,
    );
    assert.equal(
      (await room("apply", { ...hashes, approvalId: approval.body.approvalId }))
        .body.error.code,
      "stale_source",
    );
    assert.equal(
      (await room("refresh", { proposalId: p.id }, editor)).body.error.code,
      "price_review_required",
    );
    const end = (await room("state")).body;
    assert.equal(end.head, 1);
    assert.equal(end.spec.priceCents, 2500);
    assert.deepEqual(
      end.sourceHistory.find(
        (s: any) =>
          s.id === "blue-sign" && s.version === p.sourceVersions["blue-sign"],
      ).text,
      quote,
    );
    assert.equal(attempts, 0);
    assert.equal(reservations, 1);
  } finally {
    store.close();
  }
});

test("manual quotation of a contributor's own words stores a pinned source without an AI binding", async () => {
  const store = createLocalStore(),
    api = createApi(createApp(store));
  try {
    const owner = (await api("/api/rooms", {})).body as Session;
    const request =
      "Use $29.85 for new tickets. Historical quotes of $25 stay in place.";
    const res = await api(
      "/api/rooms/" + owner.roomId + "/confirmprice",
      {
        request,
        sourceIds: ["brief"],
        sourceId: "@request",
        baseHead: 1,
        sourceVersions: { brief: 1 },
        quote: "Use $29.85 for new tickets.",
        literal: "$29.85",
      },
      owner,
    );
    assert.equal(res.status, 200);
    const s = (
      await api("/api/rooms/" + owner.roomId + "/state", undefined, owner)
    ).body;
    const p = s.proposals.find((p: any) => p.id === res.body.proposalId),
      anchor = p.anchors[0];
    assert.equal(p.mode, "structured");
    assert.equal(p.inference, undefined);
    assert.equal(s.spec.priceCents, 2500);
    assert.match(anchor.sourceId, /^request-/);
    assert.equal(anchor.quote, "Use $29.85 for new tickets.");
    assert.equal(p.sourceVersions[anchor.sourceId], 1);
    assert.equal(
      s.sourceHistory.find((d: any) => d.id === anchor.sourceId).text,
      request,
    );
  } finally {
    store.close();
  }
});

test("a human citation preserves complete USD tokens and keeps separate quoted alternatives", () => {
  assert.deepEqual(quotedPriceChoices("Old $25.00; new USD 31.40."), [
    { quote: "Old $25.00", literal: "$25.00", cents: 2500 },
    { quote: "new USD 31.40.", literal: "USD 31.40", cents: 3140 },
  ]);
  for (const text of [
    "CAD $25.81",
    "CA$25.81",
    "$12.346",
    "The refund was -$5.40.",
  ])
    assert.deepEqual(quotedPriceChoices(text), [], text);
});
