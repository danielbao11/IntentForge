import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import {
  check,
  inspectStructure,
  canonical,
} from "../packages/semantic-engine/index.ts";

export function hash(value) {
  return createHash("sha256").update(canonical(value)).digest("hex");
}
export function makeHarness(mode) {
  // Each benchmark arm uses this identical serialization/persistence path.
  // This isolated in-memory fixture has no route, sessions, or model access.
  const db = new DatabaseSync(":memory:");
  db.exec(
    "CREATE TABLE room (id INTEGER PRIMARY KEY, head INTEGER, data TEXT, spec TEXT); CREATE TABLE events (seq INTEGER PRIMARY KEY, room INTEGER, value TEXT);",
  );
  const insert = db.prepare("INSERT INTO room VALUES (?,?,?,?)");
  const read = db.prepare("SELECT head,spec,data FROM room WHERE id=?");
  const write = db.prepare("UPDATE room SET head=head+1,spec=? WHERE id=?");
  const event = db.prepare("INSERT INTO events (room,value) VALUES (?,?)");
  let id = 0;
  return {
    execute(input, role = "owner", storedHead = input.head) {
      id++;
      insert.run(id, storedHead, canonical(input.data), canonical(input.spec));
      db.exec("BEGIN IMMEDIATE");
      try {
        const state = read.get(id);
        if (role !== "owner" || !state || state.head !== input.head)
          throw Error("Authority precondition failed.");
        const fresh = {
          ...input,
          spec: JSON.parse(state.spec),
          data: JSON.parse(state.data),
        };
        let spec;
        if (mode === "full") {
          const result = check(fresh);
          if (!result.ok) {
            db.exec("ROLLBACK");
            return {
              outcome: "rule-failure",
              balanceCents: result.witness.balanceCents,
              individual: result.individual.map((i) => i.balanceCents),
            };
          }
          spec = result.spec;
        } else if (mode === "structural") spec = inspectStructure(fresh);
        else throw Error("Unknown benchmark mode.");
        write.run(canonical(spec), id);
        event.run(id, hash(spec));
        db.exec("COMMIT");
        return { outcome: "accept" };
      } catch (error) {
        db.exec("ROLLBACK");
        if (
          error.name !== "InvalidCandidate" &&
          error.message !== "Authority precondition failed."
        )
          throw error;
        return { outcome: "structural", message: error.message };
      }
    },
    count() {
      return db.prepare("SELECT COUNT(*) AS n FROM events").get().n;
    },
    close() {
      db.close();
    },
  };
}
export function mulberry32(seed) {
  let n = seed >>> 0;
  return () => {
    n += 0x6d2b79f5;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function generated(seed, perSeed, reference) {
  const random = mulberry32(seed),
    integer = (min, max) => min + Math.floor(random() * (max - min + 1));
  const cases = [];
  for (let step = 0; step < perSeed; step++) {
    const input = structuredClone(reference);
    const capacity = integer(2, 120),
      freePlaces = integer(0, capacity),
      priceCents = integer(1, 9000),
      paidSlots = capacity - freePlaces;
    const paidConfirmed = integer(0, paidSlots),
      freeConfirmed = integer(0, freePlaces);
    const paidQuotedCents = Array.from({ length: paidConfirmed }, () =>
      integer(1, 10000),
    ).reduce((a, b) => a + b, 0);
    input.spec = {
      ...input.spec,
      capacity,
      freePlaces,
      priceCents,
      expenseCents: integer(
        0,
        paidQuotedCents + (paidSlots - paidConfirmed) * priceCents,
      ),
    };
    input.rules.price.valueCents = priceCents;
    input.data = {
      paidConfirmed,
      freeConfirmed,
      paidQuotedCents,
      dataVersion: paidConfirmed + freeConfirmed,
    };
    const f = integer(0, capacity),
      potential =
        paidQuotedCents +
        Math.max(0, capacity - f - paidConfirmed) * priceCents;
    input.proposals[0].ops = [{ op: "set", target: "freePlaces", value: f }];
    input.proposals[1].ops = [
      {
        op: "set",
        target: "expenseCents",
        value: Math.max(0, potential + integer(-5000, 5000)),
      },
    ];
    if (random() < 0.5) input.proposals.reverse();
    cases.push({ id: `seed-${seed}-${step + 1}`, input });
  }
  return cases;
}
