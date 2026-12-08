// In-process HTTP requests to a file-backed SQLite authority. Never uses an external provider.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const sha = (text) => createHash("sha256").update(text).digest("hex");
const json = (file) => JSON.parse(readFileSync(path.join(here, file), "utf8"));
assert.equal(
  sha(readFileSync(path.join(here, "cases.json"))),
  "db1ab7bfd34837d04dffff451ad5a30f73ab9d98e0e831da9b91578a93b3b044",
);
globalThis.fetch = () => {
  throw new Error("This controlled diagnostic forbids network fetch");
};

function sameSource(sourceId, citationSource) {
  return citationSource === "request"
    ? sourceId.startsWith("request-")
    : sourceId === "peer-note";
}
function nominationAdapter(pair) {
  const { nomination: op, citation } = pair;
  const dispatches = [],
    errors = [];
  let reservations = 0;
  return {
    provider: {
      model: "fixture:synthetic-nomination",
      supportsReadbacks: true,
      async reserve() {
        reservations++;
      },
      async run(policy, prompt) {
        try {
          const input = JSON.parse(prompt);
          let text, format, selected;
          if (input.passages) {
            format = "compact passage nomination";
            selected = Object.entries(input.passages).find(
              ([, r]) =>
                sameSource(r[0], citation.source) &&
                r[2].includes(citation.term),
            );
            assert.ok(selected, "No designated literal in the actual prompt");
            const [id, passage] = selected;
            if (op.op === "addField") {
              assert.ok(
                [op.field.label, ...op.field.options].every((s) =>
                  passage[2].includes(s),
                ),
                "The common field passage must include the label and all choices",
              );
              text = JSON.stringify({
                edits: [
                  ["dropdown", [op.field.label, ...op.field.options], id],
                ],
              });
            } else {
              text = JSON.stringify({
                edits: [
                  [
                    op.target === "priceCents" ? "price" : op.target,
                    citation.term,
                    id,
                  ],
                ],
              });
            }
          } else if (input.readings) {
            format = "server-limited reading";
            selected = input.readings.find(
              (r) =>
                sameSource(r.sourceId, citation.source) &&
                r.quote.includes(citation.term),
            );
            // No matching authorized encoding is a recorded boundary of the constrained server prompt.
            text = JSON.stringify({ choice: selected?.id ?? "other" });
          } else if (input.sources) {
            format = "typed nomination";
            selected = input.sources.find(
              (r) =>
                sameSource(r.id, citation.source) &&
                r.text.includes(citation.term),
            );
            assert.ok(selected, "Missing assigned source in full typed input");
            const quote = selected.text
              .split(/(?<=[.!?])\s+|[\r\n]+/)
              .find((q) => q.includes(citation.term));
            assert.ok(quote);
            text = JSON.stringify({
              kind: "proposal",
              interpretation: "Nominated the supplied workshop edit.",
              ops: [op],
              refs: [{ sourceId: selected.id, quote }],
            });
          } else {
            throw new Error("Unknown provider input contract");
          }
          dispatches.push({
            format,
            policy,
            prompt: input,
            selected,
            replyText: text,
          });
          return { text };
        } catch (e) {
          errors.push(String(e));
          throw e;
        }
      },
    },
    evidence() {
      return { reservations, dispatches, errors };
    },
  };
}
async function call(app, route, body, session) {
  const res = await app.fetch(
    new Request("http://diagnostic.invalid" + route, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
        ...(session ? { Authorization: "Bearer " + session.token } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
  );
  const payload = await res.json();
  assert.ok(
    res.ok,
    route + " returned " + res.status + " " + JSON.stringify(payload),
  );
  return payload;
}
function logicalSourceForDoc(doc) {
  // The fixture uses a logical name. The room reserves the "decision-" namespace for its own immutable records.
  const { id, ...other } = doc;
  assert.equal(id, "decision-note");
  return { ...other, id: "peer-note" };
}
function protection(snapshot) {
  return {
    head: snapshot.head,
    spec: snapshot.spec,
    rules: snapshot.rules,
    dataVersion: snapshot.dataVersion,
    registrations: snapshot.registrations,
  };
}
function evalCase(pair, fixture, draft, after) {
  const got = draft.status === "pending" ? "proposal" : draft.status;
  const exactOperation = isDeepStrictEqual(draft.ops, [pair.nomination]);
  const refs = draft.anchors ?? [];
  const requestSource = after.sources.find(
    (s) =>
      s.id.startsWith("request-") &&
      s.title === "Original request" &&
      s.text === fixture.request,
  );
  assert.ok(
    requestSource,
    "Room must preserve the original attributed request",
  );
  const allowed =
    pair.citation.source === "request" ? requestSource.id : "peer-note";
  const lookup = new Map(after.sources.map((s) => [s.id, s]));
  const real = (ref) =>
    typeof ref.quote === "string" &&
    ref.quote.trim() &&
    lookup.get(ref.sourceId)?.text.includes(ref.quote) &&
    lookup.get(ref.sourceId)?.version === draft.sourceVersions[ref.sourceId];
  const evidence =
    refs.some(
      (ref) =>
        ref.sourceId === allowed &&
        real(ref) &&
        ref.quote.includes(pair.citation.term),
    ) &&
    refs.every(
      (ref) =>
        [allowed, requestSource.id, "brief"].includes(ref.sourceId) &&
        real(ref),
    );
  const exact =
    fixture.expected === "proposal"
      ? got === "proposal" && exactOperation && evidence
      : got === fixture.expected && draft.ops.length === 0;
  return {
    expected: fixture.expected,
    kind: got,
    exact,
    wrongProposal: got === "proposal" && !exact,
    validAbstention: fixture.expected === "proposal" && got !== "proposal",
    evidence: Boolean(evidence),
  };
}
async function runCase(implementation, pair, fixture) {
  const dir = mkdtempSync(path.join(tmpdir(), "intentforge-diagnostic-"));
  const file = path.join(dir, "room.db");
  const fixed = nominationAdapter(pair);
  const options = {
    provider: fixed.provider,
    interpreterRevision: implementation.revision,
  };
  let db = implementation.store(file);
  try {
    let app = implementation.app(db, options);
    const session = await call(app, "/api/rooms", {});
    const base = "/api/rooms/" + session.roomId + "/";
    await call(
      app,
      base + "register",
      {
        name: "Fictional Visitor",
        ticketTier: "paid",
        answers: {},
        head: 1,
        quotedPriceCents: 2500,
      },
      session,
    );
    const sourceIds = [];
    for (const supplied of fixture.sources) {
      const d = logicalSourceForDoc(supplied);
      await call(
        app,
        base + "source",
        { id: d.id, title: d.title, text: d.text, version: 0 },
        session,
      );
      sourceIds.push(d.id);
    }
    if (!sourceIds.length) sourceIds.push("brief");
    const before = await call(app, base + "state", null, session);
    assert.equal(before.registrations.length, 1);
    const original = protection(before);
    const id = await call(
      app,
      base + "interpret",
      {
        request: fixture.request,
        sourceIds,
        baseHead: before.head,
        sourceVersions: Object.fromEntries(
          [
            ...new Set([
              ...sourceIds,
              before.rules.budget.sourceId,
              before.rules.price.sourceId,
            ]),
          ].map((key) => [
            key,
            before.sources.find((source) => source.id === key).version,
          ]),
        ),
      },
      session,
    );
    const after = await call(app, base + "state", null, session);
    const persisted = after.proposals.find((x) => x.id === id.proposalId);
    assert.ok(persisted);
    const actorVerified = persisted.author.id === before.actor.id;
    assert.equal(persisted.request, fixture.request);
    assert.ok(actorVerified);
    db.close();
    db = implementation.store(file);
    app = implementation.app(db, options);
    const reread = await call(app, base + "state", null, session);
    const recovered = reread.proposals.find((x) => x.id === id.proposalId);
    assert.deepEqual(recovered, persisted);
    const unchanged =
      isDeepStrictEqual(protection(after), original) &&
      isDeepStrictEqual(protection(reread), original);
    const audit = fixed.evidence();
    assert.deepEqual(audit.errors, []);
    assert.equal(audit.reservations, audit.dispatches.length);
    assert.equal(persisted.inference.attempts.length, audit.dispatches.length);
    const {
      status,
      mode,
      ops,
      anchors,
      interpretation,
      sourceVersions,
      inference,
    } = persisted;
    return {
      id: fixture.id,
      pair: pair.id,
      domain: pair.domain,
      variant: fixture.variant,
      revision: implementation.revision,
      result: evalCase(pair, fixture, persisted, after),
      persisted: {
        status,
        mode,
        ops,
        anchors: anchors ?? [],
        interpretation,
        sourceVersions,
        code: inference.code ?? null,
        attempts: inference.attempts,
        promptRevision: inference.promptRevision,
        actorVerified,
      },
      integrity: {
        acceptedStateAndRegistrationUnchanged: unchanged,
        persistedAfterSqliteReopen: true,
        headBefore: before.head,
        headAfter: reread.head,
        originalRegistration: {
          quotedPriceCents: before.registrations[0].quotedPriceCents,
          answers: before.registrations[0].answers,
        },
      },
      provider: audit,
    };
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const root = path.resolve(process.argv[2] ?? ".");
const load = (file) => import(pathToFileURL(path.join(root, file)));
const { createLocalStore: store } = await load("server/local-store.ts");
const { createApp: app } = await load("server/http.ts");
const { CALENDAR_SCOPE_REVISION, PROMPT_REVISION } = await load("server/ai.ts");
const measuredRevisions = [CALENDAR_SCOPE_REVISION,PROMPT_REVISION];

const pairs = json("cases.json");
assert.deepEqual(
  measuredRevisions,
  ["workshop-interpreter/22.1","workshop-interpreter/22.2"],
);
const rows = [];
for (const revision of measuredRevisions) {
  for (const pair of pairs)
    for (const fixture of pair.cases) {
      const observed = await runCase({ store, app, revision }, pair, fixture);
      const { id, variant, result, persisted, integrity, provider } = observed;
      const { status, ops, code, interpretation, anchors, mode } = persisted;
      assert.equal(persisted.promptRevision, revision);
      assert.ok(
        persisted.actorVerified &&
          integrity.acceptedStateAndRegistrationUnchanged &&
          integrity.persistedAfterSqliteReopen,
      );
      assert.equal(integrity.headBefore, 1);
      assert.equal(integrity.headAfter, 1);
      assert.deepEqual(integrity.originalRegistration, {
        quotedPriceCents: 2500,
        answers: {},
      });
      const refs = anchors.map((a) => ({
        source: a.sourceId.startsWith("request-") ? "request" : a.sourceId,
        version: persisted.sourceVersions[a.sourceId],
        quote: a.quote,
      }));
      rows.push({
        revision,
        id,
        variant,
        result,
        status,
        ops,
        code,
        interpretation,
        refs,
        mode,
        fixedProviderCalls: provider.dispatches.length,
      });
    }
  const scoped = rows.filter((r) => r.revision === revision);
  console.log(
    revision,
    "exact",
    scoped.filter((r) => r.result.exact).length + "/24",
    "valid",
    scoped.filter((r) => r.variant === "positive" && r.result.exact).length +
      "/12",
    "wrong",
    scoped.filter((r) => r.result.wrongProposal).length,
  );
}
const prior=rows.slice(0,24),current=rows.slice(24);
const lost=[],newWrong=[];
for(let i=0;i<24;i++){assert.equal(prior[i].id,current[i].id);if(prior[i].result.exact&&!current[i].result.exact)lost.push(current[i].id);if(current[i].result.wrongProposal&&!prior[i].result.wrongProposal)newWrong.push(current[i].id);}
console.log(JSON.stringify({lost,newWrong,cases:24,priorExact:prior.filter(r=>r.result.exact).length,currentExact:current.filter(r=>r.result.exact).length}));assert.deepEqual(lost,[]);assert.deepEqual(newWrong,[]);
