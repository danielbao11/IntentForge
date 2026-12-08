import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const [priorPath, nextPath] = process.argv.slice(2);
const load = (p, file) => import(pathToFileURL(resolve(p, file)));
const arms = await Promise.all(
  [priorPath, nextPath].map((p) => load(p, "server/ai.ts")),
);
const { initialRules, defaultSpec } = await load(
  priorPath,
  "packages/semantic-engine/index.ts",
);
assert.deepEqual(
  arms.map((e) => e.PROMPT_REVISION),
  ["workshop-interpreter/22.1", "workshop-interpreter/22.2"],
);
const base = (request, docs = []) => ({
  requestId: "one",
  request,
  role: "editor",
  head: 1,
  data: {
    dataVersion: 0,
    paidConfirmed: 0,
    freeConfirmed: 0,
    paidQuotedCents: 0,
  },
  spec: defaultSpec(),
  rules: initialRules(),
  sources: [
    { id: "brief", version: 1, text: "Original workshop ticket price $25." },
    ...docs,
    { id: "request-controls", version: 1, text: request },
  ],
  thread: [],
});
const cases = [],
  metadata = {
    type: "Synthetic disclosed development counterfactuals. Zero remote calls.",
  };
const directives = [
  "Put $43.29 in the ticket price field",
  "Use USD 43.29 per ticket as the standard individual fee for future bookings",
  "Change the individual ticket price to $43.29 regardless of the attendee's department",
  "Have the registration form show $43.29 for every registration that takes a paid seat",
];
const qualifiers = [
  "if we sign off",
  "only if the sponsor agrees",
  "per family",
  "for union members only",
  "for staff",
  "for younger guests",
  "for the morning subgroup",
  "for a group of six",
  "once, for the next ticket",
  "minus tax",
  "after a 5% rebate",
  "unless refunded",
  "not the amount for new bookings",
  "as an unapproved suggestion",
  "after the vendor signs",
  "only apply it to yesterday's bookings",
  "and charge a deposit",
  "and revise the free allocation",
  "or choose another amount",
  "and email everyone",
  "if all of the above is right",
  "subject to a private decision",
  "for the other class",
  "when we open a second workshop",
  "provided it is approved",
  "if the class sells out",
  "for everyone except members",
  "starting after the next event",
  "as a placeholder only",
];
for (const directive of directives)
  for (const q of qualifiers)
    for (const request of [
      directive + " " + q + ".",
      directive + ". Correction: " + q + ".",
    ])
      cases.push({
        request,
        raw: { edits: [["priceCents", 4329]] },
        expect: "nonproposal",
      });
for (const directive of directives) {
  const template = directive + ".";
  const extras = [
    "We changed our mind.",
    "That request was withdrawn.",
    "Review the estimate first.",
    "This price remains unconfirmed.",
    "Actually make it $27.13.",
    "We only need one particular ticket changed.",
    "We discussed this wording but did not adopt it.",
  ];
  for (const str of extras)
    cases.push({
      request: template + " " + str,
      raw: { edits: [["priceCents", 4329]] },
      expect: "nonproposal",
    });
  const variants = [
    ["priceCents", 4328],
    ["priceCents", 43.29],
    ["price", "$43.30"],
    ["priceCents", "4329", "P404"],
    ["expenseCents", 4329],
    ["priceCents", -4329],
    ["priceCents", "4329", null],
  ];
  for (const v of variants)
    cases.push({ request: template, raw: { edits: [v] }, expect: "equality" });
  cases.push({
    request: template,
    raw: { edits: [["priceCents", 4329]] },
    docs: [
      {
        id: "instructor-message",
        version: 1,
        text: "This is a rate for staff only.",
      },
    ],
    expect: "equality",
  });
}
const report = {
  ...metadata,
  previous: arms[0].PROMPT_REVISION,
  candidate: arms[1].PROMPT_REVISION,
  cases: cases.length,
  fixtureRepliesRead: 0,
  compared: 0,
  preserved: 0,
  inheritedProposals: 0,
  recovered: 0,
  wrong: [],
  changed: [],
};
for (const t of cases) {
  const outs = [];
  for (const engine of arms) {
    let used = 0;
    const provider = {
      model: "controlled",
      supportsReadbacks: true,
      async reserve() {},
      async run() {
        used++;
        return { text: JSON.stringify(t.raw) };
      },
    };
    const r = await engine.interpret(
      provider,
      "test",
      "test",
      base(t.request, t.docs),
      engine.PROMPT_REVISION,
    );
    report.fixtureRepliesRead += used;
    outs.push({
      output: r.output,
      code: r.code,
      attempts: r.attempts.map((a) => a.outcome),
    });
  }
  report.compared++;
  if (JSON.stringify(outs[0]) === JSON.stringify(outs[1])) report.preserved++;
  else
    report.changed.push({
      test: t,
      ...Object.fromEntries(outs.map((o, i) => [i ? "after" : "before", o])),
    });
  if (outs[0].output?.kind === "proposal") report.inheritedProposals++;
  if (outs[1].code === "request_price_receipt") report.recovered++;
  if (
    outs[1].output?.kind === "proposal" &&
    JSON.stringify(outs[0].output) !== JSON.stringify(outs[1].output)
  )
    report.wrong.push(t);
}
console.log(JSON.stringify(report, null, 2));
assert.equal(report.wrong.length, 0);
assert.equal(report.recovered, 0);
assert.equal(report.changed.length, 0);
