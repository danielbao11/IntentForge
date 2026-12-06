import assert from "node:assert/strict";
import {
  check,
  defaultSpec,
  initialRules,
  summarize,
} from "../packages/semantic-engine/index.ts";

// Enumerate seats with actual immutable quotes. Search the legal whole-dollar
// prices and free allocations without using the engine's threshold formulas.
function seatRevenue(capacity, free, booked, quote) {
  const seats = [...booked];
  while (seats.length < capacity - free) seats.push(quote);
  return seats.reduce((sum, n) => sum + n, 0);
}
let cases = 0,
  deficits = 0,
  resolutions = 0;
for (const capacity of [6, 12, 40]) {
  for (const free of [1, Math.floor(capacity / 3), capacity - 1]) {
    const paid = capacity - free;
    for (const occupied of new Set([0, 1, Math.floor(paid / 2), paid])) {
      const booked = Array.from(
        { length: occupied },
        (_, i) => [1950, 2100, 3125][i % 3],
      );
      for (const priceCents of [0, 1900, 2525, 2700]) {
        const revenue = seatRevenue(capacity, free, booked, priceCents);
        for (const offset of [-300, 0, 1, 50, 300, 2500]) {
          const expense = Math.max(0, revenue + offset);
          const spec = {
            ...defaultSpec(),
            capacity,
            freePlaces: free,
            priceCents,
          };
          const rules = initialRules();
          rules.price.valueCents = priceCents;
          const input = {
            spec,
            rules,
            head: 1,
            sourceVersions: { brief: 1 },
            data: summarize(
              booked.map((quotedPriceCents) => ({
                ticketTier: "paid",
                status: "confirmed",
                quotedPriceCents,
              })),
              occupied,
            ),
            proposals: [
              {
                id: "cost",
                baseHead: 1,
                sourceIds: ["brief"],
                ops: [{ op: "set", target: "expenseCents", value: expense }],
              },
            ],
          };
          const result = check(input);
          ++cases;
          assert.equal(result.witness.revenueCents, revenue);
          assert.equal(result.witness.balanceCents, revenue - expense);
          const expected = [];
          if (expense > revenue) {
            ++deficits;
            if (occupied < paid) {
              for (let q = 0; q <= expense + 100; q += 100) {
                if (seatRevenue(capacity, free, booked, q) >= expense) {
                  expected.push(["priceCents", q]);
                  break;
                }
              }
            }
            expected.push(["expenseCents", revenue]);
            for (let f = free - 1; f >= 0; f--) {
              if (seatRevenue(capacity, f, booked, priceCents) >= expense) {
                expected.push(["freePlaces", f]);
                break;
              }
            }
          }
          assert.deepEqual(
            result.alternatives.map((a) => [a.target, a.value]),
            expected,
          );
          for (const alternative of result.alternatives) {
            const resolution = {
              target: alternative.target,
              value: alternative.value,
            };
            const resolved = check({
              ...input,
              resolution,
              ...(alternative.target === "priceCents"
                ? {
                    decision: {
                      ruleId: "ticket-price",
                      fromVersion: 1,
                      valueCents: alternative.value,
                      rationale: "Keep the full paid workshop funded.",
                    },
                  }
                : {}),
            });
            assert.equal(resolved.ok, true);
            assert.equal(
              resolved.witness.balanceCents,
              alternative.balanceCents,
            );
            assert.deepEqual(resolved.individual, result.individual);
            resolutions++;
          }
        }
      }
    }
  }
}
const result = { cases, deficits, resolutions, providerCalls: 0 };
console.log(JSON.stringify(result, null, 2));
