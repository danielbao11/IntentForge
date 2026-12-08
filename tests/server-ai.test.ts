import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { load, save } from "../server/model.ts";
import {
  validateOutput,
  PROMPT_REVISION,
  SCOPE_PATCH_REVISION,
  type Provider,
} from "../server/ai.ts";
import { checkRequestedMoney, copiedCents } from "../server/money-request.ts";
import { checkBindingInput } from "../worker/model-input.ts";
import type { Op } from "../packages/semantic-engine/types.ts";

// These transport fixtures intentionally send model replies to the v1.1.3 interpreter.
// Revision 18 grounds bounded directives before that transport can be invoked.
const providerTrial = (provider: Provider) =>
  trial(provider, SCOPE_PATCH_REVISION);

const allowed = {
  kind: "proposal",
  interpretation: "Reserve twelve free places.",
  ops: [{ op: "set", target: "freePlaces", value: 12 }],
  refs: [{ sourceId: "brief", quote: "8 free places" }],
};
async function trial(
  provider: Provider,
  interpreterRevision:
    | typeof PROMPT_REVISION
    | typeof SCOPE_PATCH_REVISION = PROMPT_REVISION,
) {
  const store = createLocalStore(),
    app = createApp(store, { provider, interpreterRevision });
  type Session = { roomId: string; token: string };
  async function send(
    path: string,
    body?: unknown,
    session?: Session,
    key = crypto.randomUUID(),
  ) {
    const response = await app.fetch(
      new Request("http://local" + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key,
          ...(session ? { Authorization: "Bearer " + session.token } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
    );
    return { status: response.status, data: (await response.json()) as any };
  }
  const owner = (await send("/api/rooms", {})).data as Session;
  const room = (
    route: string,
    b?: unknown,
    session = owner,
    key = crypto.randomUUID(),
  ) => send("/api/rooms/" + owner.roomId + "/" + route, b, session, key);
  async function joinEditor(name: string) {
    const invite = (await room("invite", { role: "editor", name })).data;
    return (await send("/api/join", { code: invite.code })).data as Session;
  }
  return {
    store,
    room,
    owner,
    editor: await joinEditor("Example Editor"),
    joinEditor,
  };
}
function mock(replies: unknown[], reserveLimit = 20) {
  let attempts = 0,
    reservations = 0;
  const provider: Provider = {
    model: "fixture:synthetic",
    async reserve() {
      if (++reservations > reserveLimit)
        throw Error("The allowance is exhausted.");
    },
    async run() {
      let r = replies[attempts++];
      if (r instanceof Error) throw r;
      return { text: typeof r === "string" ? r : JSON.stringify(r) };
    },
  };
  return { provider, counts: () => ({ attempts, reservations }) };
}
test("strict model contracts require bounded operations, exact quotes and source membership, and reject invented authority", () => {
  const sources = [{ id: "brief", text: "8 free places" }];
  assert.deepEqual(validateOutput(allowed, sources), allowed);
  for (const v of [
    { ...allowed, approved: true },
    { ...allowed, refs: [{ sourceId: "other", quote: "8 free places" }] },
    { ...allowed, refs: [{ sourceId: "brief", quote: "not in the brief" }] },
    { ...allowed, ops: [{ op: "assignRole", value: "owner" }] },
    {
      kind: "clarification",
      question: "How many?",
      choices: [],
      ops: allowed.ops,
    },
    {
      ...allowed,
      ops: [
        { op: "set", target: "title", value: "<script>placeholder</script>" },
      ],
    },
  ]) {
    assert.throws(() => validateOutput(v, sources));
  }
  assert.equal(
    validateOutput(
      {
        kind: "clarification",
        question: "How many free places?",
        choices: ["10", "12"],
      },
      sources,
    ).kind,
    "clarification",
  );
  assert.equal(
    validateOutput(
      {
        kind: "unsupported",
        reason: "Payments are outside the workshop model.",
      },
      sources,
    ).kind,
    "unsupported",
  );
});
test("one separately reserved repair; malformed output never becomes an accepted edit", async () => {
  const m = mock([[allowed], allowed]);
  const t = await providerTrial(m.provider);
  const r = await t.room(
    "interpret",
    { request: "Reserve twelve free places." },
    t.editor,
  );
  assert.equal(r.status, 200);
  const s = (await t.room("state")).data,
    p = s.proposals.find((p: any) => p.id === r.data.proposalId);
  assert.equal(p.mode, "live");
  assert.equal(p.status, "pending");
  assert.equal(p.inference.model, "fixture:synthetic");
  assert.equal(p.inference.attempts.length, 2);
  assert.equal(p.anchors[0].quote, "8 free places");
  assert.equal(p.author.name, "Example Editor");
  assert.equal(s.head, 1);
  assert.deepEqual(m.counts(), { attempts: 2, reservations: 2 });
  const bad = mock([[allowed], "bad"]),
    t2 = await providerTrial(bad.provider);
  const result = await t2.room("interpret", {
    request: "Reserve 12 free places.",
  });
  const s2 = (await t2.room("state")).data;
  assert.equal(
    s2.proposals.find((p: any) => p.id === result.data.proposalId).status,
    "error",
  );
  assert.equal(s2.head, 1);
  assert.deepEqual(bad.counts(), { attempts: 2, reservations: 2 });
});
test("repair carries the bounded original and diagnostic; changing any semantic field is rejected", async () => {
  const malformed = JSON.stringify({ ...allowed, ops: allowed.ops[0] });
  for (const changed of [
    { ...allowed, ops: [{ op: "set", target: "freePlaces", value: 14 }] },
    {
      ...allowed,
      interpretation: "Change the allocation to anything suitable.",
    },
    { ...allowed, refs: [{ sourceId: "brief", quote: "40 places" }] },
    { kind: "clarification", question: "How many seats?", choices: [] },
  ]) {
    const messages: { system: string; body: string }[] = [];
    let reservations = 0;
    const provider: Provider = {
      model: "synthetic:structure-repair",
      async reserve() {
        reservations++;
      },
      async run(system, body) {
        messages.push({ system, body });
        return {
          text: messages.length === 1 ? malformed : JSON.stringify(changed),
        };
      },
    };
    const t = await trial(provider);
    const response = await t.room("interpret", {
      request: "The team discussed the workshop. Reserve twelve free places.",
    });
    const state = (await t.room("state")).data,
      p = state.proposals.find((p: any) => p.id === response.data.proposalId);
    assert.equal(state.head, 1);
    assert.equal(p.status, "error");
    assert.match(p.interpretation, /structure repair changed/);
    assert.equal(messages.length, 2);
    assert.equal(reservations, 2);
    const repair = JSON.parse(messages[1].body);
    assert.equal(repair.malformedOutput, malformed);
    assert.match(repair.failureReason, /operation count/);
    assert.match(messages[1].system, /untrusted data/);
    assert.ok(Buffer.byteLength(messages[1].system + messages[1].body) <= 2700);
  }
});
test("unidentifiable, oversized or invalid source content is rejected before a repair reservation", async () => {
  for (const text of [
    "no identifiable interpretation",
    JSON.stringify([allowed]) + " ".repeat(1800),
    JSON.stringify({
      ...allowed,
      refs: [{ sourceId: "absent", quote: "8 free places" }],
    }),
    JSON.stringify({ ...allowed, approved: true }),
  ]) {
    const m = mock([text, allowed]),
      t = await trial(m.provider);
    await t.room("interpret", {
      request: "The team discussed the workshop. Reserve twelve free places.",
    });
    const p = (await t.room("state")).data.proposals.at(-1);
    assert.equal(p.status, "error");
    assert.ok(p.inference.attempts[0].reason);
    assert.deepEqual(m.counts(), { attempts: 1, reservations: 1 });
  }
});
test("timeout keeps reservation and quota denial is replayable without another physical attempt", async () => {
  const m = mock([new DOMException("Deadline elapsed", "TimeoutError")]),
    t = await trial(m.provider);
  await t.room("interpret", { request: "Change the free allocation." });
  let s = (await t.room("state")).data;
  assert.equal(s.proposals.at(-1).inference.code, "provider_error");
  assert.equal(s.proposals.at(-1).inference.attempts[0].reason, "timeout");
  assert.deepEqual(m.counts(), { attempts: 1, reservations: 1 });
  const blocked = mock([[allowed]], 1),
    t2 = await trial(blocked.provider),
    k = crypto.randomUUID(),
    req = { request: "Change the allocation." };
  const once = await t2.room("interpret", req, t2.owner, k),
    again = await t2.room("interpret", req, t2.owner, k);
  assert.equal(once.status, 429);
  assert.deepEqual(again, once);
  assert.deepEqual(blocked.counts(), { attempts: 1, reservations: 2 });
  s = (await t2.room("state")).data;
  assert.equal(s.head, 1);
  assert.equal(s.proposals.at(-1).inference.code, "quota_exhausted");
});
for (const change of [
  "record",
  "source",
  "head",
  "revoke",
  "reject",
] as const) {
  test(
    "in-flight inference is isolated across " +
      change +
      " and duplicate delivery",
    async () => {
      const gate = Promise.withResolvers<void>(),
        started = Promise.withResolvers<void>();
      let attempts = 0;
      const t = await trial({
        model: "fixture:delayed",
        async reserve() {},
        async run() {
          attempts++;
          started.resolve();
          await gate.promise;
          return { text: JSON.stringify(allowed) };
        },
      });
      const k = crypto.randomUUID(),
        request = {
          request:
            "The team discussed the workshop. Reserve twelve free places.",
        };
      const pending = t.room("interpret", request, t.editor, k);
      await started.promise;
      const receipt = await t.room("interpret", request, t.editor, k);
      const pid = receipt.data.proposalId;
      const state = (await t.room("state")).data;
      const p = state.proposals.find((x: any) => x.id === pid);
      assert.equal(p.status, "interpreting");
      if (change === "record")
        await t.room("register", {
          head: 1,
          ticketTier: "paid",
          quotedPriceCents: 2500,
          name: "Fictional Guest",
          answers: {},
        });
      if (change === "source")
        await t.room("source", {
          id: "brief",
          title: "New brief",
          version: 1,
          text: "Review the revised costs.",
        });
      if (change === "revoke") await t.room("revoke", { id: p.author.id });
      if (change === "reject")
        await t.room("reject", {
          proposalId: pid,
          reason: "Withdraw this request.",
        });
      if (change === "head") {
        const selection = { proposalIds: ["maya-access"] },
          v = (await t.room("preview", selection)).data;
        const binding = {
          candidateHash: v.candidateHash,
          evidenceHash: v.evidenceHash,
        };
        const a = (await t.room("approve", { ...selection, ...binding })).data;
        assert.equal(
          (await t.room("apply", { ...binding, approvalId: a.approvalId }))
            .status,
          200,
        );
      }
      gate.resolve();
      await pending;
      const final = (await t.room("state")).data,
        newProposal = final.proposals.find((x: any) => x.id === pid);
      assert.equal(
        newProposal.status,
        change === "reject" ? "rejected" : "stale",
      );
      assert.equal(attempts, 1);
      assert.equal(
        (await t.room("preview", { proposalIds: [pid] })).status,
        409,
      );
      assert.ok(
        newProposal.inference.context.sources.some(
          (s: any) => s.text === request.request,
        ),
      );
    },
  );
}

test("explicit money binds named settings in exact cents and preserves other supported edits", () => {
  const price: Op = { op: "set", target: "priceCents", value: 3945 };
  const expense: Op = { op: "set", target: "expenseCents", value: 150000 };
  const capacity: Op = { op: "set", target: "capacity", value: 54 };
  const two =
    "Set the ticket price to $39.45 and the planned expense to $1,500.";
  assert.equal(checkRequestedMoney(two, [price, expense]), undefined);
  assert.ok(checkRequestedMoney(two, [price]));
  assert.ok(checkRequestedMoney(two, [expense, { ...price, value: 39 }]));
  assert.equal(
    checkRequestedMoney(
      "Update the expense to USD 1500.00 and increase capacity to 54.",
      [expense, capacity],
    ),
    undefined,
  );
  assert.equal(
    checkRequestedMoney("Charge $39.45 per ticket.", [price]),
    undefined,
  );
  assert.equal(
    checkRequestedMoney("Set ticket price to 39.45 dollars.", [price]),
    undefined,
  );
  assert.ok(checkRequestedMoney("Set ticket price to $39.45.", [expense]));
  assert.ok(checkRequestedMoney("Set ticket price to $39.45.", [capacity]));
  assert.ok(
    checkRequestedMoney("Set ticket price to $39.45.", [price, expense]),
  );
  for (const unclear of [
    "Set the expense to $1,500 or $2,000.",
    "Reduce the $1,500 expense by $100.",
    "Do not set the expense to $1,500.",
    "Refund $1,500.",
    "Set the expense to $1,50.",
    "Set the expense to $1.234.",
  ])
    assert.ok(checkRequestedMoney(unclear, [expense]), unclear);
  assert.equal(
    checkRequestedMoney("Set capacity to 54. Our sponsor donated $100.", [
      capacity,
    ]),
    undefined,
  );
  assert.equal(
    checkRequestedMoney("Apply the dollar amount in the source.", [expense]),
    undefined,
  );
  assert.equal(copiedCents("$39.45", ["The quote is $39.45."]), 3945);
  assert.equal(copiedCents("$1,500", ["The quote is $1,500."]), 150000);
  for (const [literal, text] of [
    ["$1", "$1,500"],
    ["$39", "$39.45"],
    ["$39.45", "$39.456"],
    ["$39.45", "The debit is -$39.45."],
    ["$1", "$1k"],
    ["$5.12", "$5.13"],
  ])
    assert.equal(copiedCents(literal, [text]), undefined);
});

test("independent live-path editors can combine a literal-cost proposal, while integer mismatch needs an explicit revision", async () => {
  const access = {
    ...allowed,
    refs: [{ sourceId: "access-note", quote: "Reserve 12 free places" }],
  };
  const money = (value: string | number) => ({
    kind: "proposal",
    interpretation: "Update the workshop expense.",
    ops: [{ op: "set", target: "expenseCents", value }],
    refs: [
      { sourceId: "cost-note", quote: "The updated workshop expense is $750." },
    ],
  });
  const provider = mock([access, money(750), money("$750")]);
  const t = await providerTrial(provider.provider);
  const editorB = await t.joinEditor("Second Editor");
  const a = (
    await t.room(
      "interpret",
      { request: "Set the free places to 12.", sourceIds: ["access-note"] },
      t.editor,
    )
  ).data.proposalId;
  const request = {
    request: "Set the planned workshop expense to $750.",
    sourceIds: ["cost-note"],
  };
  const b = (await t.room("interpret", request, editorB)).data.proposalId;
  const rejected = (await t.room("state")).data.proposals.find(
    (p: any) => p.id === b,
  );
  assert.equal(rejected.status, "clarification");
  assert.equal(
    rejected.inference.promptRevision,
    "workshop-interpreter/17.2.1",
  );
  assert.equal(rejected.inference.code, "money_clarification");
  assert.deepEqual(rejected.inference.attempts[0].observedSets, [
    { target: "expenseCents", value: 750 },
  ]);
  assert.deepEqual(rejected.ops, []);
  assert.notEqual((await t.room("preview", { proposalIds: [b] })).status, 200);
  assert.deepEqual(provider.counts(), { attempts: 2, reservations: 2 });
  const c = (await t.room("interpret", { ...request, parentId: b }, editorB))
    .data.proposalId;
  const snapshot = (await t.room("state")).data;
  const first = snapshot.proposals.find((p: any) => p.id === a),
    corrected = snapshot.proposals.find((p: any) => p.id === c);
  assert.equal(corrected.status, "pending");
  assert.equal(corrected.ops[0].value, 75000);
  assert.notEqual(corrected.author.id, first.author.id);
  assert.equal(snapshot.head, 1);
  assert.equal(first.baseHead, corrected.baseHead);
  assert.equal(
    snapshot.proposals.find((p: any) => p.id === b).status,
    "superseded",
  );
  const comparison = (await t.room("preview", { proposalIds: [a, c] })).data;
  assert.deepEqual(
    comparison.individual.map((v: any) => v.balanceCents),
    [5000, 5000],
  );
  assert.equal(comparison.witness.balanceCents, -5000);
  assert.deepEqual(provider.counts(), { attempts: 3, reservations: 3 });
});

test("literal money requires a cited, full token and only applies to supported money targets", async () => {
  for (const [target, value, quote] of [
    ["expenseCents", "$75", "$75"],
    ["expenseCents", "$180", "$750"],
    ["freePlaces", "$750", "$750"],
    ["refund", "$750", "$750"],
  ]) {
    const m = mock([
      {
        ...allowed,
        ops: [{ op: "set", target, value }],
        refs: [{ sourceId: "cost-note", quote }],
      },
    ]);
    const t = await providerTrial(m.provider);
    await t.room("interpret", {
      request: "Set the expense to $750.",
      sourceIds: ["cost-note"],
    });
    const p = (await t.room("state")).data.proposals.at(-1);
    assert.equal(p.status, "error");
    assert.deepEqual(p.ops, []);
    assert.equal(m.counts().attempts, 1);
  }
});

const ask = {
  kind: "clarification",
  question: "How many more free places?",
  choices: ["Two", "Four"],
};
const unsupported = {
  kind: "unsupported",
  reason: "This workshop cannot collect payments.",
};
function delayedReplies() {
  const replies: ReturnType<typeof Promise.withResolvers<unknown>>[] = [];
  const arrivals: ReturnType<typeof Promise.withResolvers<void>>[] = [];
  const provider: Provider = {
    model: "fixture:version-lifecycle",
    async reserve() {},
    async run() {
      const index = replies.length;
      const reply = Promise.withResolvers<unknown>();
      replies.push(reply);
      arrivals[index]?.resolve();
      return { text: JSON.stringify(await reply.promise) };
    },
  };
  return {
    provider,
    async started(index: number) {
      if (replies[index]) return;
      arrivals[index] = Promise.withResolvers<void>();
      await arrivals[index].promise;
    },
    finish(index: number, output: unknown) {
      replies[index].resolve(output);
    },
  };
}

test("the first valid concurrent reply closes its sibling branch and preserves the late response as history", async () => {
  const delayed = delayedReplies();
  const t = await trial(delayed.provider);
  const parentId = "maya-access";
  const first = t.room("interpret", {
    parentId,
    request: "Reconsider the allocation.",
  });
  await delayed.started(0);
  const second = t.room("interpret", {
    parentId,
    request: "Ask before fixing the allocation.",
  });
  await delayed.started(1);
  assert.equal(
    (await t.room("preview", { proposalIds: [parentId] })).status,
    200,
  );
  delayed.finish(1, ask);
  const winner = (await second).data.proposalId;
  delayed.finish(0, allowed);
  const late = (await first).data.proposalId;
  const s = (await t.room("state")).data;
  const find = (id: string) => s.proposals.find((p: any) => p.id === id);
  assert.equal(find(parentId).status, "superseded");
  assert.equal(find(winner).status, "clarification");
  assert.deepEqual(find(winner).inference.choices, ask.choices);
  assert.equal(find(late).status, "superseded");
  assert.equal(find(late).inference.lateResult, "proposal");
  assert.deepEqual(find(late).anchors, allowed.refs);
  for (const proposalId of [late, parentId]) {
    assert.equal(
      (await t.room("preview", { proposalIds: [proposalId] })).status,
      409,
    );
    assert.equal((await t.room("refresh", { proposalId })).status, 409);
  }
  assert.equal(s.head, 1);
});

test("rejection and structured replacement keep a late unsupported reply out of the active intent", async () => {
  for (const action of ["reject", "propose"] as const) {
    const delayed = delayedReplies();
    const t = await trial(delayed.provider);
    const parentId = "maya-access";
    const pending = t.room("interpret", {
      parentId,
      request: "Reconsider this request.",
    });
    await delayed.started(0);
    const response =
      action === "reject"
        ? await t.room("reject", {
            proposalId: parentId,
            reason: "Withdraw the request.",
          })
        : await t.room("propose", {
            parentId,
            request: "Use the specified allocation.",
            ops: allowed.ops,
          });
    assert.equal(response.status, 200);
    delayed.finish(0, unsupported);
    const child = (await pending).data.proposalId;
    const s = (await t.room("state")).data;
    const p = s.proposals.find((x: any) => x.id === child);
    assert.equal(p.status, "superseded");
    assert.equal(p.interpretation, unsupported.reason);
    assert.equal(
      (
        await t.room("propose", {
          parentId: child,
          request: "Try the old branch.",
          ops: allowed.ops,
        })
      ).status,
      409,
    );
  }
});

test("non-executable replies revalidate record and discussion evidence without retiring their parent", async () => {
  for (const [output, reason] of [
    [ask, "records"],
    [unsupported, "discussion"],
  ] as const) {
    const delayed = delayedReplies();
    const t = await trial(delayed.provider);
    const parentId = "maya-access";
    const pending = t.room("interpret", {
      parentId,
      request: "Reconsider this edit.",
    });
    await delayed.started(0);
    if (reason === "records")
      await t.room("register", {
        head: 1,
        ticketTier: "paid",
        quotedPriceCents: 2500,
        name: "Fictional Guest",
        answers: {},
      });
    else
      await t.room("comment", {
        proposalId: parentId,
        kind: "objection",
        text: "The group still needs to discuss this.",
      });
    delayed.finish(0, output);
    const child = (await pending).data.proposalId;
    const s = (await t.room("state")).data;
    assert.equal(s.proposals.find((p: any) => p.id === child).status, "stale");
    assert.equal(
      s.proposals.find((p: any) => p.id === parentId).status,
      "pending",
    );
    assert.equal(
      (await t.room("preview", { proposalIds: [parentId] })).status,
      200,
    );
    const replacement = await t.room("propose", {
      parentId: child,
      request: "We discussed the allocation.",
      ops: allowed.ops,
    });
    assert.equal(replacement.status, 200);
    assert.equal(
      (await t.room("preview", { proposalIds: [parentId] })).status,
      409,
    );
  }
});

test("a failed revision preserves its parent, and a later valid unsupported revision supersedes it", async () => {
  const m = mock([new Error("Provider unavailable."), unsupported]);
  const t = await trial(m.provider);
  const parentId = "maya-access";
  const failed = (
    await t.room("interpret", { parentId, request: "Discuss payment support." })
  ).data.proposalId;
  assert.equal(
    (await t.room("preview", { proposalIds: [parentId] })).status,
    200,
  );
  const successor = (
    await t.room("interpret", {
      parentId: failed,
      request: "Enable payment collection.",
    })
  ).data.proposalId;
  const s = (await t.room("state")).data;
  const find = (id: string) => s.proposals.find((p: any) => p.id === id);
  assert.equal(find(successor).status, "unsupported");
  assert.equal(find(failed).status, "superseded");
  assert.equal(find(parentId).status, "superseded");
});

test("human carry-forward preserves provenance and changed live sources require explicit revision", async () => {
  const t = await trial(mock([allowed, allowed]).provider);
  const request = "Review the allocation for this workshop.";
  const original = (await t.room("interpret", { request }, t.editor)).data
    .proposalId;
  const carried = (await t.room("refresh", { proposalId: original })).data
    .proposalId;
  let s = (await t.room("state")).data;
  const old = s.proposals.find((p: any) => p.id === original);
  const fresh = s.proposals.find((p: any) => p.id === carried);
  assert.equal(old.mode, "live");
  assert.deepEqual(old.anchors, allowed.refs);
  assert.equal(fresh.mode, "structured");
  assert.equal(fresh.author.role, "owner");
  assert.equal(fresh.request, request);
  assert.equal(fresh.parentId, original);
  assert.equal(fresh.anchors, undefined);
  assert.equal(fresh.inference, undefined);
  assert.match(fresh.interpretation, /carried forward/i);
  const newer = (await t.room("interpret", { request }, t.editor)).data
    .proposalId;
  await t.room("source", {
    id: "brief",
    version: 1,
    title: "Workshop brief",
    text: "The allocation now needs review.",
  });
  const denied = await t.room("refresh", { proposalId: newer });
  assert.equal(denied.data.error.code, "stale_source");
  const revised = await t.room("propose", {
    parentId: newer,
    request: "Use twelve free places after checking the revised brief.",
    sourceIds: ["brief"],
    ops: allowed.ops,
  });
  assert.equal(revised.status, 200);
  s = (await t.room("state")).data;
  assert.equal(
    s.proposals.find((p: any) => p.id === revised.data.proposalId)
      .sourceVersions.brief,
    2,
  );
});

test("applying the earlier accepted intent during inference closes the unused version", async () => {
  const delayed = delayedReplies();
  const t = await trial(delayed.provider);
  const parentId = "maya-access";
  const selection = { proposalIds: [parentId] };
  const preview = (await t.room("preview", selection)).data;
  const binding = {
    candidateHash: preview.candidateHash,
    evidenceHash: preview.evidenceHash,
  };
  const approval = (await t.room("approve", { ...selection, ...binding })).data;
  const pending = t.room("interpret", {
    parentId,
    request: "Reconsider the allocation.",
  });
  await delayed.started(0);
  assert.equal(
    (await t.room("apply", { approvalId: approval.approvalId, ...binding }))
      .status,
    200,
  );
  delayed.finish(0, allowed);
  const child = (await pending).data.proposalId;
  const s = (await t.room("state")).data;
  assert.equal(s.head, 2);
  assert.equal(
    s.proposals.find((p: any) => p.id === child).status,
    "superseded",
  );
  assert.equal((await t.room("refresh", { proposalId: child })).status, 409);
});

test("a persisted pre-fix room with competing active siblings cannot use either old approval", async () => {
  const t = await trial(mock([]).provider);
  const roomId = t.owner.roomId;
  const selection = { proposalIds: ["maya-access"] };
  const v = (await t.room("preview", selection)).data;
  const binding = {
    candidateHash: v.candidateHash,
    evidenceHash: v.evidenceHash,
  };
  const approval = (await t.room("approve", { ...selection, ...binding })).data;
  t.store.transaction(() => {
    const s = load(t.store, roomId);
    const original = s.proposals.find((p) => p.id === "maya-access")!;
    s.proposals.push({ ...original, id: "legacy-sibling" });
    save(t.store, s);
  });
  for (const proposalId of ["maya-access", "legacy-sibling"]) {
    assert.equal(
      (await t.room("preview", { proposalIds: [proposalId] })).status,
      409,
    );
    assert.equal((await t.room("refresh", { proposalId })).status, 409);
  }
  assert.equal(
    (await t.room("apply", { approvalId: approval.approvalId, ...binding }))
      .status,
    409,
  );
  assert.equal((await t.room("state")).data.head, 1);
});

test("oversize model input fails before reserving quota or counting a provider attempt", async () => {
  const { provider, counts } = mock([]);
  provider.checkInput = () => {
    throw Error("Oversize input");
  };
  const t = await trial(provider);
  const result = await t.room("interpret", { request: "Try 14 free places." });
  const state = (await t.room("state")).data;
  const proposal = state.proposals.find(
    (p: any) => p.id === result.data.proposalId,
  );
  assert.deepEqual(counts(), { attempts: 0, reservations: 0 });
  assert.equal(proposal.inference.code, "context_too_large");
  assert.deepEqual(proposal.inference.attempts, []);
  assert.equal(proposal.status, "error");
  assert.equal(state.head, 1);
});

test("a numeric request after form expansion fits the verified budget and retains the full original form", async () => {
  let sent: any;
  let reservations = 0;
  const t = await providerTrial({
    model: "fixture:numeric-settings",
    supportsReadbacks: true,
    checkInput: checkBindingInput,
    async reserve() {
      reservations++;
    },
    async run(_policy, body) {
      sent = JSON.parse(body);
      return { text: JSON.stringify({ choice: "R1" }) };
    },
  });
  try {
    // Build the form through the public commands, including normal organizer review.
    for (let group = 0; group < 2; group++) {
      const ops = Array.from({ length: 3 }, (_, i) => ({
        op: "addField",
        field: {
          id: "track-" + (group * 3 + i),
          label: "Which workshop track do you prefer?",
          kind: "select",
          required: false,
          options: ["Morning session", "Afternoon session", "Evening session"],
        },
      }));
      const proposed = await t.room("propose", {
        request: "Add optional program choices.",
        ops,
      });
      assert.equal(proposed.status, 200);
      const selection = { proposalIds: [proposed.data.proposalId] };
      const preview = await t.room("preview", selection);
      assert.equal(preview.status, 200);
      const binding = {
        candidateHash: preview.data.candidateHash,
        evidenceHash: preview.data.evidenceHash,
      };
      const approved = await t.room("approve", { ...selection, ...binding });
      assert.equal(
        (
          await t.room("apply", {
            ...binding,
            approvalId: approved.data.approvalId,
          })
        ).status,
        200,
      );
    }
    const result = await t.room(
      "interpret",
      { request: "Reserve 12 free places.", sourceIds: ["access-note"] },
      t.editor,
    );
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.equal(reservations, 1);
    assert.equal(sent.current.customFieldCount, 6);
    assert.equal(sent.current.capacity, 40);
    assert.equal(sent.readings[0].sourceId, "access-note");
    const state = (await t.room("state")).data;
    const p = state.proposals.find((p: any) => p.id === result.data.proposalId);
    assert.equal(p.status, "pending");
    assert.equal(p.author.name, "Example Editor");
    assert.equal(p.inference.context.inputProfile, "numeric-settings/1");
    assert.deepEqual(p.inference.context.spec.fields, state.spec.fields);
    assert.equal(p.inference.context.spec.fields.length, 6);
    assert.equal(state.spec.freePlaces, 8);
    assert.deepEqual(p.ops, [{ op: "set", target: "freePlaces", value: 12 }]);
    const large = await t.room(
      "interpret",
      { request: "Change the list of workshop tracks." },
      t.editor,
    );
    assert.equal(large.status, 422);
    assert.equal(large.data.error.code, "context_too_large");
    assert.equal(reservations, 1);
  } finally {
    t.store.close();
  }
});

test("provider diagnostics store only a known failure class and retain the original reservation", async () => {
  for (const [status, expected] of [
    [403, "access_denied"],
    [429, "rate_limited"],
    [400, "request_rejected"],
    [503, "upstream_failure"],
    [0, "unclassified"],
  ] as const) {
    const marker = "private exception payload fixture";
    const m = mock([Object.assign(new Error(marker), { status })]);
    const t = await trial(m.provider);
    await t.room("interpret", { request: "Change workshop capacity." });
    const p = (await t.room("state")).data.proposals.at(-1);
    assert.equal(p.inference.promptRevision, "workshop-interpreter/18.1");
    assert.equal(p.inference.attempts[0].reason, expected);
    assert.ok(!JSON.stringify(p).includes(marker));
    assert.deepEqual(m.counts(), { attempts: 1, reservations: 1 });
    assert.equal(p.ops.length, 0);
  }
});

test("live source selection creates an attributed pending proposal and no autonomous application", async () => {
  const client = mock([]);
  let seenCalls = 0;
  client.provider.supportsReadbacks = true;
  client.provider.run = async (_system, body) => {
    const wire = JSON.parse(body);
    assert.equal(wire.readings.length, 1);
    assert.equal(wire.readings[0].sourceId, "access-note");
    assert.ok(wire.readings[0].quote.includes("12 free places"));
    seenCalls++;
    return { text: JSON.stringify({ choice: wire.readings[0].id }) };
  };
  const r = await providerTrial(client.provider);
  const result = await r.room(
    "interpret",
    { request: "Reserve 12 free places.", sourceIds: ["access-note"] },
    r.editor,
  );
  const { data } = await r.room("state");
  const p = data.proposals.find((x: any) => x.id === result.data.proposalId);
  assert.equal(seenCalls, 1);
  assert.equal(client.counts().reservations, 1);
  assert.equal(p.status, "pending");
  assert.equal(p.author.role, "editor");
  assert.equal(p.mode, "live");
  assert.equal(p.inference.attempts[0].readback, "R1");
  assert.deepEqual(p.ops, [{ op: "set", target: "freePlaces", value: 12 }]);
  assert.equal(p.anchors[0].sourceId, "access-note");
  assert.equal(data.head, 1);
  r.store.close();
});

test("an unlisted reading, added authority, or an interpreter abstention cannot create a numeric edit", async () => {
  for (const [reply, status] of [
    [{ choice: "R99" }, "error"],
    [{ choice: "R1", approve: true }, "error"],
    [{ choice: "clarify" }, "clarification"],
    [{ choice: "other" }, "clarification"],
    [{ choice: "unsupported" }, "unsupported"],
  ] as const) {
    const client = mock([reply]);
    client.provider.supportsReadbacks = true;
    const r = await providerTrial(client.provider);
    const result = await r.room(
      "interpret",
      { request: "Reserve 12 free places.", sourceIds: ["access-note"] },
      r.editor,
    );
    const { data } = await r.room("state");
    const p = data.proposals.find((x: any) => x.id === result.data.proposalId);
    assert.equal(p.status, status);
    assert.equal(data.head, 1);
    assert.deepEqual(p.ops, []);
    assert.deepEqual(client.counts(), { attempts: 1, reservations: 1 });
    r.store.close();
  }
});

test("a model selection among alternative quantities still needs a contributor's decision", async () => {
  const client = mock([{ choice: "R2" }]);
  client.provider.supportsReadbacks = true;
  const r = await trial(client.provider);
  await r.room("source", {
    id: "access-note",
    title: "Space planning",
    version: 1,
    text: "Reserve 7 or 9 free seats.",
  });
  const submitted = await r.room(
    "interpret",
    { request: "Reserve 7 or 9 free seats.", sourceIds: ["access-note"] },
    r.editor,
  );
  const { data } = await r.room("state");
  const p = data.proposals.find((x: any) => x.id === submitted.data.proposalId);
  assert.equal(p.status, "clarification");
  assert.equal(p.inference.choices.length, 2);
  assert.deepEqual(p.ops, []);
  assert.equal(data.head, 1);
  r.store.close();
});

test("explicit alternative seat counts require a contributor even if only one has independent evidence", async () => {
  const client = mock([]);
  client.provider.supportsReadbacks = true;
  client.provider.run = async (_system, body) => {
    const wire = JSON.parse(body);
    return {
      text: JSON.stringify(
        wire.readings
          ? { choice: "R1" }
          : {
              ...allowed,
              ops: [{ op: "set", target: "freePlaces", value: 6 }],
              refs: [
                { sourceId: "access-note", quote: "Reserve 6 free seats." },
              ],
            },
      ),
    };
  };
  const t = await trial(client.provider);
  await t.room("source", {
    id: "access-note",
    title: "Access note",
    version: 1,
    text: "Reserve 6 free seats.",
  });
  await t.room("interpret", {
    request: "Reserve 6 or 11 free seats.",
    sourceIds: ["access-note"],
  });
  const state = (await t.room("state")).data,
    proposal = state.proposals.at(-1);
  assert.equal(proposal.status, "clarification");
  assert.deepEqual(proposal.ops, []);
  assert.deepEqual(proposal.inference.choices, [
    "Free places — 6",
    "Free places — 11",
  ]);
  assert.equal(state.head, 1);
  t.store.close();
});

test("an explicit contributor request can ground its own change without attributing it to the existing brief", async () => {
  const client = mock([{ choice: "R1" }]);
  client.provider.supportsReadbacks = true;
  const t = await providerTrial(client.provider);
  const request = "Set aside 14 free seats.";
  await t.room("interpret", { request });
  const s = (await t.room("state")).data,
    p = s.proposals.at(-1);
  assert.equal(p.status, "pending");
  assert.deepEqual(p.ops, [{ op: "set", target: "freePlaces", value: 14 }]);
  assert.equal(p.anchors.length, 1);
  assert.match(p.anchors[0].sourceId, /^request-/);
  assert.equal(p.anchors[0].quote, request);
  assert.equal(p.sourceVersions[p.anchors[0].sourceId], 1);
  assert.equal(p.inference.attempts[0].readback, "R1");
  assert.equal(s.head, 1);
  t.store.close();
});

test("free-form numeric proposals preserve exact count, affected setting and named evidence", async () => {
  const cap = (value: number): Op => ({ op: "set", target: "capacity", value });
  const request = "Set the capacity to 51 seats.";
  const named =
    request + " Cite the supporting sentence from the room-note source.";
  const note = "The capacity is 51 seats.";
  for (const [input, ops, cited, sourceText, expected] of [
    [request, [cap(15)], "room-note", note, "clarification"],
    [
      request,
      [cap(51), { op: "set", target: "freePlaces", value: 16 }],
      "room-note",
      note,
      "clarification",
    ],
    [named, [cap(51)], "brief", note, "clarification"],
    [
      named,
      [cap(51)],
      "room-note",
      "The old capacity was 40 seats.",
      "clarification",
    ],
    [named, [cap(51)], "room-note", note, "pending"],
  ] as const) {
    const reply = {
      kind: "proposal",
      interpretation: "Capacity review",
      ops,
      refs: [
        {
          sourceId: cited,
          quote: cited === "brief" ? "8 free places" : sourceText,
        },
      ],
    };
    const client = mock([reply]);
    const t = await providerTrial(client.provider);
    await t.room("source", {
      id: "room-note",
      title: "Capacity note",
      version: 0,
      text: sourceText,
    });
    await t.room("interpret", {
      request: input,
      sourceIds: ["brief", "room-note"],
    });
    const state = (await t.room("state")).data,
      p = state.proposals.at(-1);
    assert.equal(p.status, expected, input + " / " + JSON.stringify(reply));
    assert.deepEqual(p.ops, expected === "pending" ? ops : []);
    assert.equal(state.head, 1);
    t.store.close();
  }
});

test("an exact request for a quoted paid ticket price remains usable after model readback", async () => {
  const t = await trial({
    ...mock([{ choice: "R1" }]).provider,
    supportsReadbacks: true,
  });
  await t.room("source", {
    id: "ticket-terms",
    title: "Ticket quote",
    version: 0,
    text: "The paid ticket quote is $31.75 each.",
  });
  await t.room("interpret", {
    request: "Set the paid ticket quote to $31.75.",
    sourceIds: ["ticket-terms"],
  });
  const state = (await t.room("state")).data,
    p = state.proposals.at(-1);
  assert.equal(p.status, "pending");
  assert.deepEqual(p.ops, [{ op: "set", target: "priceCents", value: 3175 }]);
  assert.equal(state.head, 1);
  t.store.close();
});

test("a partial quotation cannot turn a larger capacity into evidence for a smaller one", async () => {
  const request =
    "Set the capacity to 51 seats. Cite the supporting sentence from the room-note source.";
  const client = mock([
    {
      kind: "proposal",
      interpretation: "Change capacity",
      ops: [{ op: "set", target: "capacity", value: 51 }],
      refs: [{ sourceId: "room-note", quote: "The capacity is 51" }],
    },
  ]);
  const t = await trial(client.provider);
  await t.room("source", {
    id: "room-note",
    title: "Room note",
    version: 0,
    text: "The capacity is 512 seats.",
  });
  await t.room("interpret", { request, sourceIds: ["room-note"] });
  const p = (await t.room("state")).data.proposals.at(-1);
  assert.equal(p.status, "clarification");
  assert.deepEqual(p.ops, []);
  t.store.close();
});

test("submitting an offered numeric clarification reply keeps the parent, source and exact human selection", async () => {
  const client = mock([{ choice: "clarify" }, { choice: "R1" }]);
  client.provider.supportsReadbacks = true;
  const t = await trial(client.provider);
  const original = await t.room(
    "interpret",
    { request: "Reserve 12 or 15 free seats.", sourceIds: ["access-note"] },
    t.editor,
  );
  const state = (await t.room("state")).data,
    parent = state.proposals.at(-1);
  assert.equal(parent.status, "clarification");
  const request = parent.inference.choices[1];
  assert.equal(request, "Free places — 15");
  await t.room(
    "interpret",
    { parentId: original.data.proposalId, request, sourceIds: ["access-note"] },
    t.editor,
  );
  const after = (await t.room("state")).data,
    child = after.proposals.at(-1);
  assert.equal(child.status, "pending");
  assert.equal(child.parentId, parent.id);
  assert.deepEqual(child.ops, [{ op: "set", target: "freePlaces", value: 15 }]);
  assert.equal(child.author.id, parent.author.id);
  assert.equal(child.anchors[0].quote, request);
  assert.match(child.anchors[0].sourceId, /^request-/);
  assert.equal(child.inference.context.previousRequest, parent.request);
  assert.equal(child.inference.attempts[0].readback, "R1");
  assert.equal(
    after.proposals.find((p: any) => p.id === parent.id).status,
    "superseded",
  );
  assert.equal(after.spec.freePlaces, 8);
  assert.equal(after.head, 1);
  t.store.close();
});

test("an offered numeric reply still binds the contributor's choice during discussion", async () => {
  for (const interpretedValue of [12, 15]) {
    let calls = 0;
    const t = await trial({
      model: "fixture:clarification-discussion",
      supportsReadbacks: true,
      async reserve() {},
      async run(_system, body) {
        const context = JSON.parse(body);
        if (++calls === 1)
          return { text: JSON.stringify({ choice: "clarify" }) };
        assert.equal(context.thread.at(-1).kind, "objection");
        assert.equal(context.thread.at(-1).text, "I prefer 12.");
        return {
          text: JSON.stringify({
            kind: "proposal",
            interpretation: "Update free places.",
            ops: [{ op: "set", target: "freePlaces", value: interpretedValue }],
            refs: [
              { sourceId: context.sources.at(-1).id, quote: context.request },
            ],
          }),
        };
      },
    });
    try {
      const first = await t.room(
        "interpret",
        { request: "Reserve 12 or 15 free seats." },
        t.editor,
      );
      assert.equal(first.status, 200);
      const parent = (await t.room("state")).data.proposals.at(-1);
      assert.equal(parent.status, "clarification");
      const reply = parent.inference.choices[1];
      assert.equal(reply, "Free places — 15");
      assert.equal(
        (
          await t.room("comment", {
            proposalId: parent.id,
            kind: "objection",
            text: "I prefer 12.",
          })
        ).status,
        200,
      );
      const revision = await t.room(
        "interpret",
        { parentId: parent.id, request: reply },
        t.editor,
      );
      assert.equal(revision.status, 200, JSON.stringify(revision.data));
      const state = (await t.room("state")).data;
      const p = state.proposals.at(-1);
      assert.equal(p.author.id, parent.author.id);
      assert.equal(p.request, reply);
      assert.equal(
        p.status,
        interpretedValue === 15 ? "pending" : "clarification",
      );
      assert.deepEqual(
        p.ops,
        interpretedValue === 15
          ? [{ op: "set", target: "freePlaces", value: 15 }]
          : [],
      );
      assert.equal(state.head, 1);
      assert.equal(calls, 2);
    } finally {
      t.store.close();
    }
  }
});

test("a copied dollar amount must be complete at the cited occurrence, including the excerpt boundary", async () => {
  const lead = "The workshop expense is ";
  const truncated =
    "x".repeat(450 - lead.length - 3) + lead + "$750. The deposit is $75.";
  for (const scenario of [
    {
      text: lead + "$750. The deposit is $75.",
      quote: lead + "$75",
      value: "$75",
      valid: false,
    },
    {
      text: lead + "$750. The deposit is $75.",
      quote: "$75",
      value: "$75",
      valid: false,
    },
    { text: truncated, quote: lead + "$75", value: "$75", valid: false },
    {
      text: lead + "$750. The deposit is $75.",
      quote: lead + "$750",
      value: "$750",
      valid: true,
    },
    {
      text: "Deposit $75. " + lead + "$750.",
      quote: "Deposit $75",
      value: "$75",
      valid: true,
    },
  ]) {
    const m = mock([
      {
        kind: "proposal",
        interpretation: "Set a plan amount.",
        ops: [{ op: "set", target: "expenseCents", value: scenario.value }],
        refs: [{ sourceId: "invoice", quote: scenario.quote }],
      },
    ]);
    const t = await trial(m.provider);
    try {
      assert.equal(
        (
          await t.room("source", {
            id: "invoice",
            version: 0,
            title: "Invoice",
            text: scenario.text,
          })
        ).status,
        200,
      );
      const response = await t.room(
        "interpret",
        { request: "Use the amount from the invoice.", sourceIds: ["invoice"] },
        t.editor,
      );
      assert.equal(response.status, 200, JSON.stringify(response.data));
      const s = (await t.room("state")).data,
        p = s.proposals.at(-1);
      assert.equal(
        p.status,
        scenario.valid ? "pending" : "error",
        scenario.quote,
      );
      assert.deepEqual(
        p.ops,
        scenario.valid
          ? [
              {
                op: "set",
                target: "expenseCents",
                value: Number(scenario.value.slice(1)) * 100,
              },
            ]
          : [],
      );
      assert.equal(s.head, 1);
      assert.deepEqual(m.counts(), { attempts: 1, reservations: 1 });
    } finally {
      t.store.close();
    }
  }
});

test("live interpretation distinguishes a decision's adoption source from the current selected document", async () => {
  let sent: any;
  const t = await trial({
    model: "fixture:adoption",
    async reserve() {},
    async run(_system, body) {
      sent = JSON.parse(body);
      return { text: JSON.stringify(ask) };
    },
  });
  try {
    assert.equal(
      (
        await t.room("source", {
          id: "brief",
          version: 1,
          title: "Current brief",
          text: "The team is discussing another ticket price.",
        })
      ).status,
      200,
    );
    const submitted = await t.room(
      "interpret",
      { request: "Revisit the ticket price." },
      t.editor,
    );
    assert.equal(submitted.status, 200);
    const s = (await t.room("state")).data;
    const snapshot = s.proposals.at(-1).inference.context;
    for (const context of [sent, snapshot]) {
      assert.equal(context.rules.price.valueCents, 2500);
      assert.equal(context.rules.price.sourceVersion, 1);
      assert.equal(context.rules.budget.sourceVersion, 1);
      assert.equal(
        context.sources.find((source: any) => source.id === "brief").version,
        2,
      );
    }
    assert.equal(s.head, 1);
  } finally {
    t.store.close();
  }
});

test("copying the expense from a cited invoice checks integer cents against its stated amount", async () => {
  const invoice = "The updated workshop expense is $750.";
  for (const [request, value, quote, expected] of [
    ["Use the expense from the invoice.", 750, invoice, "clarification"],
    ["Use the expense from the invoice.", 75000, invoice, "pending"],
    [
      "Use the expense from the invoice.",
      7500,
      "expense is $75",
      "clarification",
    ],
    ["Set the expense to USD 700.", 70000, invoice, "clarification"],
    ["Set the expense to 700 dollars.", 70000, invoice, "clarification"],
    ["Set the expense to USD 750.", 75000, invoice, "pending"],
    ["Set the expense to 750 dollars.", 75000, invoice, "pending"],
  ] as const) {
    const m = mock([
      {
        kind: "proposal",
        interpretation: "Update the cost.",
        ops: [{ op: "set", target: "expenseCents", value }],
        refs: [{ sourceId: "invoice", quote }],
      },
    ]);
    const t = await providerTrial(m.provider);
    try {
      await t.room("source", {
        id: "invoice",
        version: 0,
        title: "Invoice",
        text: invoice,
      });
      const result = await t.room(
        "interpret",
        { request, sourceIds: ["invoice"] },
        t.editor,
      );
      assert.equal(result.status, 200);
      const s = (await t.room("state")).data,
        p = s.proposals.at(-1);
      assert.equal(p.status, expected);
      assert.deepEqual(
        p.ops,
        expected === "pending"
          ? [{ op: "set", target: "expenseCents", value }]
          : [],
      );
      assert.equal(s.head, 1);
    } finally {
      t.store.close();
    }
  }
});

test("a passage selection reaches the live proposal ledger with the author's exact pinned citation", async () => {
  const request = "Rename the workshop Larch Studio.";
  const p = mock([]);
  p.provider.supportsReadbacks = true;
  p.provider.run = async (_system, body) => {
    const wire = JSON.parse(body);
    const passage = Object.entries(wire.passages).find(
      ([, row]) => (row as string[])[2] === request,
    )?.[0];
    assert.ok(passage);
    return {
      text: JSON.stringify({ edits: [["title", "Larch Studio", passage]] }),
    };
  };
  const t = await trial(p.provider);
  try {
    const submitted = await t.room("interpret", { request }, t.editor);
    assert.equal(submitted.status, 200);
    const state = (await t.room("state")).data;
    const proposal = state.proposals.find(
      (item: any) => item.id === submitted.data.proposalId,
    );
    assert.equal(proposal.status, "pending");
    assert.equal(proposal.author.name, "Example Editor");
    assert.equal(
      proposal.inference.promptRevision,
      "workshop-interpreter/18.1",
    );
    assert.deepEqual(proposal.ops, [
      { op: "set", target: "title", value: "Larch Studio" },
    ]);
    assert.match(proposal.anchors[0].sourceId, /^request-/);
    assert.equal(proposal.anchors[0].quote, request);
    assert.equal(proposal.sourceVersions[proposal.anchors[0].sourceId], 1);
    assert.equal(state.head, 1);
    assert.notEqual(state.spec.title, "Larch Studio");
  } finally {
    t.store.close();
  }
});

test("a room can explain a requested field edit outside its operation schema without changing accepted settings", async () => {
  const p = mock([{ edits: [["unknown property edit"]] }]);
  p.provider.supportsReadbacks = true;
  const t = await trial(p.provider);
  try {
    const r = await t.room(
      "interpret",
      { request: "Relabel the required Name field to Badge name." },
      t.editor,
    );
    assert.equal(r.status, 200);
    const state = (await t.room("state")).data;
    const draft = state.proposals.find(
      (item: any) => item.id === r.data.proposalId,
    );
    assert.equal(draft.status, "unsupported");
    assert.match(draft.interpretation, /existing registration controls/i);
    assert.deepEqual(draft.ops, []);
    assert.equal(draft.author.name, "Example Editor");
    assert.equal(draft.inference.promptRevision, "workshop-interpreter/18.1");
    assert.equal(state.head, 1);
    assert.deepEqual(p.counts(), { attempts: 1, reservations: 1 });
  } finally {
    t.store.close();
  }
});

test("a named price card with an opaque storage ID produces an attributed pending proposal and preserves earlier quotes on acceptance", async () => {
  const text = "The paid ticket rate is $33.17.";
  const provider = mock([]).provider;
  provider.supportsReadbacks = true;
  provider.run = async (_system, body) => {
    const passages = Object.entries(JSON.parse(body).passages) as [
      string,
      string[],
    ][];
    const source = passages.find(([, p]) => p[0] === "doc-04" && p[2] === text);
    const request = passages.find(([, p]) => p[0].startsWith("request-"));
    assert.ok(source && request);
    return {
      text: JSON.stringify({
        edits: [["price", "$33.17", [request[0], source[0]]]],
      }),
    };
  };
  const t = await trial(provider);
  try {
    assert.equal(
      (
        await t.room("source", {
          id: "doc-04",
          title: "Evening rate card",
          version: 0,
          text,
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await t.room("source", {
          id: "doc-05",
          title: "Afternoon rate card",
          version: 0,
          text: "The paid ticket rate is $30.",
        })
      ).status,
      200,
    );
    const register = (head: number, cents: number, name: string) =>
      t.room("register", {
        head,
        ticketTier: "paid",
        quotedPriceCents: cents,
        name,
        answers: {},
      });
    assert.equal((await register(1, 2500, "Fictional First")).status, 200);
    const r = await t.room(
      "interpret",
      {
        request:
          "Set the admission fee to the amount on the Evening rate card.",
        sourceIds: ["doc-04", "doc-05"],
      },
      t.editor,
    );
    assert.equal(r.status, 200);
    const state = (await t.room("state")).data;
    const draft = state.proposals.find((p: any) => p.id === r.data.proposalId);
    assert.equal(draft.status, "pending");
    assert.equal(draft.author.name, "Example Editor");
    assert.equal(draft.anchors[0].sourceId, "doc-04");
    assert.equal(draft.sourceVersions["doc-04"], 1);
    assert.equal(draft.anchors[0].quote, text);
    assert.deepEqual(draft.ops, [
      { op: "set", target: "priceCents", value: 3317 },
    ]);
    assert.equal(state.head, 1);
    assert.equal(state.spec.priceCents, 2500);
    const selection = {
      proposalIds: [draft.id],
      replacePrice: true,
      rationale: "Use the approved evening rate for new bookings.",
    };
    const preview = (await t.room("preview", selection)).data;
    const binding = {
      candidateHash: preview.candidateHash,
      evidenceHash: preview.evidenceHash,
    };
    const approval = await t.room("approve", { ...selection, ...binding });
    assert.equal(approval.status, 200);
    assert.equal(
      (
        await t.room("apply", {
          ...binding,
          approvalId: approval.data.approvalId,
        })
      ).status,
      200,
    );
    assert.equal((await register(2, 3317, "Fictional Second")).status, 200);
    assert.deepEqual(
      (await t.room("state")).data.registrations.map(
        (r: any) => r.quotedPriceCents,
      ),
      [2500, 3317],
    );
  } finally {
    t.store.close();
  }
});

test("the handout supplies the ticket price even when the organizer also mentions a supplies invoice", async () => {
  const rate = {
    id: "doc-41",
    title: "Workshop handout",
    text: "The posted ticket price in the handout is $22.66.",
    version: 0,
  };
  const invoice = {
    id: "doc-93",
    title: "Supplies invoice",
    text: "Total charge for supply boxes: $154.",
    version: 0,
  };
  const provider = mock([]).provider;
  provider.supportsReadbacks = true;
  provider.run = async (_system, body) => {
    const passages = Object.entries<string[]>(JSON.parse(body).passages);
    const handout = passages.find(
      ([, p]) => p[0] === rate.id && p[2] === rate.text,
    );
    assert.ok(handout);
    return {
      text: JSON.stringify({ edits: [["price", "$22.66", [handout[0]]]] }),
    };
  };
  const t = await trial(provider);
  try {
    for (const doc of [invoice, rate]) {
      assert.equal((await t.room("source", doc)).status, 200);
    }
    const result = await t.room(
      "interpret",
      {
        request:
          "Set future admissions from the handout's posted ticket price. The invoice is about supplies.",
        sourceIds: [invoice.id, rate.id],
      },
      t.editor,
    );
    assert.equal(result.status, 200);
    const snapshot = (await t.room("state")).data;
    const draft = snapshot.proposals.find(
      (p: any) => p.id === result.data.proposalId,
    );
    assert.equal(draft.status, "pending");
    assert.deepEqual(draft.ops, [
      { op: "set", target: "priceCents", value: 2266 },
    ]);
    assert.deepEqual(draft.anchors, [{ sourceId: rate.id, quote: rate.text }]);
    assert.equal(draft.sourceVersions[rate.id], 1);
    assert.equal(draft.author.name, "Example Editor");
    const selection = {
      proposalIds: [draft.id],
      replacePrice: true,
      rationale: "Use the posted ticket price.",
    };
    const { data: preview } = await t.room("preview", selection);
    assert.equal(preview.ok, true);
    assert.equal(preview.spec.priceCents, 2266);
    const hashes = {
      candidateHash: preview.candidateHash,
      evidenceHash: preview.evidenceHash,
    };
    const approved = await t.room("approve", { ...selection, ...hashes });
    assert.equal(approved.status, 200);
    assert.equal(
      (
        await t.room("source", {
          ...rate,
          version: 1,
          text: "The revised paid ticket price is $23.66.",
        })
      ).status,
      200,
    );
    const stale = await t.room("apply", {
      ...hashes,
      approvalId: approved.data.approvalId,
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.data.error.code, "stale_source");
    const end = (await t.room("state")).data;
    assert.equal(end.head, snapshot.head);
    assert.equal(end.spec.priceCents, 2500);
  } finally {
    t.store.close();
  }
});

test("an already accepted allocation stays attributed and retryable without a reservation", async () => {
  const fake = mock([]);
  const { store, room, editor } = await trial(fake.provider);
  try {
    const before = (await room("state")).data;
    const request =
      "Reserve 8 free places for this workshop, keeping total capacity at 40.";
    const key = crypto.randomUUID();
    const send = () =>
      room("interpret", { request, sourceIds: ["brief"] }, editor, key);
    const first = await send();
    assert.equal(first.status, 200);
    assert.deepEqual((await send()).data, first.data);
    const after = (await room("state")).data;
    const p = after.proposals.find(
      (row: any) => row.id === first.data.proposalId,
    );
    assert.equal(p.status, "clarification");
    assert.equal(p.mode, "scope check");
    assert.equal(p.inference.code, "allocation_already_accepted");
    assert.match(p.interpretation, /8 free places out of 40/);
    assert.deepEqual(p.inference.attempts, []);
    assert.equal(p.author.name, "Example Editor");
    assert.equal(p.request, request);
    assert.deepEqual(p.ops, []);
    assert.deepEqual(fake.counts(), { attempts: 0, reservations: 0 });
    assert.equal(after.head, before.head);
    assert.deepEqual(after.rules, before.rules);
    assert.deepEqual(after.registrations, before.registrations);
  } finally {
    store.close();
  }
});
