import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  frozenAllowanceDay,
  frozenBudgetPolicy,
} from "../worker/frozen-budget.ts";

const root = resolve(import.meta.dirname, "..");
const [phase, allowanceFlag, ...extra] = process.argv.slice(2);
const electFrozenAllowance =
  allowanceFlag === "--frozen-allowance-utc-day=" + frozenAllowanceDay;
if (
  !["storage", "verified-free-ai"].includes(phase) ||
  extra.length ||
  (allowanceFlag !== undefined &&
    (!electFrozenAllowance ||
      phase !== "verified-free-ai" ||
      !frozenBudgetPolicy(frozenAllowanceDay).elevatedUtcDay))
) {
  console.error(
    "Usage: node scripts/hosted-config.mjs storage|verified-free-ai [--frozen-allowance-utc-day=" +
      frozenAllowanceDay +
      "] (dated allowance requires verified-free-ai on that UTC day)",
  );
  process.exit(2);
}

// Generate from the same routing, asset and SQLite definitions used locally.
// This command writes a file only. Deployment is a separate operator action.
const config = JSON.parse(
  await readFile(resolve(root, "wrangler.jsonc"), "utf8"),
);
delete config.$schema;
config.main = "../" + config.main.replace(/^\.\//, "");
config.assets.directory = "../" + config.assets.directory.replace(/^\.\//, "");
config.workers_dev = true;
if (phase === "verified-free-ai") {
  config.ai = { binding: "AI" };
  config.vars = { VERIFIED_FREE_AI: "free-account-and-model-verified-v1" };
  if (electFrozenAllowance)
    config.vars.FROZEN_EVAL_ALLOWANCE_UTC_DAY = frozenAllowanceDay;
}

const directory = resolve(root, ".wrangler");
await mkdir(directory, { recursive: true });
await writeFile(
  resolve(directory, "hosted-release.json"),
  JSON.stringify(config, null, 2) + "\n",
);
console.log("Wrote .wrangler/hosted-release.json for the " + phase + " phase.");
