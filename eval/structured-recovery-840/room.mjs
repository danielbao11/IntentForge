// File-backed HTTP replay adapted from eval/structured-recovery-378/audit.mjs.
import assert from "node:assert/strict";
import { isDeepStrictEqual as same } from "node:util";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export async function loadAuthority(root, reviewed) {
  const get = (path) => import(pathToFileURL(join(root, path)).href);
  const { createApp } = await get("server/http.ts");
  const { createLocalStore } = await get("server/local-store.ts");
  const { createApi } = await get("tests/authority-client.ts");
  const { quotedPriceChoices } = await get(
    "packages/semantic-engine/quoted-usd.ts",
  );
  const { citedTicketUnit } = await get(
    "packages/semantic-engine/ticket-unit.ts",
  );
  const human = reviewed
    ? await get("packages/semantic-engine/human-price.ts")
    : null;
  return {
    createStore: createLocalStore,
    createApi: (store) => createApi(createApp(store)),
    choices: human?.humanPriceChoices ?? quotedPriceChoices,
    ticketUnit: human?.humanTicketUnit ?? citedTicketUnit,
    reviewed,
  };
}

// A separate selector uses the full oracle term in the original source. It never consults an app-suggested excerpt.
export function selectSentence(text, terms) {
  const escape = (term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const boundary = terms.map(
    (term) =>
      new RegExp(
        "(?<![\\p{L}\\p{N}])" + escape(term) + "(?![\\p{L}\\p{N}]|[,.]\\d)",
        "u",
      ),
  );
  return (
    text
      .split(/(?<=[.!?])\s+|[\r\n]+/u)
      .map((line) => line.trim())
      .filter((line) => boundary.some((re) => re.test(line)))
      .at(-1) ?? null
  );
}

function checked(result, status = 200) {
  assert.equal(result.status, status, JSON.stringify(result.body));
  return result.body;
}

export async function measureCase(auth, db, item, expected, workflow) {
  const doc = item.sources.find((s) => s.id === expected.evidence.sourceId);
  const direct = expected.evidence.sourceId === "request";
  assert.ok(direct || doc, item.id);
  const text = direct ? item.request : doc.text;
  const terms = expected.evidence.terms;
  const sentence = selectSentence(text, terms);
  const price = workflow === "priceChooser";
  const offers = price ? auth.choices(text) : [];
  const exactOffers = offers.filter(
    (o) => o.cents === expected.op.value && terms.includes(o.literal),
  );
  const selected =
    exactOffers.find((o) => o.quote === sentence) ?? exactOffers[0];
  let store = auth.createStore(db);
  let api = auth.createApi(store);
  try {
    const owner = checked(await api("/api/rooms", {}), 201);
    const send = (route, body, actor = owner) =>
      api("/api/rooms/" + owner.roomId + "/" + route, body, actor);
    const seed = checked(await send("propose", { preset: "experience" }));
    const ids = { proposalIds: [seed.proposalId] };
    const preview = checked(await send("preview", ids));
    assert.equal(preview.ok, true);
    const hashes = {
      candidateHash: preview.candidateHash,
      evidenceHash: preview.evidenceHash,
    };
    const approval = checked(await send("approve", { ...ids, ...hashes }));
    checked(
      await send("apply", { ...hashes, approvalId: approval.approvalId }),
    );
    const accepted = checked(await send("state"));
    checked(
      await send("register", {
        name: "Sample participant",
        ticketTier: "paid",
        head: accepted.head,
        quotedPriceCents: 2500,
        answers: { experience: "Advanced" },
      }),
    );
    for (const source of item.sources) {
      for (let version = 0; version < source.version; version++)
        checked(
          await send("source", {
            id: source.id,
            version,
            title: source.title,
            text:
              version + 1 === source.version
                ? source.text
                : "Superseded example source.",
          }),
        );
    }
    const invite = checked(
      await send("invite", { name: "Example contributor", role: "editor" }),
    );
    const editor = checked(await api("/api/join", { code: invite.code }));
    const before = checked(await send("state", undefined, editor));
    assert.equal(before.actor.role, "editor");
    assert.equal(before.ai.available, false);
    const registration = before.registrations.find(
      (r) => r.name === "Sample participant",
    );
    assert.equal(registration.quotedPriceCents, 2500);
    assert.deepEqual(registration.answers, { experience: "Advanced" });
    const sourceIds = ["brief", ...item.sources.map((s) => s.id)];
    const sourceVersions = Object.fromEntries(
      sourceIds.map((id) => [
        id,
        before.sources.find((s) => s.id === id).version,
      ]),
    );
    for (const source of item.sources)
      assert.equal(sourceVersions[source.id], source.version);
    const common = {
      request: item.request,
      baseHead: before.head,
      sourceIds,
      sourceVersions,
    };
    const sourceId = direct ? "@request" : doc.id;
    let response;
    if (price && selected) {
      const assign = auth.ticketUnit(text, selected.quote, selected.cents);
      response = await send(
        "confirmprice",
        {
          ...common,
          sourceId,
          quote: selected.quote,
          literal: selected.literal,
          ...(assign ? { assignIndividualRate: true } : {}),
        },
        editor,
      );
    } else if (!price && (!auth.reviewed || sentence)) {
      response = await send(
        "propose",
        {
          ...common,
          ops: [expected.op],
          ...(auth.reviewed ? { citation: { sourceId, quote: sentence } } : {}),
        },
        editor,
      );
    }
    if (doc)
      checked(
        await send("source", {
          id: doc.id,
          version: doc.version,
          title: doc.title,
          text: "A later revision replaces this source after the draft.",
        }),
      );
    store.close();
    store = auth.createStore(db);
    api = auth.createApi(store);
    const after = checked(await send("state", undefined, editor));
    for (const property of [
      "registrations",
      "spec",
      "rules",
      "revisions",
      "approvals",
      "head",
    ])
      assert.deepEqual(
        after[property],
        before[property],
        item.id + " " + property,
      );
    assert.ok(
      before.proposals.every((p) =>
        after.proposals.some((other) => same(p, other)),
      ),
    );
    assert.equal(
      after.proposals.length,
      before.proposals.length + Number(response?.status === 200),
    );
    if (doc)
      assert.equal(
        after.sources.find((s) => s.id === doc.id).version,
        doc.version + 1,
      );
    const proposal = after.proposals.find(
      (p) => p.id === response?.body?.proposalId,
    );
    const requestedDoc = direct
      ? after.sourceHistory.find(
          (s) => s.id.startsWith("request-") && s.text === item.request,
        )
      : doc;
    const wantVersion = direct ? 1 : doc.version;
    const source = after.sourceHistory.find(
      (s) => s.id === requestedDoc?.id && s.version === wantVersion,
    );
    const anchored = (quote) =>
      !!quote &&
      !!source &&
      proposal?.sourceVersions?.[source.id] === wantVersion &&
      source.text.includes(quote) &&
      !!proposal.anchors?.some(
        (a) => a.sourceId === source.id && a.quote === quote,
      );
    const typed =
      !!proposal &&
      proposal.status === "pending" &&
      proposal.mode === "structured" &&
      !proposal.inference &&
      same(proposal.author, before.actor) &&
      proposal.request === item.request &&
      proposal.baseHead === before.head &&
      same(proposal.ops, [expected.op]) &&
      sourceIds.every(
        (id) => proposal.sourceVersions[id] === sourceVersions[id],
      );
    return {
      id: item.id,
      family: expected.family,
      expectedOperation: expected.op,
      actualOperations: proposal?.ops ?? [],
      originalSource: expected.evidence.sourceId,
      sourceVersion: wantVersion,
      selectedSentence: sentence,
      typedPending: typed,
      wholeSentenceAndVersion: typed && anchored(sentence),
      acceptedStateAndEarlierRecordsPreserved: true,
      status: response?.status ?? null,
      reason:
        response?.body?.error?.code ??
        response?.body?.code ??
        (!response
          ? price
            ? "complete_literal_not_offered"
            : "no_complete_source_sentence"
          : null),
      ...(price
        ? {
            oracleTerms: terms,
            selectedLiteral: selected?.literal ?? null,
            selectedQuote: selected?.quote ?? null,
            alternativeSameCentsLiterals: [
              ...new Set(
                offers
                  .filter(
                    (o) =>
                      o.cents === expected.op.value &&
                      !terms.includes(o.literal),
                  )
                  .map((o) => o.literal),
              ),
            ],
            completeLiteralAndVersion:
              typed &&
              !!selected &&
              anchored(selected.quote) &&
              terms.includes(selected.literal) &&
              selected.quote.includes(selected.literal),
          }
        : {}),
    };
  } finally {
    store.close();
  }
}
