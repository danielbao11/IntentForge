import assert from "node:assert/strict";
import test from "node:test";
import {
  controllingSource,
  licensedCapacity,
  reviewDelegated,
} from "../server/delegated-decision.ts";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi } from "./authority-client.ts";

const request = (text: string) => ({ id: "request-1", text });
test("a licensed arrangement can replace a proposed interval, but a different audience, unsettled decision or second edit cannot", () => {
  const wanted =
    "The first layout allowed between 26 and 43 people. The final authorization for the actual layout reads 38 people; please set that cap.";
  assert.equal(licensedCapacity(wanted, [request(wanted)])?.ops[0]?.op, "set");
  for (const text of [
    wanted.replace("reads", "might allow"),
    wanted.replace("actual layout", "next workshop"),
    wanted + " Also change the ticket rate.",
    wanted + " The permit was withdrawn.",
    wanted.replace("38 people", "38 people for staff only"),
  ])
    assert.equal(licensedCapacity(text, [request(text)]), undefined, text);
});

test("a memo's actual title, source version and last decision determine whether it may supply the standing value", () => {
  const text =
    "Apply the count from the active Blue memo to update the workshop capacity. Withdrawn Blue memo predates the decision.";
  const live = {
    id: "current",
    text: "Blue memo. A registrar measured layouts for 32 or 45 people. Our notice licenses 38 places in the final arrangement. Set that as the workshop-wide maximum.",
  };
  const old = {
    id: "closed",
    text: "Withdrawn Blue memo. A day class signed for 62 people.",
  };
  const titles = new Map([
    ["current", "Blue memo"],
    ["closed", "Withdrawn Blue memo"],
  ]);
  assert.equal(
    controllingSource(text, [old, live, request(text)], titles)?.id,
    "current",
  );
  const op = licensedCapacity(text, [old, live, request(text)], titles);
  assert.deepEqual(op?.ops, [{ op: "set", target: "capacity", value: 38 }]);
  assert.equal(op?.refs[0].sourceId, "current");
  assert.equal(
    licensedCapacity(
      text,
      [{ ...live, truncated: true }, old, request(text)],
      titles,
    ),
    undefined,
  );
});

test("a withdrawn forecast and an unrelated receipt cannot authorize a total; an issued total retains its original quotation", () => {
  const edit = {
    kind: "proposal" as const,
    interpretation: "Budget.",
    ops: [
      { op: "set" as const, target: "expenseCents" as const, value: 66409 },
    ],
    refs: [{ sourceId: "memo", quote: "Save this total." }],
  };
  const r = "Apply the full workshop expense recorded in the memo.";
  const source = {
    id: "memo",
    text: "Memo. Our complete signed forecast is 664 dollars, 9 cents. Save this total.",
  };
  const a = reviewDelegated(r, edit, source);
  assert.equal(a.kind, "proposal");
  if (a.kind === "proposal")
    assert.equal(
      a.refs[0].quote,
      "Our complete signed forecast is 664 dollars, 9 cents.",
    );
  for (const text of [
    "The estimate of 664 dollars, 9 cents was canceled. We haven't set the total.",
    "A box of bolts cost 664 dollars and 9 cents. Save this total.",
  ]) {
    assert.equal(
      reviewDelegated(r, edit, { ...source, text }).kind,
      "clarification",
    );
  }
});

test("normal SQLite rooms preserve the old provisional decision and store one sourced pending issued limit only on the new revision", async () => {
  const text =
    "The team sketched a partition between 27 and 42 seats. The partition passed inspection. The final authorization for the actual layout reads 37 people; please set that cap.";
  for (const version of [
    "workshop-interpreter/22.1",
    "workshop-interpreter/22.2",
  ] as const) {
    const store = createLocalStore();
    try {
      const api = createApi(createApp(store, { interpreterRevision: version }));
      const owner = (await api("/api/rooms", {})).body;
      const path = "/api/rooms/" + owner.roomId + "/";
      const body = {
        request: text,
        baseHead: 1,
        sourceIds: ["brief"],
        sourceVersions: { brief: 1 },
      };
      const key = crypto.randomUUID(),
        before = (await api(path + "state", undefined, owner)).body;
      const result = await api(path + "interpret", body, owner, key);
      assert.equal(result.status, 200);
      assert.deepEqual(await api(path + "interpret", body, owner, key), result);
      const after = (await api(path + "state", undefined, owner)).body,
        p = after.proposals.find(
          (one: { id: string }) => one.id === result.body.proposalId,
        );
      assert.deepEqual(after.spec, before.spec);
      assert.equal(p.inference.promptRevision, version);
      if (version.endsWith("22.2")) {
        assert.equal(p.status, "pending");
        assert.deepEqual(p.ops, [{ op: "set", target: "capacity", value: 37 }]);
        assert.ok(
          p.anchors.some((r: { quote: string }) =>
            r.quote.includes("37 people"),
          ),
        );
        assert.equal(p.author.id, after.actor.id);
      } else assert.equal(p.status, "clarification");
    } finally {
      store.close();
    }
  }
});

test("a source-grounded price question survives an invalid fixed reply without changing accepted terms", async () => {
  const text =
    "The proposed public registration rate for Paper Vessels was copied from a notebook. We checked the units: the agreed individual charge in US currency is forty-two dollars and thirteen cents. Save it as the ordinary paid rate.";
  for (const version of [
    "workshop-interpreter/22.1",
    "workshop-interpreter/22.2",
  ] as const) {
    const store = createLocalStore();
    let calls = 0;
    try {
      const api = createApi(
        createApp(store, {
          interpreterRevision: version,
          provider: {
            model: "fixed-literal",
            supportsReadbacks: true,
            async reserve() {
              calls++;
            },
            async run(_system, body) {
              const input = JSON.parse(body);
              const item = Object.entries(input.passages).find(([, p]) =>
                (p as string[])[2].includes("forty-two dollars"),
              );
              assert.ok(item);
              return {
                text: JSON.stringify({
                  edits: [["priceCents", 4213, item[0]]],
                }),
              };
            },
          },
        }),
      );
      const actor = (await api("/api/rooms", {})).body;
      const url = "/api/rooms/" + actor.roomId + "/";
      const payload = {
        request: text,
        sourceIds: ["brief"],
        sourceVersions: { brief: 1 },
        baseHead: 1,
      };
      const key = crypto.randomUUID();
      const received = await api(url + "interpret", payload, actor, key);
      assert.equal(received.status, 200);
      assert.deepEqual(
        await api(url + "interpret", payload, actor, key),
        received,
      );
      assert.equal(calls, 1);
      const state = (await api(url + "state", undefined, actor)).body;
      const found = state.proposals.find(
        (p: { id: string }) => p.id === received.body.proposalId,
      );
      assert.equal(state.head, 1);
      assert.equal(state.spec.priceCents, 2500);
      assert.deepEqual(found.ops, []);
      if (version.endsWith("22.2")) {
        assert.equal(found.status, "clarification");
        assert.match(
          found.interpretation,
          /forty-two dollars and thirteen cents.*standing price/,
        );
      } else assert.equal(found.status, "error");
    } finally {
      store.close();
    }
  }
});
