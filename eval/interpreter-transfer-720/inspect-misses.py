"""Describe the last saved provider reply for each missed, actionable request."""
import argparse
from collections import Counter
import hashlib
import runpy
import json
from pathlib import Path
import re


HERE = Path(__file__).resolve().parent
# Use the same matcher as the pricing-only trace so cent and unit conventions agree.
matches_price = runpy.run_path(str(HERE / "price-diagnosis.py"))["matches_price"]


def inspect_price(reply, call, case_id, gold):
    edits = reply.get("edits")
    matches = [edit for edit in edits if matches_price(edit, gold["op"]["value"])] if isinstance(edits, list) else []
    if not matches:
        return "no matching compact ticket price"
    if len(edits) != 1 or set(reply) != {"edits"}:
        return "matching price alongside other output"
    edit = matches[0]
    if len(edit) <= 2:
        return "matching price without a citation"
    context = json.loads(call["body"]["messages"][1]["content"])
    pointer = edit[2]
    cited = context.get("passages", {}).get(pointer) if isinstance(pointer, str) else None
    if not isinstance(cited, list) or len(cited) < 3:
        return "matching price with an unrecognized passage"
    wanted = gold["evidence"]["sourceId"]
    if cited[0] != ("request-" + case_id if wanted == "request" else wanted):
        return "matching price citing a different source"
    # Match the complete annotated literal, including its unit. Quoting it
    # still does not establish that a contributor intended this amount.
    for term in gold["evidence"]["terms"]:
        if re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w|[,.]\d)", cited[2]):
            return "matching price citing an authorized passage containing its literal"
    return "matching price citing another passage in the authorized source"


def inspect(root):
    def read(name):
        return json.loads((root / name).read_bytes())

    def rows(name):
        return [json.loads(line) for line in (root / name).read_bytes().splitlines() if line]

    pinned = {**read("manifest.json")["hashes"], **read("result-hashes.json")}
    for name in ("expected.json", "physical-responses.ndjson", "outcomes.ndjson", "score.json"):
        assert hashlib.sha256((root / name).read_bytes()).hexdigest() == pinned[name], name
    gold = {item["id"]: item for item in read("expected.json") if item["kind"] == "proposal"}
    score = read("score.json")
    grades = {item["id"]: item for item in score["caseGrades"]}
    physical = {row["id"]: row for row in rows("physical-responses.ndjson")}
    misses, price_rows = [], []
    by_result, by_reply, by_price, by_family = Counter(), Counter(), Counter(), Counter()
    for row in rows("outcomes.ndjson"):
        case_id = row["id"]
        if row["arm"] != "candidate" or case_id not in gold or grades[case_id]["candidate"] == "exact":
            continue
        answer, result = gold[case_id], row["result"]
        final = result.get("code") or (result.get("output") or {}).get("kind") or "no typed result"
        refs = row["dispatches"]
        call = None
        reply = {}
        shape = "no model call"
        if refs:
            last = refs[-1]
            call = physical[last["physical"]]
            assert (call["caseId"], call["bodyHash"]) == (case_id, last["inputHash"])
            try:
                reply = json.loads(call["raw"]["choices"][0]["message"]["content"])
            except (ValueError, TypeError):
                reply = None
            shape = " + ".join(sorted(reply)) if isinstance(reply, dict) and reply else "invalid envelope"
        by_result[final] += 1
        by_reply[shape] += 1
        by_family[answer["family"]] += 1
        misses.append({"id": case_id, "family": answer["family"], "result": final, "nativeEnvelope": shape,
                       "reason": result.get("reason"), "physicalId": call["id"] if call else None})
        if answer.get("op", {}).get("target") == "priceCents":
            label = inspect_price(reply, call, case_id, answer) if call and isinstance(reply, dict) else shape
            by_price[label] += 1
            price_rows.append({"id": case_id, "expectedCents": answer["op"]["value"], "observation": label})
    totals = score["totals"]["candidate"]
    assert len(misses) == len(gold) - totals["actionableExact"]
    assert len(price_rows) == sum(by_price.values())
    return {"validRequests": len(gold), "missed": len(misses), "finalResponseOnMiss": by_result,
            "nativeEnvelopeOnMiss": by_reply, "missesByFamily": by_family, "missedPriceRequests": len(price_rows),
            "nativePriceOnMiss": by_price, "cases": misses, "priceCases": price_rows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--study", type=Path, default=HERE)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    diagnosis = inspect(args.study)
    if args.verify:
        assert diagnosis == json.loads((args.study / "misses.json").read_bytes())
        print(f"Verified {diagnosis['missed']} missed valid requests against the archived outcomes and native responses.")
    else:
        print(json.dumps(diagnosis, ensure_ascii=False, sort_keys=True, indent=2))
