import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export function extractRuntime(repo, ref, target) {
  mkdirSync(target, { recursive: true });
  const archive = join(target, "source.tar");
  execFileSync("git", [
    "-C",
    repo,
    "archive",
    "--format=tar",
    "--output=" + archive,
    ref,
    "server",
    "packages",
    "tests/authority-client.ts",
  ]);
  try {
    execFileSync("tar", ["-xf", archive, "-C", target]);
  } finally {
    unlinkSync(archive);
  }
}

export async function attemptChoices(root, improved, cases, gold, annotate) {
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
      ...annotate(c.id, offered),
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
        row.code = res.body.error?.code ?? res.body.code;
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
  return rows;
}

export const summarize = (items) => ({
  cases: items.length,
  exactPending: items.filter((i) => i.status === "pending exact price").length,
  missingChoice: items.filter((i) => i.status === "missing choice").length,
  rejected: items.filter((i) => i.status === "submission rejected").length,
});
