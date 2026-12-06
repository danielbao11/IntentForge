// Construct inputs and expected balances before either benchmark arm runs.
// All units are integer cents, including quotes issued at prior ticket prices.
export function gridCases(grid) {
  const cases = [];
  for (const capacity of grid.capacity)
    for (const price of grid.priceCents)
      for (const quotes of grid.historicQuotesCents)
        for (const field of grid.seatEdit)
          for (const level of grid.expenseIncreases) {
            const free = grid.freePlaces;
            const ledger = quotes.slice();
            while (ledger.length < capacity - free) ledger.push(price);
            const revenue = ledger.reduce((total, quote) => total + quote, 0);
            const margin = grid.baseSurplusTickets * price;
            const lost = grid.paidSeatsRemoved * price;
            const threshold = margin - lost;
            const increase = {
              "one-cent-below": threshold - 1,
              "break-even": threshold,
              "one-cent-above": threshold + 1,
              "two-tickets": 2 * price,
              "invalid-alone": margin + 1,
            }[level];
            const expense = revenue - margin;
            const entered = (id, target, value) => ({
              id,
              baseHead: 1,
              sourceIds: [id],
              ops: [{ op: "set", target, value }],
            });
            const value =
              field === "capacity"
                ? capacity - grid.paidSeatsRemoved
                : free + grid.paidSeatsRemoved;
            const id = [
              "grid",
              capacity,
              price,
              quotes.length,
              field,
              level,
            ].join("-");
            cases.push({
              id,
              input: {
                head: 1,
                spec: {
                  schemaVersion: 1,
                  title: "Workshop registration",
                  capacity,
                  freePlaces: free,
                  priceCents: price,
                  expenseCents: expense,
                  fields: [],
                },
                rules: {
                  budget: {
                    id: "budget-coverage",
                    version: 1,
                    sourceId: "brief",
                    sourceVersion: 1,
                  },
                  price: {
                    id: "ticket-price",
                    version: 1,
                    sourceId: "brief",
                    sourceVersion: 1,
                    valueCents: price,
                  },
                },
                sourceVersions: { brief: 1, access: 1, cost: 1 },
                data: {
                  paidConfirmed: quotes.length,
                  freeConfirmed: 0,
                  paidQuotedCents: quotes.reduce((a, b) => a + b, 0),
                  dataVersion: quotes.length,
                },
                proposals: [
                  entered("access", field, value),
                  entered("cost", "expenseCents", expense + increase),
                ],
              },
              expected: {
                base: margin,
                individual: [margin - lost, margin - increase],
                balanceCents: margin - lost - increase,
                outcome:
                  margin - lost - increase < 0 ? "rule-failure" : "accept",
              },
            });
          }
  return cases;
}
