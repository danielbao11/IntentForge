import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { withSources, digest } from "../study.mjs";
const dat = readFileSync(
  new URL(
    "../../interpreter-resolution-420/supplemental29/cases.json",
    import.meta.url,
  ),
);
const manifestSha256 = digest(dat);
assert.equal(
  manifestSha256,
  "7bdef187282aafe463396a8fcccfb324fa923ebf87f21d683901113e909c0c07",
);
const cases = JSON.parse(dat).rows;
const hasInteger = (text, num) =>
  new RegExp("(?<![0-9])" + num + "(?![0-9])").test(text);
async function run(row, offered, strategy, engine) {
  const { createApp, createLocalStore, createApi, revision, citedMoney } =
    engine;
  const moneyFor = (text, cents) =>
    citedMoney(text, text).find((x) => x.cents === cents)?.literal;
  const store = createLocalStore(),
    offeredSource = row.document || row.text;
  let reservations = 0,
    dispatches = 0,
    receipt = [];
  try {
    const provider = {
      model: "controlled semantic review",
      supportsReadbacks: true,
      async reserve() {
        reservations++;
      },
      async run(policy, body) {
        dispatches++;
        const prompt = JSON.parse(body);
        let raw = { edits: [[row.field, offered]] };
        if (strategy === "literal-citation") {
          const ps = Object.entries(prompt.passages || {}).filter(
            ([id, [src, ver, quote]]) =>
              (row.document
                ? src === "hall-memo"
                : src.startsWith("request-")) &&
              (row.field === "priceCents"
                ? moneyFor(quote, offered)
                : hasInteger(quote, offered)),
          );
          const rawTarget = row.field === "priceCents" ? "price" : row.field,
            literal =
              row.field === "priceCents"
                ? moneyFor(offeredSource, offered)
                : String(offered);
          if (ps.length) raw = { edits: [[rawTarget, literal, ps[0][0]]] };
          else if (prompt.choices) {
            const entries = Object.entries(prompt.choices || {});
            const selected = entries.find(([id, value]) =>
              JSON.stringify(value).includes(String(offered)),
            );
            raw = selected
              ? { choice: selected[0] }
              : { ask: "Please verify the quoted value." };
          } else raw = { ask: "Please confirm the cited source and value." };
        }
        receipt.push(raw);
        return { text: JSON.stringify(raw) };
      },
    };
    const api = createApi(
      createApp(store, { interpreterRevision: revision, provider }),
    );
    const owner = (await api("/api/rooms", {})).body;
    const base = "/api/rooms/" + owner.roomId + "/";
    const selected = row.document ? "hall-memo" : "brief";
    if (row.document) {
      const saved = await api(
        base + "source",
        {
          id: selected,
          version: 0,
          title: "Signed hall memo",
          text: row.document,
        },
        owner,
      );
      assert.equal(saved.status, 200, JSON.stringify(saved.body));
    }
    const payload = {
      request: row.text,
      baseHead: 1,
      sourceIds: [selected],
      sourceVersions: { brief: 1, [selected]: 1 },
    };
    const response = await api(base + "interpret", payload, owner);
    const state = (await api(base + "state", undefined, owner)).body;
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(state.head, 1);
    assert.equal(state.spec.capacity, 40);
    assert.equal(state.spec.priceCents, 2500);
    const item = state.proposals.find((x) => x.id === response.body.proposalId);
    assert(item);
    assert.equal(item.author.id, state.actor.id);
    assert.equal(reservations, dispatches);
    const normalized = (s) => (s.startsWith("request-") ? "original" : s);
    const refs = (item.anchors || []).map((x) => ({
      source: normalized(x.sourceId),
      quote: x.quote,
    }));
    const proposed = item.ops.length > 0,
      expected = row.expectedValue;
    const correct =
      proposed &&
      expected !== null &&
      item.ops.length === 1 &&
      item.ops[0].op === "set" &&
      item.ops[0].target === row.field &&
      item.ops[0].value === expected &&
      refs.some(
        (r) =>
          r.source === (row.document ? "hall-memo" : "original") &&
          offeredSource.includes(r.quote) &&
          (row.field === "priceCents"
            ? moneyFor(r.quote, expected)
            : hasInteger(r.quote, expected)),
      );
    return {
      status: item.status,
      code: item.inference.code,
      mode: item.mode,
      ops: item.ops,
      refs,
      providerInputs: receipt,
      dispatches,
      proposed,
      correct,
      wrong: proposed && !correct,
    };
  } finally {
    store.close();
  }
}

const load = (path, file) => import(pathToFileURL(resolve(path, file)));
await withSources(async ({ identity, paths }) => {
  const engines = {};
  for (const arm of ["previous", "prior20", "prior201", "candidate"]) {
    const dir = paths[arm];
    const { PROMPT_REVISION } = await load(dir, "server/ai.ts");
    engines[arm] = {
      revision: PROMPT_REVISION,
      createApp: (await load(dir, "server/http.ts")).createApp,
      createLocalStore: (await load(dir, "server/local-store.ts"))
        .createLocalStore,
      createApi: (await load(dir, "tests/authority-client.ts")).createApi,
      citedMoney: (await load(dir, "packages/semantic-engine/quoted-usd.ts"))
        .citedMoney,
    };
  }
  assert.deepEqual(
    Object.values(engines).map((e) => e.revision),
    [
      identity.revisions.previous,
      "workshop-interpreter/20",
      "workshop-interpreter/20.1",
      identity.revisions.candidate,
    ],
  );
  const results = [];
  for (const c of cases)
    for (const offered of c.nominatedValues)
      for (const fixture of ["compact-without-passage", "literal-citation"]) {
        const arms = {};
        for (const [arm, engine] of Object.entries(engines))
          arms[arm] = await run(c, offered, fixture, engine);
        results.push({ id: c.id, offered, fixture, arms });
      }
  const counts = Object.fromEntries(
    Object.keys(engines).map((arm) => [
      arm,
      {
        exactActionable: results.filter((r) => r.arms[arm].correct).length,
        wrong: results.filter((r) => r.arms[arm].wrong).length,
        proposed: results.filter((r) => r.arms[arm].proposed).length,
        fixtureDispatches: results.reduce(
          (s, r) => s + r.arms[arm].dispatches,
          0,
        ),
      },
    ]),
  );
  const losing = {};
  for (const arm of ["previous", "prior20", "prior201"])
    losing[arm] = results
      .filter((r) => r.arms[arm].correct && !r.arms.candidate.correct)
      .map(({ id, offered, fixture }) => ({ id, offered, fixture }));
  const output = {
    condition:
      "Synthetic, disclosed, fixed provider replies through the real room API. No generated or hosted calls.",
    cases: cases.length,
    fixtureConditions: results.length,
    versions: Object.fromEntries(
      Object.entries(engines).map(([k, v]) => [k, v.revision]),
    ),
    counts,
    losing,
    eligible:
      counts.candidate.wrong === 0 &&
      !losing.previous.length &&
      !losing.prior201.length &&
      !losing.prior20.length,
    caseSha256: manifestSha256,
    results,
  };
  const name = new URL("results.json", import.meta.url);
  if (process.argv.includes("--write"))
    writeFileSync(name, JSON.stringify(output, null, 2) + "\n", { flag: "wx" });
  else assert.deepEqual(output, JSON.parse(readFileSync(name)));
  console.log(
    JSON.stringify({
      cases: output.cases,
      fixtureConditions: output.fixtureConditions,
      counts,
      losing,
      eligible: output.eligible,
    }),
  );
}, true);
