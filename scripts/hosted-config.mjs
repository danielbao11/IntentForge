import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  frozenAllowanceDay,
  frozenBudgetPolicy,
  frozenCompletionElection,
} from "../worker/frozen-budget.ts";

export function hostedConfig(base, args, time = Date.now()) {
  const [phase, flag, ...extra] = args;
  const allowance = flag === "--frozen-allowance-utc-day=" + frozenAllowanceDay;
  const completion = flag === "--finish-frozen-study=" + frozenAllowanceDay;
  const activeDay = frozenBudgetPolicy(frozenAllowanceDay, time).elevatedUtcDay;
  if (
    !["storage", "verified-free-ai"].includes(phase) ||
    extra.length ||
    (flag !== undefined &&
      ((!allowance && !completion) ||
        phase !== "verified-free-ai" ||
        !activeDay))
  ) {
    throw Error(
      "Usage: node scripts/hosted-config.mjs storage|verified-free-ai [--frozen-allowance-utc-day=" +
        frozenAllowanceDay +
        " | --finish-frozen-study=" +
        frozenAllowanceDay +
        "] (dated allowance requires verified-free-ai on that UTC day)",
    );
  }
  const config = structuredClone(base);
  delete config.$schema;
  config.main = "../" + config.main.replace(/^\.\//, "");
  config.assets.directory =
    "../" + config.assets.directory.replace(/^\.\//, "");
  config.workers_dev = true;
  if (phase === "verified-free-ai") {
    config.ai = { binding: "AI" };
    config.vars = { VERIFIED_FREE_AI: "free-account-and-model-verified-v1" };
    if (allowance || completion)
      config.vars.FROZEN_EVAL_ALLOWANCE_UTC_DAY = frozenAllowanceDay;
    if (completion) config.vars.FROZEN_EVAL_ELECTION = frozenCompletionElection;
  }
  return config;
}

// Generate a local configuration. Deployment is a separate operator action.
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const root = resolve(import.meta.dirname, "..");
  const base = JSON.parse(
    await readFile(resolve(root, "wrangler.jsonc"), "utf8"),
  );
  try {
    const config = hostedConfig(base, process.argv.slice(2));
    const directory = resolve(root, ".wrangler");
    await mkdir(directory, { recursive: true });
    await writeFile(
      resolve(directory, "hosted-release.json"),
      JSON.stringify(config, null, 2) + "\n",
    );
    console.log(
      "Wrote .wrangler/hosted-release.json for the " +
        process.argv[2] +
        " phase.",
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
