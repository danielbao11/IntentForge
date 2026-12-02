// These are injected protocol responses. They measure the parser and failure
// boundary and consume zero provider quota. They cannot measure model accuracy.
import assert from "node:assert/strict";
import { interpret } from "../server/ai.ts";
import { createLocalStore } from "../server/local-store.ts";
import { reserveAttempt } from "../server/store.ts";
import { languageContext } from "./language.mjs";

export async function protocolChecks() {
  const ctx = languageContext(
    { id: "fixture", request: "Reserve 12 free seats." },
    "shared-brief",
  );
  const proposal = {
    kind: "proposal",
    interpretation: "Reserve 12 free seats.",
    ops: [{ op: "set", target: "freePlaces", value: 12 }],
    refs: [{ sourceId: "request", quote: "12 free seats" }],
  };
  const question = {
    kind: "clarification",
    question: "How many free places?",
    choices: ["Specify a number", "Keep the current allocation"],
  };
  const unsupported = {
    kind: "unsupported",
    reason: "This workshop does not send email.",
  };
  const badRef = {
    ...proposal,
    refs: [{ sourceId: "unavailable", quote: "12 free seats" }],
  };
  const cases = [
    ["typed-edit", [proposal], 1, "proposal"],
    ["clarification", [question], 1, "clarification"],
    ["unsupported", [unsupported], 1, "unsupported"],
    ["repair-invalid-reference", [badRef, proposal], 2, "proposal"],
    ["reject-invalid-reference", [badRef, badRef], 2, "invalid_model_output"],
    [
      "extra-authority-field",
      [
        { ...proposal, approved: true },
        { ...proposal, approved: true },
      ],
      2,
      "invalid_model_output",
    ],
    ["quota-denies-repair", [badRef, proposal], 1, "quota_exhausted"],
    ["timeout", ["timeout"], 1, "provider_error"],
  ];
  const results = [];
  for (const [id, replies, expectedAttempts, expectedOutcome] of cases) {
    const db = createLocalStore();
    let calls = 0;
    try {
      if (id === "quota-denies-repair")
        for (let used = 0; used < 3; used++)
          reserveAttempt(db, "room", "actor", 200);
      const p = {
        model: "injected-protocol-response",
        async reserve() {
          reserveAttempt(db, "room", "actor", 200);
        },
        async run() {
          const next = replies[calls++];
          if (next === "timeout") throw Error("Injected timeout");
          return { text: JSON.stringify(next) };
        },
      };
      const result = await interpret(p, "room", "actor", ctx);
      assert.equal(calls, expectedAttempts, id);
      assert.equal(result.output?.kind ?? result.code, expectedOutcome, id);
      assert.equal(result.attempts.length, calls, id);
      if (id === "timeout") {
        const attempts = db.rows(
          "SELECT count FROM meters WHERE k LIKE '%/attempts'",
        )[0].count;
        assert.equal(attempts, 1);
      }
      results.push({
        id,
        attempts: calls,
        outcome: result.output?.kind ?? result.code,
      });
    } finally {
      db.close();
    }
  }
  return results;
}
