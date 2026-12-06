// Independent model for numeric test families. Build a list of seats and tag
// each one, then sum seat quotes as BigInt. Do not import the engine or reducer.
export function inspectWithOracle(input) {
  const { spec, data, rules, proposals, decision } = input;
  const values = Object.fromEntries(
    ["capacity", "freePlaces", "priceCents", "expenseCents"].map((k) => [
      k,
      spec[k],
    ]),
  );
  const fieldIds = new Set(spec.fields.map((f) => f.id));
  const writes = new Set();
  const limits = {
    capacity: 10000,
    freePlaces: 10000,
    priceCents: 10000000,
    expenseCents: 100000000,
  };
  function validAllocation({ capacity, freePlaces }) {
    return (
      capacity >= 1 &&
      freePlaces <= capacity &&
      freePlaces >= data.freeConfirmed &&
      capacity - freePlaces >= data.paidConfirmed
    );
  }
  for (const p of proposals) {
    const alone = { capacity: spec.capacity, freePlaces: spec.freePlaces };
    if (p.baseHead !== input.head)
      return { outcome: "structural", balanceCents: null };
    for (const edit of p.ops) {
      const key =
        edit.op === "addField" ? "field." + edit.field.id : edit.target;
      if (writes.has(key)) return { outcome: "structural", balanceCents: null };
      writes.add(key);
      if (edit.op === "addField") {
        if (fieldIds.has(edit.field.id))
          return { outcome: "structural", balanceCents: null };
        fieldIds.add(edit.field.id);
      } else if (key !== "title") {
        if (
          !Object.hasOwn(limits, key) ||
          !Number.isInteger(edit.value) ||
          edit.value < 0 ||
          edit.value > limits[key]
        )
          return { outcome: "structural", balanceCents: null };
        values[key] = edit.value;
        if (key === "capacity" || key === "freePlaces") alone[key] = edit.value;
      }
    }
    if (!validAllocation(alone))
      return { outcome: "structural", balanceCents: null };
  }
  if (!validAllocation(values))
    return { outcome: "structural", balanceCents: null };
  if (
    decision &&
    (decision.valueCents !== values.priceCents ||
      decision.fromVersion !== rules.price.version ||
      decision.valueCents === rules.price.valueCents)
  )
    return { outcome: "structural", balanceCents: null };
  // Stored historic quotes arrive as an aggregate. Visit unoccupied seats
  // independently, assigning a price only to future paid seats.
  let ledger = BigInt(data.paidQuotedCents);
  let remainingPaid = 0;
  for (let seat = 0; seat < values.capacity; seat++) {
    if (
      seat < values.freePlaces ||
      seat < values.freePlaces + data.paidConfirmed
    )
      continue;
    ledger += BigInt(values.priceCents);
    remainingPaid++;
  }
  const balanceCents = Number(ledger - BigInt(values.expenseCents));
  const authorizedQuote = decision?.valueCents ?? rules.price.valueCents;
  return {
    outcome:
      balanceCents >= 0 && authorizedQuote === values.priceCents
        ? "accept"
        : "rule-failure",
    balanceCents,
    facts: {
      ...values,
      ...data,
      paidAllocation: remainingPaid + data.paidConfirmed,
      remainingPaid,
      revenueCents: Number(ledger),
      balanceCents,
    },
    checks: {
      [rules.budget.id]: {
        ok: balanceCents >= 0,
        comparison: [Number(ledger), ">=", values.expenseCents],
      },
      [rules.price.id]: {
        ok: authorizedQuote === values.priceCents,
        comparison: [values.priceCents, "=", authorizedQuote],
      },
    },
  };
}

export function oracle(input) {
  const { outcome, balanceCents } = inspectWithOracle(input);
  return { outcome, balanceCents };
}
