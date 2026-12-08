/** Inspect the prior chooser only on its strict full-literal misses. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const options = process.argv.slice(2);
const index = options.indexOf("--repo");
const repo = resolve(index < 0 ? join(here, "../..") : options[index + 1]);
const prior = JSON.parse(readFileSync(join(here, "legacy-price.json")));
const sha = data => createHash("sha256").update(data).digest("hex");
const readCorpus = (name, hash) => {
  const filename = "eval/interpreter-transfer-720/" + name + ".json";
  const bytes = execFileSync("git", ["-C",repo,"show",prior.corpusCommit + ":" + filename]);
  assert.equal(sha(bytes), hash);
  return new Map(JSON.parse(bytes).map(row => [row.id, row]));
};
const inputs = readCorpus("inputs", "6184b821d50f5164304fd72953fce3513d346186c226cdbf1cfb62efca66ceb6");
const gold = readCorpus("expected", "ac220d80086acda454fe13766e4734e43cb59558534e83b68b6072616b4e1b56");
const tmp = mkdtempSync(join(tmpdir(),"workshop-price-options-"));
try {
  const file = join(tmp,"chooser.tar");
  execFileSync("git", ["-C",repo,"archive","--format=tar","--output=" + file,prior.sourceCommit,"packages"]);
  execFileSync("tar", ["-xf",file,"-C",tmp]);
  const { humanPriceChoices } = await import(pathToFileURL(join(tmp,"packages/semantic-engine/human-price.ts")));
  const rows = prior.rows.filter(r => !r.pendingTypedDraft).map(r => {
    const item = inputs.get(r.id);
    const expected = gold.get(r.id);
    const text = r.source === "request" ? item.request : item.sources.find(s => s.id === r.source).text;
    const options = humanPriceChoices(text).filter(o => o.cents === expected.op.value);
    assert.ok(options.every(o => o.literal !== expected.evidence.terms[0]));
    return {id:r.id, expectedLiteral:expected.evidence.terms[0], expectedCents:expected.op.value,
      sameCentsOffers: options.map(({literal,quote}) => ({literal,quote}))};
  });
  const result = {sourceCommit:prior.sourceCommit,integrity:sha(readFileSync(join(here,"legacy-price.json"))),
    strictMisses:rows.length, offeredEquivalentCents:rows.filter(r => r.sameCentsOffers.length).length, rows};
  const fileName = join(here,"price-coverage.json");
  const content = JSON.stringify(result,null,2) + "\n";
  if(options.includes("--verify")) assert.equal(readFileSync(fileName,"utf8"),content);
  else writeFileSync(fileName,content,{flag:"wx"});
  console.log(result.strictMisses,result.offeredEquivalentCents);
} finally {
  rmSync(tmp, {recursive:true,force:true});
}
