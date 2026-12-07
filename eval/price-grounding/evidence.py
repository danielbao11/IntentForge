"""Audit public receipts against their frozen schedule and per-dispatch Free reservations."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import subprocess


def read(path):
    return json.loads(path.read_text())


def checked_time(value):
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    assert parsed.utcoffset().total_seconds() == 0
    return parsed


def estimated_neurons(usage, reserve):
    if not usage or not all(type(usage.get(k)) is int and usage[k] >= 0 for k in ("promptTokens", "outputTokens")):
        return reserve
    return (26668 * usage["promptTokens"] + 204805 * usage["outputTokens"] + 999999) // 1000000


def audit(study, results, source_ref):
    run = read(results / "run.json")
    rawfile = results / "receipts.ndjson"
    trials = [json.loads(line) for line in rawfile.read_text().splitlines()]
    corpus = read(study / "inputs.json")
    assert len(trials) == run["receiptCount"] <= len(corpus)
    schedule = [{"id": case["id"], "arm": ("previous", "candidate")[j % 2]} for j, case in enumerate(corpus)]
    assert run["schedule"] == schedule
    assert len({t["id"] for t in trials}) == len(trials)
    assert len(run["inputAudit"]) == len(corpus)
    assert run["budget"]["unresolvedSlots"] == 0
    assert run["priorAppAttempts"] == run["priorUsage"]["physicalCalls"]
    policy = run["allowance"]
    assert policy == {"freeNeurons": 10000, "perPhysicalCall": 200, "freeHeadroom": 300,
                      "maximumPhysicalCalls": {"price-grounding": 128, "price-grounding-reserve": 52, "price-expansion": 116}[study.name]}
    reserve = policy["perPhysicalCall"]
    limit = policy["freeNeurons"] - policy["freeHeadroom"]
    checkpoints = run["budget"]["checkpoints"]
    costs = []
    accepted = []
    for j, trial in enumerate(trials):
        assert {k: trial[k] for k in ("id", "arm")} == schedule[j]
        assert trial["model"] == run["model"] and trial["settings"] == run["settings"]
        prompt = run["inputAudit"][j]
        assert prompt["id"] == trial["id"] and prompt["previous"] == prompt["candidate"] and prompt["withinByteLimit"]
        assert len(trial["attempts"]) == len(trial["physical"]) <= 2
        for idx, (receipt, attempt) in enumerate(zip(trial["physical"], trial["attempts"])):
            assert receipt["id"] == len(costs) + 1 and receipt["physicalIndex"] == idx + 1
            if idx == 0:
                assert receipt["inputSha256"] == prompt["candidate"]
            else:
                assert trial["attempts"][idx-1]["outcome"] == "invalid"
            started = datetime.fromtimestamp(attempt["time"] / 1000, timezone.utc)
            assert started <= checked_time(receipt["receivedAt"])
            assert started.date().isoformat() == run["day"]
            if "errorClass" in receipt:
                assert attempt["outcome"] == "provider_error" and "rawText" not in receipt
            else:
                assert isinstance(receipt["rawText"], str)
                assert receipt.get("usage") == attempt.get("usage")
            costs.append(estimated_neurons(receipt.get("usage"), reserve))
            accepted.append(started)
    assert len(costs) == run["budget"]["physicalDebits"] <= policy["maximumPhysicalCalls"]
    projection = run["priorUsage"]["accountUsageProjection"]
    comparisons = []
    for j, check in enumerate(checkpoints):
        assert check["id"] == j+1 and check["plan"] == "Workers Free" and check["day"] == run["day"]
        start = check["previousDebits"]
        end = checkpoints[j+1]["previousDebits"] if j+1<len(checkpoints) else len(costs)
        assert 0 <= start <= end <= len(costs)
        if j == 0:
            assert start == 0
        else:
            assert checked_time(check["checkedAt"]) > checked_time(checkpoints[j-1]["checkedAt"])
        assert check["unpostedAllowance"] == max(0, projection - check["meterUpperBound"])
        anchor = check["meterUpperBound"] + check["unpostedAllowance"]
        reservations = anchor + (end-start)*reserve
        assert reservations <= limit
        assert all(checked_time(check["checkedAt"]) <= when for when in accepted[start:end])
        projection = anchor + sum(costs[start:end])
        comparisons.append({"checkpoint":j+1, "physicalDebits":end-start,"worstCaseReserved":reservations,
                            "endingEstimatedNeurons":projection})
    sha = lambda data:hashlib.sha256(data).hexdigest()
    repo = study.parents[1]
    if source_ref:
        for path, expected in run["sourceHashes"].items():
            data = subprocess.check_output(["git","show",f"{source_ref}:{path}"],cwd=repo)
            assert sha(data) == expected, path
    return {"requestsScheduled":len(corpus), "receipts":len(trials), "physicalDebits":len(costs),
            "separateReservations":len(costs), "unresolvedSlots":0,
            "receiptsSha256":sha(rawfile.read_bytes()),"estimatedNeuronsForStudy":sum(costs),
            "highestReservedProjection":max((c["worstCaseReserved"] for c in comparisons),default=0),
            "accountBudgetCeiling":limit,"endingEstimatedAccountProjection":projection,"checkpoints":comparisons}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--study", type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument("--results", type=Path)
    parser.add_argument("--source-ref", help="Optionally compare every collection source hash to an existing Git commit")
    args = parser.parse_args()
    directory = args.study.resolve()
    print(json.dumps(audit(directory, args.results or directory/"results", args.source_ref), indent=2))
