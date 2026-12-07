import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const historical = "eval/counterexamples/four-older-quotes.json";

function replay(...files) {
  const args = ["run", "--silent", "replay", "--", ...files];
  const npm = process.env.npm_execpath;
  const child = spawnSync(
    npm ? process.execPath : "npm",
    npm ? [npm, ...args] : args,
    { cwd: root, encoding: "utf8" },
  );
  if (child.error) throw child.error;
  return child;
}

test("the npm replay command verifies the requested witness and defaults to the flagship", () => {
  const example = replay();
  assert.equal(example.status, 0, example.stderr);
  assert.match(example.stdout, /Combined[^\n]*-\$50\.00/);
  const oldQuotes = replay(historical);
  assert.equal(oldQuotes.status, 0, oldQuotes.stderr);
  assert.match(oldQuotes.stdout, /Combined[^\n]*-\$2\.00/);
  assert.match(oldQuotes.stdout, /Verified intentforge-counterexample\/v2/);
});

test("a missing, altered or extra witness cannot produce a successful verification", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "intentforge-replay-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "downloaded witness.json");
  const missing = replay(path);
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /ENOENT/);

  const fixture = JSON.parse(readFileSync(join(root, historical), "utf8"));
  fixture.expected.witness.balanceCents = 600;
  writeFileSync(path, JSON.stringify(fixture));
  const altered = replay(path);
  assert.notEqual(altered.status, 0);
  assert.match(altered.stderr, /Replay disagrees with the fixture/);

  const extra = replay(historical, path);
  assert.notEqual(extra.status, 0);
  assert.match(extra.stderr, /Pass a single witness file/);
});
