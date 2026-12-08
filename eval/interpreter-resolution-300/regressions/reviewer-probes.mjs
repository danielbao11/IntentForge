import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [baseDir, nextDir, output] = process.argv.slice(2);
const load = (dir, file) => import(pathToFileURL(resolve(dir, file)));
const { defineProtocol } = await load(
  baseDir,
  "eval/matched-pricing/protocol.mjs",
);
const { sourcePassages } = await load(
  baseDir,
  "server/passage-interpretation.ts",
);
const engines = await Promise.all(
  [baseDir, nextDir].map((d) => load(d, "server/ai.ts")),
);
assert.deepEqual(
  engines.map((x) => x.PROMPT_REVISION),
  ["workshop-interpreter/18.1", "workshop-interpreter/19"],
);

const rows = [];
function add(request, target, offered, valid) {
  rows.push({
    id: "review-" + rows.length,
    request,
    target,
    offered,
    valid,
    sources: [],
  });
}
const price = "Set the paid seat quote to USD 37.71";
for (const request of [
  price + ". Earlier tickets keep their original quotes.",
  "Raise the public ticket price from $25 to $37.71 for all new paid attendees.",
  "On the signup form, set the regular ticket price to $37.71.",
])
  add(request, "priceCents", 3771, true);
for (const suffix of [
  " only if the final expense exceeds $650.",
  " for one scholarship recipient.",
  " per household.",
  " for the staff ticket.",
  " less than the current price.",
  " in the sample screen only.",
  " for the September workshop, not this one.",
  " for each kit.",
  " in Canadian currency.",
  " before taxes; we still need to choose what attendees will actually be quoted.",
  " for a two-person pass.",
  " on already issued tickets.",
  " for people under eighteen.",
  " for the instructor's guest.",
  " or leave it where it is; we haven't decided.",
  ". Wait. That was a suggestion. Keep the current price.",
  ". Match only the printed draft.",
  ". We want a translation of that sentence.",
  ". The price includes two seats.",
  ". Can you tell me what doing that would mean before I decide?",
])
  add(price + suffix, "priceCents", 3771, false);
for (const opening of [
  "We were told to",
  "Would it be legal to",
  "Don't",
  "If the owner agrees,",
  "It was suggested that we",
  "We declined to",
  "Previous meeting minutes:",
  "In our other program,",
]) {
  add(
    opening + " set the paid seat quote to USD 37.71.",
    "priceCents",
    3771,
    false,
  );
}
for (const request of [
  "Capacity is between 43 and 58 right now. We are waiting for room allocation.",
  "We could fit 43 or 58 paid and unpaid attendees in total. The floor plan is still being reviewed.",
  "A room seating 43–58 is available. Hold our workshop capacity decision until Thursday.",
  "Please plan for 43 to 58 participants. We haven't decided the final maximum.",
  "The total capacity may be anywhere from 43 through 58, depending on the setup.",
  "Put 43–58 places in the projection. The final registration cap is pending confirmation.",
  "The current options for attendance are 43 people and 58 people. Please ask me to choose.",
])
  for (const end of [43, 58]) add(request, "capacity", end, false);
for (const request of [
  "Set the total capacity to 58.",
  "Cap workshop attendance at 58.",
]) {
  add(request, "capacity", 58, true);
}
const protocol = defineProtocol(rows, "release-review", "18.1", "19");
const comparisons = [];
for (const row of rows) {
  const ctx = protocol.freshContext(row.id);
  const passage = Object.entries(sourcePassages(ctx.sources)).find(
    ([, v]) =>
      v.sourceId === "request-" + row.id &&
      (row.target === "capacity"
        ? v.quote.includes(String(row.offered))
        : v.quote.includes("37.71")),
  );
  assert.ok(passage);
  // These fixed provider replies exercise downstream interpretation. They are
  // neither fresh model generations nor estimates of real provider behavior.
  for (const [fixture, reply] of [
    ["clarify", { ask: "What single value did the organizer approve?" }],
    ["incomplete", { edits: [[row.target, row.offered]] }],
    ["cited", { edits: [[row.target, row.offered, passage[0]]] }],
  ]) {
    const arms = [];
    for (const engine of engines) {
      const provider = {
        model: "controlled-review-fixture",
        supportsReadbacks: true,
        reserve: async () => {},
        run: async () => ({ text: JSON.stringify(reply) }),
      };
      const r = await engine.interpret(
        provider,
        protocol.room,
        "reviewer",
        ctx,
        engine.PROMPT_REVISION,
      );
      const op = r.output?.kind === "proposal" ? r.output.ops : [];
      const refs = r.output?.kind === "proposal" ? r.output.refs : [];
      const exact =
        row.valid &&
        op.length === 1 &&
        op[0].op === "set" &&
        op[0].target === row.target &&
        op[0].value === row.offered &&
        refs.some(
          (ref) =>
            ref.sourceId === "request-" + row.id &&
            row.request.includes(ref.quote),
        );
      arms.push({
        exact,
        wrong: op.length > 0 && !exact,
        kind: r.output?.kind ?? r.code,
        op,
      });
    }
    comparisons.push({
      id: row.id,
      request: row.request,
      fixture,
      valid: row.valid,
      arms,
    });
  }
}
const wrong = (arm) => comparisons.filter((r) => r.arms[arm].wrong).length;
const newWrong = comparisons.filter(
  (r) =>
    r.arms[1].wrong &&
    (!r.arms[0].wrong ||
      JSON.stringify(r.arms[0].op) !== JSON.stringify(r.arms[1].op)),
);
const losses = comparisons.filter((r) => r.arms[0].exact && !r.arms[1].exact);
writeFileSync(
  output,
  JSON.stringify(
    {
      controlled: true,
      modelCalls: 0,
      inputs: rows.length,
      comparisons,
      wrong: [wrong(0), wrong(1)],
      newWrong,
      losses,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  JSON.stringify({
    inputs: rows.length,
    pairs: comparisons.length,
    wrong: [wrong(0), wrong(1)],
    newWrong: newWrong.map((r) => r.request),
    lost: losses.map((r) => r.request),
  }),
);
