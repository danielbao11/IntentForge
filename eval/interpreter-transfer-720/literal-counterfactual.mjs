// Post-study diagnostic. Replace one recorded internal cent value with the
// *oracle-supplied* verbatim literal. This is a hypothetical, unpaid replay.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { digest, nativeReply, readJson, rows, studyDir, withStudy } from "./study.mjs";

const cases = readJson(studyDir, "misses.json").priceCases.filter(
  item => item.observation === "matching price citing an authorized passage containing its literal",
);
const labels = new Map(readJson(studyDir, "expected.json").map(item => [item.id, item]));
const ledger = new Map(rows(studyDir, "outcomes.ndjson").filter(item => item.arm === "candidate").map(item => [item.id, item]));
const calls = new Map(rows(studyDir, "physical-responses.ndjson").map(item => [item.id, item]));
const observations = [];
await withStudy(async ({ identity, interpret, input }) => {
  for (const { id } of cases) {
    const gold = labels.get(id), row = ledger.get(id);
    const refs = row.dispatches;
    const last = refs.at(-1);
    let index = 0;
    const provider = {
      model: identity.model, supportsReadbacks: true, checkInput() {}, async reserve() {},
      async run(system, user) {
        const reference = refs[index++];
        assert(reference, "A further model call would require new evidence");
        const trace = calls.get(reference.physical);
        const body = input(system, user);
        assert.equal(digest(JSON.stringify(body)), reference.inputHash);
        assert.equal(trace.caseId, id);
        const reply = nativeReply(trace.raw, identity.model);
        if (reference !== last) return reply;
        const original = JSON.parse(reply.text);
        assert.equal(original.edits.length, 1);
        const [[field, cents, pointer]] = original.edits;
        assert.equal(field, "priceCents");
        assert.equal(cents, gold.op.value);
        const [wanted] = gold.evidence.terms;
        const [source, , passage] = JSON.parse(user).passages[pointer];
        assert.equal(source, gold.evidence.sourceId === "request" ? "request-" + id : gold.evidence.sourceId);
        assert(passage.includes(wanted));
        return { ...reply, text: JSON.stringify({ edits: [["price", wanted, pointer]] }) };
      },
    };
    const result = await interpret({ id, arm: "candidate" }, provider);
    assert.equal(index, refs.length);
    const op = result.output?.kind === "proposal" ? result.output.ops[0] : undefined;
    const expectedSource = gold.evidence.sourceId === "request" ? "request-" + id : gold.evidence.sourceId;
    const matched = op?.op === "set" && op.target === "priceCents" && op.value === gold.op.value &&
      result.output.ops.length === 1 && result.output.refs.some(ref =>
        ref.sourceId === expectedSource && ref.quote.includes(gold.evidence.terms[0]));
    observations.push({id, original: row.result.code ?? row.result.output?.kind,
      afterSubstitution: result.code ?? result.output?.kind, exactOperationAndLiteral: Boolean(matched),
      reason: result.reason ?? result.output?.question ?? result.output?.reason ?? null});
  }
});
const file = join(studyDir, "literal-counterfactual.json");
const data = {method: "Post-study oracle-assisted literal replacement on already correct numeric nominations and citations. No actual model calls. Excluded from the blind score.",
  inspected: observations.length, exactAfterSubstitution: observations.filter(o => o.exactOperationAndLiteral).length, observations};
if (process.argv.includes("--verify")) assert.deepEqual(data, JSON.parse(readFileSync(file)));
else writeFileSync(file, JSON.stringify(data, null, 2) + "\n", {flag: "wx"});
console.log(data.exactAfterSubstitution+" of "+data.inspected+" had the expected operation and literal after substitution.");
