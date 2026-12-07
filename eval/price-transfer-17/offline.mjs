import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { interpret } from "../../server/ai.ts";
import { bindingInput, checkBindingInput } from "../../worker/model-input.ts";
import {
  digest,
  room,
  revisions,
  freshContext,
  freshIds,
  plan,
} from "./protocol.mjs";
import { grade, labels, summarize } from "./grading.mjs";
import { frozenModel } from "../language-context.mjs";

// Only model-visible passages enter this provider. Ignore the accepted brief.
export function fixtureReply(body) {
  const passages = Object.entries(JSON.parse(body).passages);
  const money = (quote) =>
    [...quote.matchAll(/(?:\$|£)\d+(?:\.\d+)?/g)].map((m) => m[0]);
  const req = passages
    .filter(([, p]) => p[0].startsWith("request-"))
    .flatMap(([id, p]) => money(p[2]).map((value) => [value, id]));
  const docs = passages
    .filter(([, p]) => p[0] !== "brief" && !p[0].startsWith("request-"))
    .flatMap(([id, p]) => money(p[2]).map((value) => [value, id]));
  const item = req.at(-1) ?? docs[0];
  return item
    ? { edits: [["price", ...item]] }
    : { ask: "Which amount and source should be used for the paid ticket?" };
}
export async function controlled(
  id,
  arm,
  implementation = interpret,
  revision = revisions[arm],
) {
  let reservations = 0,
    first = null,
    initial = null;
  const messages = [];
  const result = await implementation(
    {
      model: frozenModel,
      supportsReadbacks: true,
      checkInput: checkBindingInput,
      async reserve() {
        reservations++;
      },
      async run(system, body) {
        if (!first) {
          initial = digest(bindingInput(system, body));
          first = fixtureReply(body);
        }
        messages.push({
          inputSha256: digest(bindingInput(system, body)),
          reply: first,
        });
        return { text: JSON.stringify(first) };
      },
    },
    room,
    "study-operator",
    freshContext(id),
    revision,
  );
  assert.equal(messages.length, reservations);
  assert.equal(reservations, result.attempts.length);
  return {
    status: "assessed",
    origin: reservations ? "synthetic fixture" : "pre-model",
    ...grade(id, result.output ?? null),
    output: result.output ?? null,
    code: result.code ?? null,
    initial,
    reservations,
    messages,
  };
}
export async function runControlled(
  previousImpl = interpret,
  candidateImpl = interpret,
) {
  const { inputAudit } = await plan(previousImpl, candidateImpl),
    rows = [];
  for (const [j, id] of freshIds.entries()) {
    const previous = await controlled(id, "previous", previousImpl),
      candidate = await controlled(id, "candidate", candidateImpl);
    for (const [arm, r] of Object.entries({ previous, candidate })) {
      assert.equal(r.initial, inputAudit[j][arm], id);
      if (r.origin === "pre-model")
        assert.deepEqual(
          { output: r.output, code: r.code },
          inputAudit[j].deterministic[arm],
          id,
        );
    }
    if (previous.initial && candidate.initial)
      assert.deepEqual(previous.messages[0], candidate.messages[0], id);
    rows.push({ id, family: labels.get(id).family, previous, candidate });
  }
  return {
    condition: "controlled synthetic responses",
    liveCalls: 0,
    scheduled: rows.length,
    revisions,
    ...summarize(rows),
    rows,
  };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  console.log(JSON.stringify(await runControlled(), null, 2));
