// Author-owned, bounded rule vocabulary. Objects are data; no code generation.
export type Facts = {
  revenueCents: number;
  expenseCents: number;
  priceCents: number;
  acceptedPriceCents: number;
};
type NumberExpr =
  | { field: keyof Facts }
  | { constant: number }
  | {
      arithmetic: "plus" | "minus" | "times";
      left: NumberExpr;
      right: NumberExpr;
    };
export type RuleExpr =
  | { compare: "gte" | "eq"; left: NumberExpr; right: NumberExpr }
  | { all: RuleExpr[] };
function numberValue(e: NumberExpr, f: Facts, depth: number): number {
  if (depth > 8) throw Error("Expression depth exceeded.");
  if ("constant" in e && Number.isSafeInteger(e.constant)) return e.constant;
  if ("field" in e && Object.hasOwn(f, e.field)) return f[e.field];
  if ("arithmetic" in e) {
    const a = numberValue(e.left, f, depth + 1),
      b = numberValue(e.right, f, depth + 1);
    let n: number;
    switch (e.arithmetic) {
      case "plus":
        n = a + b;
        break;
      case "minus":
        n = a - b;
        break;
      case "times":
        n = a * b;
        break;
      default:
        throw Error("Unknown arithmetic operator.");
    }
    if (Number.isSafeInteger(n)) return n;
  }
  throw Error("Invalid integer expression.");
}
export function satisfies(e: RuleExpr, f: Facts, depth = 0): boolean {
  if (depth > 8) throw Error("Rule depth exceeded.");
  if ("all" in e && e.all.length > 0 && e.all.length <= 8)
    return e.all.every((x) => satisfies(x, f, depth + 1));
  if ("compare" in e) {
    const a = numberValue(e.left, f, depth + 1),
      b = numberValue(e.right, f, depth + 1);
    if (e.compare === "gte") return a >= b;
    if (e.compare === "eq") return a === b;
  }
  throw Error("Unsupported rule expression.");
}
export const budgetExpression: RuleExpr = {
  compare: "gte",
  left: { field: "revenueCents" },
  right: { field: "expenseCents" },
};
export const priceExpression: RuleExpr = {
  compare: "eq",
  left: { field: "priceCents" },
  right: { field: "acceptedPriceCents" },
};
