import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const repo = resolve(here, "../..");
const corpus = join(repo, "eval/interpreter-resolution-480");
const read = (name) => JSON.parse(readFileSync(join(corpus, name), "utf8"));
const previous = "0f875bbb6fe11d8189fc02d7d8dad0e31529e8f8";
const gold = new Map(read("expected.json").map((r) => [r.id, r]));
const grades = new Map(
  read("score.json").caseGrades.map((r) => [r.id, r.candidate]),
);
const compact = new Set(
  read("price-diagnosis.json")
    .rows.filter(
      (r) =>
        r.arm === "candidate" &&
        r.category === "miss, correct compact price, no citation slot",
    )
    .map((r) => r.id),
);
assert.equal(compact.size, 47);
const cases = read("inputs.json").filter(
  (r) => gold.get(r.id)?.op?.target === "priceCents",
);
assert.equal(cases.length, 124);

async function evaluate(root, improved) {
  const load = (f) => import(pathToFileURL(join(root, f)).href);
  const [{ createApp }, { createLocalStore }, { createApi }, price, unit] =
    await Promise.all([
      load("server/http.ts"),
      load("server/local-store.ts"),
      load("tests/authority-client.ts"),
      load("packages/semantic-engine/quoted-usd.ts"),
      load("packages/semantic-engine/ticket-unit.ts"),
    ]);
  const human = improved
    ? await load("packages/semantic-engine/human-price.ts")
    : undefined;
  const choices = human?.humanPriceChoices ?? price.quotedPriceChoices;
  const ticketUnit = human?.humanTicketUnit ?? unit.citedTicketUnit;
  const rows = [];
  for (const c of cases) {
    const g = gold.get(c.id);
    const source = g.evidence.sourceId;
    const doc = c.sources.find((s) => s.id === source);
    assert.ok(source === "request" || doc, c.id);
    const text = source === "request" ? c.request : doc.text;
    const expected = g.evidence.terms;
    const offered = choices(text);
    const chosen = offered.find(
      (o) =>
        o.cents === g.op.value &&
        expected.some(
          (t) =>
            o.literal.includes(t) ||
            (t.includes(o.literal) &&
              /^US\s*\$/.test(t) &&
              t.slice(t.indexOf("$")) === o.literal),
        ),
    );
    const row = {
      id: c.id,
      automaticGrade: grades.get(c.id),
      missingNativeCitation: compact.has(c.id),
      source,
      expectedCents: g.op.value,
      selectedLiteral: chosen?.literal ?? null,
      status: "missing choice",
    };
    rows.push(row);
    if (!chosen) continue;
    const store = createLocalStore();
    try {
      const api = createApi(createApp(store));
      const owner = (await api("/api/rooms", {})).body;
      const mutate = (name, data) =>
        api("/api/rooms/" + owner.roomId + "/" + name, data, owner);
      if (doc) {
        const written = await mutate("source", {
          id: source,
          version: 0,
          title: doc.title,
          text: doc.text,
        });
        assert.equal(written.status, 200, c.id);
      }
      const state = async () =>
        (await api("/api/rooms/" + owner.roomId + "/state", undefined, owner))
          .body;
      const before = await state();
      const docId = doc ? source : "brief";
      const versions = {
        brief: before.sources.find((s) => s.id === "brief").version,
      };
      versions[docId] = before.sources.find((s) => s.id === docId).version;
      const data = {
        request: c.request,
        baseHead: before.head,
        sourceVersions: versions,
        sourceIds: [docId],
        sourceId: doc ? source : "@request",
        quote: chosen.quote,
        literal: chosen.literal,
      };
      if (ticketUnit(text, chosen.quote, chosen.cents))
        data.assignIndividualRate = true;
      const res = await mutate("confirmprice", data);
      if (res.status !== 200) {
        row.status = "submission rejected";
        row.code = res.body.code;
        continue;
      }
      const after = await state();
      const proposal = after.proposals.find(
        (p) => p.id === res.body.proposalId,
      );
      assert.deepEqual(proposal.ops, [g.op], c.id);
      assert.equal(proposal.status, "pending");
      assert.ok(!proposal.inference);
      assert.equal(before.spec.priceCents, 2500);
      assert.equal(after.spec.priceCents, 2500);
      assert.equal(after.head, before.head);
      assert.equal(after.registrations.length, before.registrations.length);
      assert.equal(proposal.request, c.request);
      assert.ok(
        proposal.anchors.some(
          (a) =>
            a.quote === chosen.quote &&
            (doc ? a.sourceId === source : a.sourceId.startsWith("request-")),
        ),
        c.id,
      );
      row.status = "pending exact price";
    } finally {
      store.close();
    }
  }
  const summarize = (items) => ({
    cases: items.length,
    exactPending: items.filter((i) => i.status === "pending exact price")
      .length,
    missingChoice: items.filter((i) => i.status === "missing choice").length,
    rejected: items.filter((i) => i.status === "submission rejected").length,
  });
  return {
    all: summarize(rows),
    automaticMisses: summarize(
      rows.filter((r) => r.automaticGrade !== "exact"),
    ),
    missingNativeCitation: summarize(
      rows.filter((r) => r.missingNativeCitation),
    ),
    rows,
  };
}
const tmp = mkdtempSync(join(tmpdir(), "intentforge-price-choice-"));
try {
  const archive = execFileSync("git", [
    "-C",
    repo,
    "archive",
    previous,
    "server",
    "packages",
    "tests",
  ]);
  execFileSync("tar", ["-xf", "-", "-C", tmp], { input: archive });
  const baseline = await evaluate(tmp, false);
  if (process.argv.includes("--baseline")) {
    console.log(JSON.stringify({ baseline }, null, 2));
  } else {
    const results = {
      previous,
      cases: "Original 480-study oracle, explicit human choice, no model",
      baseline,
      reviewed: await evaluate(repo, true),
    };
    const buf = JSON.stringify(results, null, 2) + "\n";
    if (process.argv.includes("--verify"))
      assert.equal(readFileSync(join(here, "results.json"), "utf8"), buf);
    else process.stdout.write(buf);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
