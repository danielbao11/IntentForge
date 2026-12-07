"""Independently reconstruct the UTC carry before auditing every reserve dispatch."""
import argparse
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

STUDY = Path(__file__).resolve().parent
REPO = STUDY.parents[1]
spec = importlib.util.spec_from_file_location("primary_budget", STUDY.parent / "price-grounding" / "evidence.py")
primary = importlib.util.module_from_spec(spec)
sys.dont_write_bytecode = True
spec.loader.exec_module(primary)


def check_carry(carry, day):
    known, estimated, unavailable, public = 0, 0, 0, 0
    for path, fingerprint in carry["receiptHashes"].items():
        source = REPO / path
        assert hashlib.sha256(source.read_bytes()).hexdigest() == fingerprint, path
        if path == "docs/evidence/v15-hosted.json":
            smoke = json.loads(source.read_text())["livePriceReview"]
            if smoke["checkedAt"][:10] == day:
                public = smoke["physicalModelAttempts"]
            continue
        assert path.endswith(".ndjson")
        for line in source.read_text().splitlines():
            for attempt in json.loads(line)["attempts"]:
                when = datetime.fromtimestamp(attempt["time"]/1000, timezone.utc)
                if when.date().isoformat() != day:
                    continue
                known += 1
                usage = attempt.get("usage")
                if usage and all(type(usage.get(k)) is int for k in ("promptTokens", "outputTokens")):
                    estimated += (26668*usage["promptTokens"] + 204805*usage["outputTokens"] + 999999)//1000000
                else:
                    unavailable += 1
    reserve = 200*(unavailable+public)
    assert known+public == carry["physicalCalls"]
    assert public == carry["publicSmokeAttempts"] and public*200 == carry["publicSmokeAllowance"]
    assert estimated+reserve == carry["dailyEstimatedNeurons"]
    assert carry["accountUsageProjection"] >= estimated+reserve
    return {"knownResearchAttempts":known, "knownPublicAttempts":public, "priorTokenEstimate":estimated,
            "priorWorstCaseAllowance":reserve,"startingAccountProjection":carry["accountUsageProjection"]}


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--results",type=Path,default=STUDY/"results")
    parser.add_argument("--source-ref",help="Verify every published collection source in a full Git clone")
    args=parser.parse_args()
    run=json.loads((args.results/"run.json").read_text())
    result=primary.audit(STUDY,args.results,args.source_ref)
    result["priorAccounting"]=check_carry(run["priorUsage"],run["day"])
    print(json.dumps(result,indent=2))
