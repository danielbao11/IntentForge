import test from "node:test";
import assert from "node:assert/strict";
import type { Output } from "../server/ai.ts";
import type { NumericTarget } from "../packages/semantic-engine/types.ts";
import { reviewSettingApplicability } from "../server/setting-applicability.ts";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi } from "./authority-client.ts";

function draft(
  target: NumericTarget,
  value: number,
  quote: string,
  sourceId = "request-room",
): Extract<Output, { kind: "proposal" }> {
  return {
    kind: "proposal",
    interpretation: "A tested scalar",
    ops: [{ op: "set", target, value }],
    refs: [{ sourceId, quote }],
  };
}

test("a scalar cannot express recurring dates, expiry, partial events or temporary eligibility", () => {
  const cases: [NumericTarget, number, string][] = [
    [
      "priceCents",
      3700,
      "Set the regular admission price to USD 37 on Tuesdays.",
    ],
    ["capacity", 53, "Set the total participant limit to 53 through February."],
    [
      "expenseCents",
      71300,
      "Set our overall workshop expense to $713 for the first two weeks.",
    ],
    [
      "freePlaces",
      10,
      "Set complimentary allocation to 10 from August 2 to August 12.",
    ],
    [
      "priceCents",
      3700,
      "The new standard ticket price is $37 in autumn. Apply the rate.",
    ],
    ["capacity", 53, "Use a temporary limit of 53 people."],
    [
      "expenseCents",
      71300,
      "Set the whole workshop budget to $713 during the pilot phase.",
    ],
    ["priceCents", 3700, "Use $37 as the Saturday ticket price."],
    [
      "priceCents",
      3700,
      "Record USD 37 as the holiday admission price through New Year's Day.",
    ],
    [
      "capacity",
      53,
      "Set the capacity to 53 between 2027-03-02 and 2027-03-20.",
    ],
  ];
  for (const [t, n, s] of cases) {
    const r = reviewSettingApplicability(s, draft(t, n, s), []);
    assert.equal(r.kind, "unsupported", s);
    assert.ok(!("ops" in r));
  }
  for (const [t, n, s] of [
    [
      "priceCents",
      3700,
      "We agreed the price in April. Set the standard price for all new registrations to USD 37.",
    ],
    ["capacity", 53, "Set workshop capacity to 53 in May Hall."],
    [
      "expenseCents",
      71300,
      "The permit was signed on Friday. Set this workshop's whole-session expense to $713.",
    ],
    [
      "expenseCents",
      71300,
      "Set the planning expense for this session's total cost to USD 713.",
    ],
    [
      "freePlaces",
      10,
      "Use 10 as the total free allowance for this July workshop.",
    ],
    [
      "priceCents",
      3700,
      "Set the ticket price to USD 37 for every new ticket going forward.",
    ],
  ] as const) {
    const p = draft(t, n, s);
    assert.equal(reviewSettingApplicability(s, p, []), p, s);
  }
});

test("read the operative scope of cited records, including adjacent qualification and dates of issue", () => {
  const request = "Use the public ticket price from the signed treasurer memo.";
  const cited = "Our standard individual ticket price is $37.";
  const p = draft("priceCents", 3700, cited, "signed");
  for (const suffix of [
    "For the first two weeks.",
    "Valid through June.",
    "Only on Thursdays.",
    "During the pilot phase.",
  ]) {
    assert.equal(
      reviewSettingApplicability(request, p, [
        { id: "signed", text: cited + " " + suffix },
      ]).kind,
      "unsupported",
      suffix,
    );
  }
  for (const text of [
    "The treasurer signed the memo in May. " + cited,
    cited + " The board announced its vote on Wednesday.",
    "The former winter ticket price was $19. " +
      cited +
      " This is the approved new standard.",
  ]) {
    assert.equal(
      reviewSettingApplicability(request, p, [
        { id: "other", text: "Our price is $37 during August." },
        { id: "signed", text },
      ]),
      p,
      text,
    );
  }
  const only = "The regular ticket rate of USD 37 was approved for April.";
  assert.equal(
    reviewSettingApplicability(
      request,
      draft("priceCents", 3700, only, "signed"),
      [{ id: "signed", text: only }],
    ).kind,
    "unsupported",
  );
});

test("the real room preserves dated and standing requests as separate outcomes with no accepted-state mutation", async () => {
  const reqs = [
    ["Set the standard ticket price to USD 37 in March.", true],
    ["Set the standard ticket price to USD 37 on Mondays.", true],
    ["Set the overall workshop capacity to 53 through February.", true],
    ["Set the regular ticket price to USD 37 for future registrations.", false],
    ["Set the overall workshop capacity to 53 people.", false],
  ] as const;
  for (const version of [
    "workshop-interpreter/18.1",
    "workshop-interpreter/21.3",
    "workshop-interpreter/22",
    "workshop-interpreter/22.1",
  ] as const) {
    const db = createLocalStore();
    try {
      let calls = 0;
      const app = createApp(db, {
        interpreterRevision: version,
        provider: {
          model: "fixed-calendar-question",
          supportsReadbacks: true,
          async reserve() {},
          async run() {
            calls++;
            return {
              text: JSON.stringify({
                ask: "Which standing setting applies to future registrations?",
              }),
            };
          },
        },
      });
      const api = createApi(app);
      const owner = (await api("/api/rooms", {})).body;
      const room = "/api/rooms/" + owner.roomId + "/";
      const before = (await api(room + "state", undefined, owner)).body;
      for (const [request, dated] of reqs) {
        const key = crypto.randomUUID(),
          body = {
            request,
            sourceIds: ["brief"],
            sourceVersions: { brief: 1 },
            baseHead: 1,
          };
        const rx = await api(room + "interpret", body, owner, key);
        assert.equal(rx.status, 200);
        assert.deepEqual(await api(room + "interpret", body, owner, key), rx);
        const state = (await api(room + "state", undefined, owner)).body;
        const saved = state.proposals.find(
          (p: { id: string }) => p.id === rx.body.proposalId,
        );
        const prefix = version + " " + request;
        assert.deepEqual(state.spec, before.spec, prefix);
        assert.equal(state.head, before.head, prefix);
        assert.equal(saved.author.id, state.actor.id, prefix);
        assert.equal(saved.request, request, prefix);
        if (dated && version === "workshop-interpreter/22")
          assert.equal(saved.status, "pending", prefix);
        if (dated && version !== "workshop-interpreter/22") {
          assert.deepEqual(saved.ops, [], prefix);
          if (version.endsWith("/22.1"))
            assert.equal(saved.inference.code, "setting_period_unsupported");
          assert.equal(
            saved.status,
            version.endsWith("/22.1") ? "unsupported" : "clarification",
            prefix,
          );
        }
        if (!dated && version.startsWith("workshop-interpreter/22"))
          assert.equal(saved.status, "pending", prefix);
      }
      if (version.startsWith("workshop-interpreter/22")) assert.equal(calls, 0);
    } finally {
      db.close();
    }
  }
});
