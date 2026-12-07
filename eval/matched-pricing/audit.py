"""Recompute exact prices, designated quotations, negative controls and paired changes in Python."""
import argparse
import importlib.util
import json
import sys
from pathlib import Path

STUDY = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("price_audit", STUDY.parent / "pricing" / "audit.py")
checker = importlib.util.module_from_spec(spec)
sys.dont_write_bytecode = True
spec.loader.exec_module(checker)
# Keep the existing independent two-arm oracle. Its corpus is a module
# parameter so running this newer audit cannot mutate archived results.
checker.STUDY = STUDY

def run(study):
    checker.STUDY = study
    STUDY = study
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--receipts", type=Path, default=STUDY / "results" / "receipts.ndjson")
    cli.add_argument("--scores", type=Path, default=STUDY / "results" / "scores.json")
    args = cli.parse_args()
    rows = [json.loads(line) for line in args.receipts.read_text().splitlines() if line]
    scores = checker.read_json(args.scores)
    evidence = checker.audit(rows, scores)
    for arm in ("previous", "candidate"):
        for kind, metric in (("clarification", "correctClarifications"), ("unsupported", "correctUnsupported")):
            assert scores["arms"][arm][metric] == sum(
                row["expectedKind"] == kind and row[arm]["status"] == "assessed" and row[arm]["observedKind"] == kind
                for row in scores["rows"])
    print(json.dumps(evidence, indent=2))
