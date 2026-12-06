import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  canonical,
  check,
  digest,
  inspectStructure,
  plan,
  portable,
  summarize,
} from "./index.ts";

const manifest = JSON.parse(
  fs.readFileSync(
    new URL("../../eval/cases/consistency.json", import.meta.url),
  ),
);
const item = (id) =>
  structuredClone(manifest.cases.find((x) => x.id === id).input);
test("all frozen cases preserve cent totals and expected classes", () => {
  for (const c of manifest.cases) {
    const state = JSON.stringify(c.input);
    if (c.expected.outcome === "structural")
      assert.throws(() => check(c.input), { name: "InvalidCandidate" }, c.id);
    else {
      const actual = check(c.input);
      assert.equal(actual.ok, c.expected.outcome === "accept", c.id);
      assert.equal(actual.witness.balanceCents, c.expected.balanceCents, c.id);
    }
    assert.equal(JSON.stringify(c.input), state, c.id);
  }
});
test("published witness expressions are independent copies", () => {
  const input = item("flagship"),
    first = check(input),
    expected = structuredClone(first.witness.checks[0].expression);
  assert.throws(() => {
    first.witness.checks[0].expression.label = "Reviewer note";
  }, TypeError);
  assert.deepEqual(check(input).witness.checks[0].expression, expected);
  assert.throws(() => {
    first.candidate.spec.priceCents = 1;
  }, TypeError);
});
test("default alternatives are distinct achievable decisions with explicit values", () => {
  const options = check(item("flagship")).alternatives;
  assert.deepEqual(
    options.map((a) => [a.target, a.value, a.balanceCents]),
    [
      ["priceCents", 2700, 600],
      ["expenseCents", 70000, 0],
      ["freePlaces", 10, 0],
    ],
  );
});
test("spent seats cannot be repriced by the planner", () => {
  const input = item("four-older-quotes");
  input.data = summarize(
    [
      ...Array.from({ length: 4 }, () => ({
        ticketTier: "paid",
        status: "confirmed",
        quotedPriceCents: 2500,
      })),
      { ticketTier: "paid", status: "waitlisted", quotedPriceCents: 9000 },
      { ticketTier: "free", status: "confirmed", quotedPriceCents: 0 },
    ],
    6,
  );
  const review = check(input);
  assert.equal(review.witness.revenueCents, 74800);
  assert.equal(review.witness.balanceCents, -200);
  assert.equal(review.witness.paidConfirmed, 4);
  assert.equal(review.witness.freeConfirmed, 1);
  assert.equal(review.ok, false);
});
test("fully occupied paid allocation has no hypothetical new ticket revenue", () => {
  const input = item("flagship");
  input.data = {
    dataVersion: 28,
    paidConfirmed: 28,
    freeConfirmed: 0,
    paidQuotedCents: 2800,
  };
  const review = check(input);
  assert.equal(review.witness.revenueCents, 2800);
  assert.equal(
    review.alternatives.some((a) => a.target === "priceCents"),
    false,
  );
});
test("proposal ordering does not change candidate or evidence identity", async () => {
  const input = item("flagship"),
    first = check(input);
  input.proposals.reverse();
  const second = check(input);
  assert.equal(await digest(first.evidence), await digest(second.evidence));
  assert.equal(await digest(first.candidate), await digest(second.candidate));
});
test("source, rule, data and rationale mutations invalidate evidence", async () => {
  const old = item("price-replacement"),
    prior = check(old);
  for (const mutate of [
    (c) => {
      c.sourceVersions.brief++;
    },
    (c) => {
      c.rules.budget.version++;
    },
    (c) => {
      c.data.dataVersion++;
    },
    (c) => {
      c.decision.rationale = "Independently reviewed and superseded.";
    },
  ]) {
    const next = structuredClone(old);
    mutate(next);
    assert.notEqual(
      await digest(check(next).evidence),
      await digest(prior.evidence),
    );
  }
});
test("schema rejects extra operation fields, invalid IDs, malformed sources and nonfinite money", () => {
  for (const mutate of [
    (c) => {
      c.proposals[0].ops[0].approve = true;
    },
    (c) => {
      c.proposals[0].sourceIds = ["absent"];
    },
    (c) => {
      c.proposals[0].id = "constructor";
    },
    (c) => {
      c.spec.expenseCents = Infinity;
    },
    (c) => {
      c.proposals[0].ops[0].value = NaN;
    },
    (c) => {
      c.rules.budget.id = "unverified-preference";
    },
    (c) => {
      c.proposals[0].ops.push({ ...c.proposals[0].ops[0] });
    },
  ]) {
    const c = item("flagship");
    mutate(c);
    assert.throws(() => check(c), { name: "InvalidCandidate" });
  }
});
test("repeated, reserved and case-equivalent dropdown values fail structural validation", () => {
  for (const mutate of [
    (f) => {
      f.options = ["Yes", "yes "];
    },
    (f) => {
      f.id = "name";
    },
    (f) => {
      f.required = true;
    },
    (f) => {
      f.kind = "script";
    },
  ]) {
    const c = item("optional-select");
    mutate(c.proposals[0].ops[0].field);
    assert.throws(() => inspectStructure(c), { name: "InvalidCandidate" });
  }
});
test("free and waitlisted registrations contribute zero booked revenue", () => {
  const empty = {
    dataVersion: 0,
    paidConfirmed: 0,
    freeConfirmed: 0,
    paidQuotedCents: 0,
  };
  assert.deepEqual(summarize([], 0), empty);
  const data = summarize(
    [
      { status: "waitlisted", ticketTier: "paid", quotedPriceCents: 1200 },
      { status: "confirmed", ticketTier: "free", quotedPriceCents: 0 },
    ],
    2,
  );
  assert.equal(data.paidQuotedCents, 0);
  assert.equal(plan(item("flagship").spec, data).remainingPaid, 32);
});
test("export strips free text, internal IDs, irrelevant source versions and authority metadata", () => {
  const c = item("price-replacement");
  c.decision.rationale = "PRIVATE-rationale";
  c.spec.title = "PRIVATE-title";
  c.proposals[0].id = "PRIVATE-request";
  c.proposals[0].actor = "PRIVATE-actor";
  c.proposals[0].sourceIds = ["PRIVATE-source"];
  c.sourceVersions["PRIVATE-source"] = 3;
  c.sourceVersions["PRIVATE-unrelated"] = 1;
  const fixture = portable(c),
    serialized = JSON.stringify(fixture);
  assert.ok(!serialized.includes("PRIVATE"));
  assert.equal(check(fixture.input).witness.balanceCents, 600);
});
test("canonical form makes key order stable and refuses undefined", () => {
  assert.equal(canonical({ b: [3, 2], a: 0 }), canonical({ a: 0, b: [3, 2] }));
  for (const x of [undefined, NaN, Infinity, { a: undefined }, [, 1]])
    assert.throws(() => canonical(x));
});

test("redacting a multi-field change preserves the reviewed form order across ten fields", () => {
  const example = item("optional-select");
  function field(id, count) {
    return {
      id,
      kind: "select",
      label: id,
      required: false,
      options: Array.from({ length: count }, (_, i) => "Choice " + (i + 1)),
    };
  }
  example.spec.fields = Array.from({ length: 8 }, (_, i) =>
    field("former" + i, 2),
  );
  example.proposals[0].ops = [
    { op: "addField", field: field("experience", 3) },
    { op: "addField", field: field("timing", 4) },
  ];
  const widths = (spec) => spec.fields.map((f) => f.options.length);
  const original = widths(check(example).spec);
  const exported = portable(example);
  assert.deepEqual(original.slice(-2), [3, 4]);
  assert.deepEqual(widths(check(exported.input).spec), original);
  assert.deepEqual(widths(exported.expected.candidate.spec), original);
});

test("CLI verifies the source-version snapshot in new exports and replays historic v1 witnesses", (t) => {
  const dir = fs.mkdtempSync(join(tmpdir(), "intentforge-witness-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = (file) =>
    spawnSync(
      process.execPath,
      [fileURLToPath(new URL("../../eval/replay.mjs", import.meta.url)), file],
      { encoding: "utf8" },
    );
  for (const name of ["flagship", "different-numbers"]) {
    const old = fileURLToPath(
      new URL("../../eval/counterexamples/" + name + ".json", import.meta.url),
    );
    assert.equal(run(old).status, 0);
  }
  const fixture = portable(item("flagship"));
  const file = join(dir, "portable.json");
  fs.writeFileSync(file, JSON.stringify(fixture));
  assert.equal(run(file).status, 0);
  fixture.input.sourceVersions[fixture.input.rules.budget.sourceId]++;
  fs.writeFileSync(file, JSON.stringify(fixture));
  const changed = run(file);
  assert.notEqual(changed.status, 0);
  assert.match(changed.stderr, /source versions/i);
});

test("resolved and restored witness exports retain the original requests and replay their separate decision", (t) => {
  const dir = fs.mkdtempSync(join(tmpdir(), "intentforge-review-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pair = item("flagship");
  const resolution = {
    ...pair,
    resolution: { target: "expenseCents", value: 70000 },
  };
  const oldField = item("optional-select").proposals[0].ops[0].field;
  const current = {
    ...oldField,
    label: "Fictional private label",
    options: ["North", "South"],
  };
  const restored = {
    ...pair,
    head: 2,
    spec: { ...pair.spec, fields: [current] },
    proposals: [],
    restoration: {
      revision: 1,
      proposalId: "private-restore-request",
      sourceIds: [pair.rules.budget.sourceId],
      spec: {
        ...pair.spec,
        fields: [
          {
            ...current,
            label: "Earlier private label",
            options: ["South", "North"],
          },
        ],
      },
    },
  };
  for (const input of [resolution, restored]) {
    const result = check(input);
    const fixture = portable(input);
    assert.equal(fixture.format, "intentforge-counterexample/v3");
    assert.equal(fixture.expected.base.balanceCents, result.base.balanceCents);
    assert.equal(
      fixture.expected.witness.balanceCents,
      result.witness.balanceCents,
    );
    if (input === restored) {
      assert.deepEqual(result.witness.affectedFields, ["field." + current.id]);
      assert.deepEqual(fixture.expected.witness.affectedFields, [
        "field.question-01",
      ]);
      assert.deepEqual(fixture.expected.witness.proposalIds, ["restoration-1"]);
      assert.doesNotMatch(JSON.stringify(fixture), /private|North|South/);
    } else {
      assert.deepEqual(
        fixture.expected.individual.map((w) => w.balanceCents),
        [5000, 5000],
      );
      assert.equal(fixture.expected.witness.balanceCents, 0);
      assert.deepEqual(fixture.expected.candidate.resolution, input.resolution);
    }
    const file = join(dir, "case.json");
    fs.writeFileSync(file, JSON.stringify(fixture));
    const replay = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("../../eval/replay.mjs", import.meta.url)), file],
      { encoding: "utf8" },
    );
    assert.equal(replay.status, 0, replay.stderr);
  }
});

test("portable witnesses declare the checker contract their source pins require", () => {
  const legacy = item("flagship");
  assert.equal(portable(legacy).format, "intentforge-counterexample/v2");
  const original = check(legacy);
  assert.equal(original.witness.checkerVersion, "workshop/1.0.0");
  const resolved = check({
    ...legacy,
    resolution: { target: "expenseCents", value: 70000 },
  });
  assert.deepEqual(resolved.base, original.base);
  assert.deepEqual(resolved.individual, original.individual);
  assert.equal(resolved.witness.checkerVersion, "workshop/1.1.0");
  const pinned = structuredClone(legacy);
  pinned.rules.budget.sourceVersion =
    pinned.sourceVersions[pinned.rules.budget.sourceId];
  const fixture = portable(pinned);
  assert.equal(fixture.format, "intentforge-counterexample/v3");
  assert.equal(fixture.expected.witness.checkerVersion, "workshop/1.1.0");
  const replay = check(fixture.input);
  assert.deepEqual(replay.witness, fixture.expected.witness);
  assert.equal(replay.evidence.checkerVersion, replay.witness.checkerVersion);
});
