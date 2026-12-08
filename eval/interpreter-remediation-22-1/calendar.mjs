import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const runtime = process.argv[2] ?? process.cwd();
const load = (path) => import(pathToFileURL(resolve(runtime, path)));
const { createApp } = await load("server/http.ts");
const { createLocalStore } = await load("server/local-store.ts");
const { createApi } = await load("tests/authority-client.ts");
const examples = [
  {
    id: "part-of-year",
    request: "Set the standard ticket price to USD 37 in March.",
    timeLimited: true,
  },
  {
    id: "recurring-weekday",
    request: "Set the standard ticket price to USD 37 on Mondays.",
    timeLimited: true,
  },
  {
    id: "ceiling-expiry",
    request: "Set the overall workshop capacity to 53 through February.",
    timeLimited: true,
  },
  {
    id: "permanent-price",
    request: "Set the regular ticket price to USD 37 for future registrations.",
    timeLimited: false,
  },
  {
    id: "permanent-capacity",
    request: "Set the overall workshop capacity to 53 people.",
    timeLimited: false,
  },
];
const rows = [];
for (const version of ["18.1", "21.3", "22", "22.1"]) {
  const store = createLocalStore();
  try {
    let calls = 0;
    const api = createApi(
      createApp(store, {
        interpreterRevision: "workshop-interpreter/" + version,
        provider: {
          model: "fixed-scope-question",
          supportsReadbacks: true,
          async reserve() {},
          async run() {
            calls++;
            return {
              text: JSON.stringify({
                ask: "Which standing setting should apply to all future registrations?",
              }),
            };
          },
        },
      }),
    );
    const owner = (await api("/api/rooms", {})).body;
    const path = "/api/rooms/" + owner.roomId + "/";
    const before = (await api(path + "state", undefined, owner)).body;
    for (const item of examples) {
      const at = calls;
      const key = crypto.randomUUID(),
        body = {
          request: item.request,
          baseHead: 1,
          sourceIds: ["brief"],
          sourceVersions: { brief: 1 },
        };
      const received = await api(path + "interpret", body, owner, key);
      assert.equal(received.status, 200);
      assert.deepEqual(
        await api(path + "interpret", body, owner, key),
        received,
      );
      const state = (await api(path + "state", undefined, owner)).body;
      const p = state.proposals.find((p) => p.id === received.body.proposalId);
      assert.equal(state.head, before.head);
      assert.deepEqual(state.spec, before.spec);
      rows.push({
        ...item,
        version,
        status: p.status,
        mode: p.mode,
        ops: p.ops,
        fixedProviderReplies: calls - at,
      });
    }
  } finally {
    store.close();
  }
}
const expected = JSON.parse(
  readFileSync(new URL("./calendar.json", import.meta.url), "utf8"),
);
assert.deepEqual(rows, expected.rows);
for (const r of rows) console.log(r.version, r.id, r.status, r.mode);
