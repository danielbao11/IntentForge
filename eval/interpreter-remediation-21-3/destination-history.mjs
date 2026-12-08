import { readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
const [repo, source, report] = process.argv.slice(2);
const { reviewProposalDestination } = await import(
  pathToFileURL(resolve(source, "server/proposal-destination.ts"))
);
const output = {};
for (const name of [
  "interpreter-holdout-160",
  "interpreter-confirmation-200",
  "interpreter-citation-240",
  "interpreter-resolution-300",
  "interpreter-resolution-360",
  "interpreter-resolution-420",
  "interpreter-resolution-480",
  "interpreter-confirmation-600",
]) {
  const dir = join(repo, "eval", name);
  const read = (n) => JSON.parse(readFileSync(join(dir, n)));
  const inp = new Map(read("inputs.json").map((x) => [x.id, x.request]));
  const s = read("score.json");
  const grades = new Map(s.caseGrades.map((r) => [r.id, r]));
  const found = {
    total: 0,
    priorProposals: 0,
    originallyExactSuppressed: [],
    previousWrongSuppressed: [],
  };
  output[name] = found;
  const path = join(dir, "outcomes.ndjson");
  for (const row of readFileSync(path, "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse)) {
    found.total++;
    const o = row.result.output;
    if (o?.kind !== "proposal") continue;
    found.priorProposals++;
    const n = reviewProposalDestination(inp.get(row.id), o);
    if (n !== o) {
      const yes = grades.get(row.id)?.[row.arm] === "exact";
      found[yes ? "originallyExactSuppressed" : "previousWrongSuppressed"].push(
        [row.arm, row.id],
      );
    }
  }
}
writeFileSync(report, JSON.stringify(output, null, 2) + "\n");
for (const [name, x] of Object.entries(output))
  console.log(
    name,
    x.total,
    x.priorProposals,
    x.originallyExactSuppressed.length,
    x.previousWrongSuppressed.length,
  );
