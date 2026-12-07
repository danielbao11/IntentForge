// Exercise the built Worker in an isolated workerd with no AI binding.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

const build = resolve(".wrangler/check");
const release = await readFile(resolve(build, "index.js"), "utf8");
const config = JSON.parse(await readFile("wrangler.jsonc", "utf8"));
// Use the emulator's adapter to preserve this isolated worker's SQLite fixture.
const options = convertV4MiniflareOptions({
  modulesRoot: build,
  modules: [
    {
      type: "ESModule",
      path: resolve(build, "fixture.mjs"),
      // This test-only subclass can inspect the catalog after the production alarm.
      contents: `
        import app, {Room} from "./release.mjs";
        export {Gate} from "./release.mjs";
        export default app;
        export class ObservedRoom extends Room {
          async fetch(request) {
            if (new URL(request.url).pathname === "/count-tables") {
              const row = this.ctx.storage.sql.exec("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('rooms','events','retries','meters','admissions')").one();
              return Response.json(row.n);
            }
            return super.fetch(request);
          }
        }`,
    },
    {
      type: "ESModule",
      path: resolve(build, "release.mjs"),
      contents: release,
    },
  ],
  compatibilityDate: config.compatibility_date,
  compatibilityFlags: config.compatibility_flags,
  durableObjects: {
    ROOMS: { className: "ObservedRoom", useSQLite: true },
    GATE: { className: "Gate", useSQLite: true },
  },
  host: "127.0.0.1",
  port: 0,
});
const mf = new Miniflare(options);
try {
  const url = await mf.ready;
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ["tests/server-worker-smoke.mjs"],
    {
      env: { ...process.env, WORKER_TEST_PORT: url.port },
      timeout: 45_000,
    },
  );
  process.stdout.write(stdout);
  const ns = await mf.getDurableObjectNamespace("ROOMS"),
    room = crypto.randomUUID();
  const stub = ns.get(ns.idFromName(room));
  const countTables = () =>
    stub.fetch("https://fixture/count-tables").then((r) => r.json());
  const getState = (token) =>
    stub.fetch("https://fixture/api/rooms/" + room + "/state", {
      headers: { Authorization: "Bearer " + token },
    });
  assert.equal(
    (await getState(randomBytes(32).toString("base64url"))).status,
    410,
  );
  assert.equal(
    await countTables(),
    0,
    "An unused room read must leave the catalog empty",
  );
  const response = await stub.fetch("https://authority.internal/init", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room, expires: Date.now() + 2000 }),
  });
  assert.equal(response.status, 201);
  const { token } = await response.json();
  assert.equal((await getState(token)).status, 200);
  assert.ok((await countTables()) > 0);
  const deadline = Date.now() + 15_000;
  while ((await countTables()) > 0 && Date.now() < deadline) await delay(150);
  assert.equal(
    await countTables(),
    0,
    "The room expiry alarm must remove its tables",
  );
  const expired = await getState(token);
  assert.equal(expired.status, 410);
  assert.equal((await expired.json()).error.code, "room_expired");
  assert.equal(
    await countTables(),
    0,
    "Reconnecting to an expired room must leave storage empty",
  );
  console.log(
    "Worker lifecycle passed. Unused room and expired room had zero application tables. Reconnect returned 410 room_expired.",
  );
} finally {
  await mf.dispose();
}
