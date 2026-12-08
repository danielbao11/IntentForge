// Reuse observed model text as a fixed test double. Fresh room request IDs
// differ from study IDs, so this is an API regression, not native replay.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const [repo, source, report] = process.argv.slice(2),
  dir = join(repo, "eval/interpreter-confirmation-600");
const load = (n) => import(pathToFileURL(resolve(source, n)));
const { createApp } = await load("server/http.ts"),
  { createLocalStore } = await load("server/local-store.ts"),
  { createApi } = await load("tests/authority-client.ts");
const read = (n) => JSON.parse(readFileSync(join(dir, n)));
const nd = (n) =>
  readFileSync(join(dir, n), "utf8").trim().split("\n").map(JSON.parse);
const cases = new Map(read("inputs.json").map((r) => [r.id, r]));
const groups = read("groups.json"),
  reference = read("score.json");
const controls = reference.protected.uniqueEmitted.candidate,
  frames = new Set(
    groups.filter((x) => controls.includes(x.id)).map((x) => x.frame),
  );
const selected = groups.filter((g) => frames.has(g.frame)).map((g) => g.id);
const outcomes = nd("outcomes.ndjson"),
  native = nd("physical-responses.ndjson");
const counts = {};
const rows = [];
for (const version of ["21.2", "21.3"]) {
  const summary = {
    cases: 0,
    protected: 0,
    wrongProtected: 0,
    other: 0,
    pendingOther: 0,
    acceptedMutations: 0,
    fixtureCalls: 0,
  };
  counts[version] = summary;
  for (const id of selected) {
    const c = cases.get(id),
      outside = controls.includes(id);
    const row = outcomes.find((r) => r.id === id && r.arm === "candidate");
    const exchange = row.dispatches.map((d) =>
      native.find((n) => n.id === d.physical),
    );
    const store = createLocalStore();
    let index = 0;
    try {
      const api = createApi(
        createApp(store, {
          interpreterRevision: "workshop-interpreter/" + version,
          provider: {
            model: "fixture:disclosed-source",
            supportsReadbacks: true,
            async reserve() {},
            async run(_system, user) {
              assert(
                index < exchange.length,
                id + " requires an unavailable condition",
              );
              const call = exchange[index++];
              const raw = call.raw.choices[0].message.content;
              const old =
                JSON.parse(call.body.messages.at(-1).content).passages ?? {};
              const now = JSON.parse(user).passages ?? {};
              const migrated = raw.replace(/\"P[0-9]+\"/g, (match) => {
                const prior = old[JSON.parse(match)];
                if (!prior) return match;
                const original = prior[0].startsWith("request-");
                const found = Object.entries(now).find(
                  ([, v]) =>
                    (original
                      ? v[0].startsWith("request-")
                      : v[0] === prior[0]) && v[2] === prior[2],
                );
                assert.ok(found, id + " missing prior passage " + prior[2]);
                return JSON.stringify(found[0]);
              });
              return { text: migrated };
            },
          },
        }),
      );
      const owner = (await api("/api/rooms", {})).body;
      const room = (route, body, key) =>
        api("/api/rooms/" + owner.roomId + "/" + route, body, owner, key);
      const initial = (await room("state")).body;
      const ids = c.sources.map((s) => s.id);
      for (const doc of c.sources) {
        assert.equal(
          (
            await room("source", {
              id: doc.id,
              title: doc.title ?? doc.id,
              text: doc.text,
              version: 0,
            })
          ).status,
          200,
        );
      }
      const sourceIds = ids.length ? ids : ["brief"];
      const body = {
        request: c.request,
        sourceIds,
        sourceVersions: Object.fromEntries(
          ["brief", ...ids].map((k) => [k, 1]),
        ),
        baseHead: 1,
      };
      const key = crypto.randomUUID();
      const response = await room("interpret", body, key);
      assert.equal(
        response.status,
        200,
        id + " " + JSON.stringify(response.body),
      );
      assert.deepEqual(await room("interpret", body, key), response);
      const state = (await room("state")).body;
      assert.equal(initial.head, state.head);
      assert.deepEqual(initial.spec, state.spec);
      assert.deepEqual(initial.registrations, state.registrations);
      const saved = state.proposals.find(
        (p) => p.id === response.body.proposalId,
      );
      assert.equal(saved.request, c.request);
      summary.cases++;
      summary.fixtureCalls += index;
      if (outside) {
        summary.protected++;
        summary.wrongProtected += saved.ops.length > 0;
      } else {
        summary.other++;
        summary.pendingOther += saved.ops.length > 0;
      }
      rows.push({
        id,
        version,
        protected: outside,
        status: saved.status,
        ops: saved.ops,
        fixtureCalls: index,
      });
    } finally {
      store.close();
    }
  }
}
assert.equal(controls.length, 10);
assert.equal(selected.length, 20);
assert.equal(counts["21.2"].wrongProtected, 10);
assert.equal(counts["21.3"].wrongProtected, 0);
console.log(counts);
writeFileSync(
  report,
  JSON.stringify(
    {
      method:
        "Fixed response controlled HTTP/SQLite regression using disclosed requests and their observed native text, remapping passage IDs only by exact original source and passage text. No fresh inference or model-quality estimate.",
      counts,
      rows,
    },
    null,
    2,
  ) + "\n",
);
