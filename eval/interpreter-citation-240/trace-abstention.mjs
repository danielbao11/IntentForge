// Post hoc description of the first guard reached on the 32 missing-citation price replies.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { digest, readJson, rows, studyDir } from "./study.mjs";

const guardLines = new Map([
  [81, "input length or reserved marker"],
  [90, "not exactly one compact edit"],
  [97, "compact tuple is not one missing-citation price"],
  [110, "requires the original request alone with the standing brief"],
  [112, "could not locate exactly one recognized USD amount in the request"],
  [118, "unchanged price or repeated amount literal"],
  [124, "native value differs from the source literal or integer cents"],
  [128, "requires exactly one original passage with the literal"],
  [135, "passage quote does not preserve the complete monetary literal"],
  [142, "question outside the supported polite directive form"],
  [151, "future ticket scope missing or limited to one particular booking"],
  [157, "identified attendee or booking"],
  [167, "unsupported number of clauses"],
  [169, "no clause containing the monetary literal"],
  [178, "explicit ticket or paid-admission product term missing"],
  [183, "requested price direction conflicts with the current amount"],
  [
    192,
    "complete amount and supporting clauses outside the recognized grammar",
  ],
]);
const identity = readJson(studyDir, "identity.json");
const repo = resolve(studyDir, "../..");
const scratch = mkdtempSync(join(tmpdir(), "intentforge-abstention-"));
try {
  const src = "server/request-price-receipt.ts";
  const archive = execFileSync("git", [
    "-C",
    repo,
    "archive",
    identity.previousSha,
    "--",
    "package.json",
    "packages/semantic-engine",
  ]);
  execFileSync("tar", ["-xf", "-", "-C", scratch], { input: archive });
  execFileSync(
    "git",
    ["apply", "--include=" + src, join(studyDir, "candidate.patch")],
    { cwd: scratch },
  );
  const original = readFileSync(join(scratch, src), "utf8");
  assert.equal(digest(original), identity.candidateFiles[src]);
  const lines = original.split("\n");
  for (const [n, label] of guardLines) {
    assert(lines[n - 1].trimEnd().endsWith("return;"), String(n));
    lines[n - 1] = lines[n - 1].replace(
      "return;",
      `return ${JSON.stringify({ n, label })};`,
    );
  }
  const trace = join(scratch, "server/request-price-trace.ts");
  writeFileSync(trace, lines.join("\n"));
  const nativeHelper = (await import(pathToFileURL(join(scratch, src))))
    .requestPriceReceipt;
  const tracedHelper = (await import(pathToFileURL(trace))).requestPriceReceipt;
  const inputs = new Map(
    readJson(studyDir, "inputs.json").map((x) => [x.id, x]),
  );
  const calls = new Map(
    rows(studyDir, "physical-responses.ndjson").map((x) => [x.id, x]),
  );
  const target = readJson(studyDir, "pricing-misses.json").misses.filter(
    (x) =>
      x.arm === "candidate" &&
      x.category === "single matching price with no citation slot",
  );
  assert.equal(target.length, 32);
  const outcomes = new Map(
    rows(studyDir, "outcomes.ndjson")
      .filter((r) => r.arm === "candidate")
      .map((r) => [r.id, r]),
  );
  const observations = [];
  const counts = {};
  for (const { caseId } of target) {
    const row = outcomes.get(caseId);
    const dispatch = row.dispatches.at(-1);
    const call = calls.get(dispatch.physical);
    assert.equal(call.caseId, caseId);
    assert.equal(call.bodyHash, dispatch.inputHash);
    const item = inputs.get(caseId),
      context = JSON.parse(call.body.messages[1].content);
    assert.equal(context.request, item.request);
    assert(Object.hasOwn(context, "passages"));
    const sources = [
      {
        id: "brief",
        version: 1,
        text: "Ticket revenue at capacity should cover workshop expense. The accepted paid ticket costs $25.",
      },
      ...item.sources.map(({ id, version, text }) => ({ id, version, text })),
      { id: "request-" + caseId, version: 1, text: item.request },
    ];
    const passages = Object.fromEntries(
      Object.entries(context.passages).map(
        ([id, [sourceId, version, quote]]) => {
          const source = sources.find((s) => s.id === sourceId);
          assert.equal(source.version, version);
          assert(source.text.includes(quote));
          return [id, { sourceId, quote }];
        },
      ),
    );
    const raw = JSON.parse(call.raw.choices[0].message.content);
    const args = [
      raw,
      item.request,
      sources,
      passages,
      context.current.priceCents,
    ];
    assert.equal(nativeHelper(...args), undefined, caseId);
    const first = tracedHelper(...args);
    assert.equal(first.label, guardLines.get(first.n));
    counts[first.label] = (counts[first.label] ?? 0) + 1;
    observations.push({
      caseId,
      physical: call.id,
      guardLine: first.n,
      firstGuard: first.label,
    });
  }
  console.log(
    JSON.stringify(
      {
        method:
          "Post hoc tracing of the first return from the frozen candidate price-recovery helper, limited to the 32 observed correct price tuples without a citation slot. Each call was run against the unchanged helper first and returned no proposal. A temporary instrumented copy labels the same return statement, preserving order and branch conditions. Additional downstream restrictions may also apply. No model calls.",
        candidateSourceSha256: identity.candidateFiles[src],
        total: observations.length,
        counts,
        observations,
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
