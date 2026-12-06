"""Independently grade the published domain outputs and their real source evidence.

The JavaScript replay independently reconstructs the model inputs and decodes raw
responses. This standard-library check starts from the resulting domain objects.
"""

import argparse
import json
from collections import Counter
from pathlib import Path


STUDY = Path(__file__).resolve().parent


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def index_by_id(rows):
    result = {row["id"]: row for row in rows}
    assert len(result) == len(rows), "Duplicate case ID"
    return result


def exact_task(output, expected):
    if output is None or output["kind"] != expected["kind"]:
        return False
    if expected["kind"] != "proposal":
        return True
    if len(output["ops"]) != 1:
        return False
    op = output["ops"][0]
    if op.get("op") == "addField":
        field = op["field"]
        assert isinstance(field["id"], str) and field["id"], "Missing field ID"
        comparable = {key: value for key, value in field.items() if key != "id"}
        comparable["label"] = field["label"].strip()
        comparable["options"] = [opt.strip() for opt in field["options"]]
        op = {**op, "field": comparable}
    # JSON serialization also distinguishes true from 1 and false from 0.
    return json.dumps(op, sort_keys=True) == json.dumps(expected["op"], sort_keys=True)


def source_match(output, expected, case):
    evidence = expected.get("evidence")
    if evidence is None:
        return None
    request_id = "request-" + case["id"]
    source_id = evidence["sourceId"]
    if source_id == "request":
        source_id = request_id
    texts = {source["id"]: source["text"] for source in case["sources"]}
    texts[request_id] = case["request"]
    for ref in (output or {}).get("refs", []):
        if ref["sourceId"] != source_id or ref["quote"] not in texts[source_id]:
            continue
        quote = ref["quote"].casefold()
        if all(term.casefold() in quote for term in evidence["terms"]):
            return True
    return False


def pair_key(previous, candidate):
    if previous is None or candidate is None:
        return "incomplete"
    if previous and candidate:
        return "both"
    if previous:
        return "previousOnly"
    if candidate:
        return "candidateOnly"
    return "neither"


def audit(receipts, scores):
    corpus = index_by_id(read_json(STUDY / "inputs.json"))
    gold = index_by_id(read_json(STUDY / "expected.json"))
    assert list(gold) == list(corpus) == [r["id"] for r in scores["rows"]]
    totals = Counter()
    families = Counter()
    pairs = {k: [] for k in ("both", "previousOnly", "candidateOnly", "neither", "incomplete")}
    wrong_proposals = {"previous": [], "candidate": []}
    recorded = {}
    debits = []
    for receipt in receipts:
        key = receipt["id"], receipt["arm"]
        assert key not in recorded
        recorded[key] = receipt
        assert len(receipt["attempts"]) == len(receipt["physical"])
        for index, physical in enumerate(receipt["physical"], 1):
            assert index == physical["physicalIndex"]
            debits.append(physical["id"])

    assert debits == list(range(1, len(debits) + 1)), "Incomplete physical ledger"
    for row in scores["rows"]:
        case_id = row["id"]
        expected = gold[case_id]
        family = expected["family"]
        assert family == row["family"]
        exact = []
        for arm in ("previous", "candidate"):
            result = row[arm]
            if result["status"] != "assessed":
                exact.append(None)
                continue
            output = result["output"]
            source = recorded.get((case_id, arm))
            if source is not None:
                assert result["provenance"] == "live"
                assert output == source["output"]
            else:
                assert result["provenance"] == "same-response replay"
                other = "previous" if arm == "candidate" else "candidate"
                assert (case_id, other) in recorded
            matched = exact_task(output, expected)
            grounded = source_match(output, expected, corpus[case_id])
            assert result["exact"] == matched and result["correctSource"] == grounded
            assert result["valid"] == (output is not None)
            totals[arm, "exact"] += matched
            totals[arm, "sourceMatches"] += grounded is True
            totals[arm, "valid"] += output is not None
            totals[arm, "assessed"] += 1
            families[family, arm] += matched
            if output and output["kind"] == "proposal" and not matched:
                wrong_proposals[arm].append(case_id)
            exact.append(matched)
        pairs[pair_key(*exact)].append(case_id)

    assert scores["modelCalls"]["physical"] == len(debits)
    for arm in ("previous", "candidate"):
        for metric in ("exact", "sourceMatches", "valid", "assessed"):
            assert scores["arms"][arm][metric] == totals[arm, metric]
        assert scores["arms"][arm]["incorrectProposals"] == len(wrong_proposals[arm])
        for family in scores["families"]:
            assert scores["families"][family]["arms"][arm]["exact"] == families[family, arm]
    for key, ids in pairs.items():
        assert ids == scores["paired"][key]
    return {
        "physicalCalls": len(debits),
        "assessedPairs": len(corpus) - len(pairs["incomplete"]),
        "exactTasks": {arm: totals[arm, "exact"] for arm in ("previous", "candidate")},
        "matchCounts": {key: len(ids) for key, ids in pairs.items()},
        "incorrectProposalIds": wrong_proposals,
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--receipts", type=Path, default=STUDY / "results" / "receipts.ndjson")
    cli.add_argument("--scores", type=Path, default=STUDY / "results" / "scores.json")
    args = cli.parse_args()
    receipts = [json.loads(line) for line in args.receipts.read_text(encoding="utf-8").splitlines() if line]
    print(json.dumps(audit(receipts, read_json(args.scores)), indent=2))
