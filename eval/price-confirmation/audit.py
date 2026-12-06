"""Independently grade the published domain outputs and their real source evidence.

The JavaScript replay independently reconstructs the model inputs and decodes raw
responses. This standard-library check starts from the resulting domain objects.
"""

import argparse
import json
import runpy
from collections import Counter
from pathlib import Path

STUDY = Path(__file__).resolve().parent
# The gold schema and complete-dollar citation contract are the same as in
# the first price experiment. Reuse that independent Python implementation.
checks = runpy.run_path(str(STUDY.parent / "pricing" / "audit.py"))
read_json, index_by_id = checks["read_json"], checks["index_by_id"]
exact_task, source_match, pair_key = checks["exact_task"], checks["source_match"], checks["pair_key"]
ARMS = ("previous", "candidate", "intermediate")


def audit(receipts, scores):
    corpus = index_by_id(read_json(STUDY / "inputs.json"))
    gold = index_by_id(read_json(STUDY / "expected.json"))
    assert list(gold) == list(corpus) == [r["id"] for r in scores["rows"]]
    totals = Counter()
    families = Counter()
    pairs = {k: [] for k in ("both", "previousOnly", "candidateOnly", "neither", "incomplete")}
    wrong_proposals = {arm: [] for arm in ARMS}
    side_pairs = {key: [] for key in pairs}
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
        exact = {}
        for arm in ARMS:
            result = row[arm]
            if result["status"] != "assessed":
                exact[arm] = None
                continue
            output = result["output"]
            source = recorded.get((case_id, arm))
            if source is not None:
                assert result["provenance"] == "live"
                assert output == source["output"]
            else:
                assert result["provenance"] == "same-response replay"
                assert (case_id, "previous") in recorded or (case_id, "candidate") in recorded
                if scores["comparisonMode"] != "matched":
                    assert arm == "intermediate" and (case_id, "previous") in recorded
            matched = exact_task(output, expected)
            grounded = source_match(output, expected, corpus[case_id])
            assert result["exact"] == matched and result["correctSource"] == grounded
            assert result["valid"] == (output is not None)
            totals[arm, "exact"] += matched
            totals[arm, "sourceMatches"] += grounded is True
            totals[arm, "valid"] += output is not None
            totals[arm, "assessed"] += 1
            if expected["kind"] == "proposal":
                totals[arm, "correctProposals"] += matched
                totals[arm, "groundedExactProposals"] += matched and grounded is True
            elif output and output["kind"] == "proposal":
                totals[arm, "proposalsOnNonactionable"] += 1
            families[family, arm] += matched
            if output and output["kind"] == "proposal" and not matched:
                wrong_proposals[arm].append(case_id)
            exact[arm] = matched
        pairs[pair_key(exact["previous"], exact["candidate"])].append(case_id)
        side_pairs[pair_key(exact["intermediate"], exact["candidate"])].append(case_id)

    assert scores["modelCalls"]["physical"] == len(debits)
    for arm in ARMS:
        for metric in ("exact", "sourceMatches", "valid", "assessed", "correctProposals", "groundedExactProposals", "proposalsOnNonactionable"):
            assert scores["arms"][arm][metric] == totals[arm, metric]
        assert scores["arms"][arm]["incorrectProposals"] == len(wrong_proposals[arm])
        for family in scores["families"]:
            assert scores["families"][family]["arms"][arm]["exact"] == families[family, arm]
    for key, ids in pairs.items():
        assert ids == scores["paired"][key]
        assert side_pairs[key] == scores["pairedWithIntermediate"][key]
        assert [id for id in ids if gold[id]["kind"] == "proposal"] == scores["actionablePaired"][key]
    return {
        "physicalCalls": len(debits),
        "assessedPairs": len(corpus) - len(pairs["incomplete"]),
        "exactTasks": {arm: totals[arm, "exact"] for arm in ARMS},
        "matchCounts": {key: len(ids) for key, ids in pairs.items()},
        "correctPrices": {arm: totals[arm, "correctProposals"] for arm in ARMS},
        "incorrectProposalIds": wrong_proposals,
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--receipts", type=Path, default=STUDY / "results" / "receipts.ndjson")
    cli.add_argument("--scores", type=Path, default=STUDY / "results" / "scores.json")
    args = cli.parse_args()
    receipts = [json.loads(line) for line in args.receipts.read_text(encoding="utf-8").splitlines() if line]
    print(json.dumps(audit(receipts, read_json(args.scores)), indent=2))
