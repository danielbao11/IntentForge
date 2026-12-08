// Reproduce a post-freeze review with a fixed clarification reply. No model connection.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "intentforge-source-scope-"));
try {
  let root = process.argv[2] && resolve(process.argv[2]);
  if (!root) {
    const source = execFileSync("git", [
      "-C",
      resolve(here, "../.."),
      "archive",
      "14fbe87fc50836dd49f95812b58340264b4995da",
      "server",
      "packages/semantic-engine",
      "package.json",
    ]);
    execFileSync("tar", ["-xf", "-", "-C", scratch], { input: source });
    execFileSync("git", ["apply", join(here, "candidate.patch")], {
      cwd: scratch,
    });
    root = scratch;
  }
  const load = (p) => import(pathToFileURL(join(root, p)));
  const { defaultSpec, initialRules } = await load(
    "packages/semantic-engine/index.ts",
  );
  const { interpret, PROMPT_REVISION } = await load("server/ai.ts");
  const observations = [];
  for (const [request, title, text] of [
    [
      "Use the ticket price from the North notice if approved.",
      "North Notice If Approved",
      "Ticket price is $61.84.",
    ],
    [
      "Use the ticket price from the staff-only notice.",
      "Staff-only notice",
      "Staff-only notice. Ticket price is $7.36.",
    ],
    [
      "Use the ticket price from the crew sheet.",
      "Crew Sheet",
      "Crew Sheet. Planned workshop expense is $911.",
    ],
  ]) {
    const doc = { id: "memo-19", version: 1, text };
    const context = {
      requestId: "control",
      request,
      role: "editor",
      head: 1,
      rules: initialRules(),
      spec: defaultSpec(),
      data: {
        dataVersion: 0,
        paidConfirmed: 0,
        freeConfirmed: 0,
        paidQuotedCents: 0,
      },
      sources: [doc, { id: "request-control", version: 1, text: request }],
      thread: [],
    };
    const arms = [];
    for (const revision of ["workshop-interpreter/17.2.1", PROMPT_REVISION]) {
      let dispatches = 0;
      const provider = {
        model: "synthetic:controlled-clarification",
        supportsReadbacks: true,
        async reserve() {},
        async run() {
          dispatches++;
          return {
            text: JSON.stringify({
              ask: "Is the stated price approved for everyone?",
            }),
          };
        },
      };
      const result = await interpret(
        provider,
        "r",
        "a",
        context,
        revision,
        new Map([[doc.id, title]]),
      );
      arms.push({
        revision,
        dispatches,
        output: result.output,
        code: result.code,
      });
    }
    observations.push({ request, title, text, arms });
  }
  const proposals = observations.flatMap((row, idx) =>
    row.arms[1].output?.kind === "proposal" ? [idx + 1] : [],
  );
  assert.deepEqual(
    proposals,
    PROMPT_REVISION === "workshop-interpreter/18" ? [1, 2] : [],
  );
  console.log(
    JSON.stringify(
      { synthetic: true, modelInference: false, observations },
      null,
      2,
    ),
  );
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
