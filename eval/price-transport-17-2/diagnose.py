"""Count first-edit representation and application outcomes by frozen family."""
from collections import Counter
import json
from pathlib import Path

here = Path(__file__).resolve().parent
labels = {r["id"]: r for r in json.loads((here / "expected.json").read_text())}
scores = json.loads((here / "results/local-scores.json").read_text())
receipts = {r["id"]: r for r in map(json.loads, (here / "results/local-receipts.ndjson").read_text().splitlines())}
by_family = {}
for case in scores["rows"]:
    case_id = case["id"]
    label = labels[case_id]
    counts = by_family.setdefault(case["family"], Counter())
    counts["scheduled"] += 1
    outcome = case["candidate"]
    counts[outcome["code"] or outcome["observedKind"]] += 1
    attempts = receipts[case_id]["physical"]
    if label["kind"] != "proposal" or not attempts:
        continue
    response = json.loads(attempts[0]["rawText"])
    edits = response.get("edits")
    first = edits[0] if isinstance(edits, list) and edits and isinstance(edits[0], list) else []
    if len(first) > 1 and type(first[1]) is int and first[1] == label["op"]["value"]:
        counts["firstIntegerMatchesCents"] += 1
        counts["matchingIntegerWithThirdElement" if len(first) > 2 else "matchingIntegerMissingThirdElement"] += 1
print(json.dumps(by_family, indent=2))
