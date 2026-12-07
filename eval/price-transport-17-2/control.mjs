import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { digest } from "../price-transfer-17/protocol.mjs";
import { decode } from "./score.mjs";
import { plan } from "./protocol.mjs";

const baselineRef = "4983104607e392649ee4c585e47e789132b0a498";
assert(process.argv[2], "Supply the clean, released 17.1 checkout.");
const cwd = resolve(process.argv[2]);
const git = (...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
assert.equal(git("rev-parse", "HEAD"), baselineRef);
assert.equal(git("status", "--porcelain"), "");
const released = (await import(pathToFileURL(join(cwd, "server/ai.ts"))))
  .interpret;
const historic = await plan(released);
assert.deepEqual(historic, await plan());
const receipts = readFileSync(
  new URL("./results/local-receipts.ndjson", import.meta.url),
  "utf8",
)
  .trim()
  .split("\n")
  .map(JSON.parse);
const checked = [];
for (const receipt of receipts) {
  const original = await decode(receipt, "previous", released);
  assert.deepEqual(await decode(receipt, "previous"), original, receipt.id);
  checked.push({ id: receipt.id, release: original });
}
console.log(
  JSON.stringify(
    {
      baselineRef,
      preflightMatches: historic.inputAudit.length,
      planDigest: digest(historic),
      decodedMatches: checked.length,
      decodedDigest: digest(checked),
      providerCalls: 0,
    },
    null,
    2,
  ),
);
