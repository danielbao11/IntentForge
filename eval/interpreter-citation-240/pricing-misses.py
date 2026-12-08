"""Describe archived pricing misses after scoring. This script does not modify the release gate."""
from collections import Counter
from decimal import Decimal
import json
import re

from grade import classify, read, rows


def matches_price(edit, cents):
    if not isinstance(edit, list) or len(edit) < 2:
        return False
    field, amount = edit[:2]
    if field == "priceCents" and str(amount) == str(cents):
        return True
    if field not in ("price", "priceCents") or not isinstance(amount, str):
        return False
    literal = re.fullmatch(r"(?:\$\s*|USD\s*)(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*(?:USD|dollars?)", amount.strip(), re.I)
    return bool(literal and Decimal(literal[1] or literal[2]) * 100 == cents)


def describe():
    inputs = {r["id"]: r for r in read("inputs.json")}
    prices = {r["id"]: r for r in read("expected.json")
              if r.get("op", {}).get("target") == "priceCents"}
    calls = {r["id"]: r for r in rows("physical-responses.ndjson")}
    summary = {arm: Counter() for arm in ("previous", "candidate")}
    classified = []
    for row in rows("outcomes.ndjson"):
        key = row["id"]
        if key not in prices:
            continue
        gold, case = prices[key], inputs[key]
        metrics = summary[row["arm"]]
        metrics["validPriceRequests"] += 1
        result = row["result"]
        if classify(result.get("output") or {}, gold, case) == "exact":
            metrics["exact"] += 1
            continue
        category = "no physical model reply"
        if row["dispatches"]:
            # Describe the final attempt only. The original observed outcome remains authoritative.
            dispatch = row["dispatches"][-1]
            call = calls[dispatch["physical"]]
            assert call["caseId"] == key and call["bodyHash"] == dispatch["inputHash"]
            try:
                native = json.loads(call["raw"]["choices"][0]["message"]["content"])
            except (KeyError, ValueError, TypeError, IndexError):
                native = None
            edits = native.get("edits") if isinstance(native, dict) else None
            matches = [edit for edit in edits if matches_price(edit, gold["op"]["value"])] if isinstance(edits, list) else []
            if not matches:
                category = "no matching price in compact edits"
            elif len(edits) > 1 or set(native) != {"edits"}:
                category = "matching price alongside other output"
            elif len(matches[0]) == 2:
                category = "single matching price with no citation slot"
            else:
                category = "single matching price with a third slot"
        metrics[category] += 1
        classified.append({"caseId": key, "arm": row["arm"], "category": category,
                           "extraSourceDocuments": len(case["sources"]),
                           "finalResult": (result.get("output") or {}).get("kind") or result.get("code")})
    return {"method": "Post hoc descriptive analysis of the final recorded attempt on valid pricing requests. "
                      "A matching field and amount alone cannot establish intent or source authority. "
                      "Other output envelopes and spelled-out numbers fall outside this classification.",
            "summary": summary, "misses": classified}


if __name__ == "__main__":
    print(json.dumps(describe(), indent=2, sort_keys=True))
