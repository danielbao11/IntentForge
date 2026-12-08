// Replay the question's previous price-label policy independently of the human editor.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const option = (key, fallback) =>
  process.argv.includes(key)
    ? process.argv[process.argv.indexOf(key) + 1]
    : fallback;
const repo = resolve(option("--repo", join(here, "../.."))),
  evidence = resolve(option("--evidence-repo", repo));
const old = JSON.parse(
    readFileSync(join(evidence, "eval/interpreter-transfer-840/identity.json")),
  ).candidateTree,
  current = option("--runtime", "HEAD");
const inputs = readFileSync(
  join(evidence, "eval/interpreter-transfer-840/inputs.json"),
);
assert.equal(
  createHash("sha256").update(inputs).digest("hex"),
  "5ae76a9568e0a8c17a5e83f804a9de32bf0ff9b2d5136ef0017434706c1bb713",
);
const cases = JSON.parse(inputs);
const docs = new Set(
  cases.flatMap((c) => [c.request, ...c.sources.map((s) => s.text)]),
);
const temp = mkdtempSync(join(tmpdir(), "workshop-label-history-"));
try {
  const harness = join(evidence, "eval/price-choice-recovery/authority.mjs");
  const { extractRuntime } = await import(pathToFileURL(harness));
  async function load(ref, folder) {
    const target = join(temp, folder);
    extractRuntime(repo, ref, target);
    const price = await import(
      pathToFileURL(join(target, "packages/semantic-engine/human-price.ts"))
    );
    const questions = await import(
      pathToFileURL(join(target, "server/cited-price-question.ts"))
    );
    return {
      choices: price.humanPriceChoices,
      ask: questions.citedPriceQuestion,
    };
  }
  const earlier = await load(old, "before"),
    now = await load(current, "after");
  let nominations = 0;
  for (const text of docs) {
    const occurrences = earlier.choices(text);
    assert.deepEqual(
      now.choices(text, { policy: "interpreter-22.2" }),
      occurrences,
    );
    for (const { cents, quote } of occurrences) {
      const raw = { edits: [["priceCents", cents, "P1"]] },
        sources = [{ id: "memo", text }],
        spans = { P1: { sourceId: "memo", quote } };
      assert.deepEqual(
        now.ask(raw, spans, sources),
        earlier.ask(raw, spans, sources),
      );
      nominations++;
    }
  }
  const result = {
    sourceTree: old,
    scope:
      "Every unique source text in the disclosed 840; identical complete chooser enumeration for the frozen automatic policy and identical questions for each synthetically nominated historical amount/passage.",
    cases: cases.length,
    distinctTexts: docs.size,
    priceNominations: nominations,
    differences: 0,
    hostedCalls: 0,
  };
  const json = JSON.stringify(result, null, 2) + "\n";
  const output = option("--output", join(here, "historical.json"));
  if (process.argv.includes("--verify"))
    assert.equal(readFileSync(output, "utf8"), json);
  else writeFileSync(output, json, { flag: "wx" });
  console.log(json);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
