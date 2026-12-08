"""Grade each disclosed study with its own preserved expectations and scoring function."""
import json
import runpy
import sys
from collections import Counter
from pathlib import Path

observations = json.loads(Path(sys.argv[1]).read_text())
archive = Path(sys.argv[2]) / "eval"
reports = {}
for study in ("interpreter-holdout-160", "interpreter-confirmation-200"):
    folder = archive / study
    grader = runpy.run_path(str(folder / "grade.py"))
    cases = {row["id"]: row for row in json.loads((folder / "inputs.json").read_text())}
    oracle = {row["id"]: row for row in json.loads((folder / "expected.json").read_text())}
    counts = {arm: Counter() for arm in ("previous", "candidate")}
    gains, lost, new_wrong, retained = [], [], [], []
    rows = [row for row in observations if row["study"] == study]
    assert set(cases) == set(oracle) == {row["id"] for row in rows}
    assert len(rows) == len(cases)
    for row in rows:
        ident = row["id"]
        expected = oracle[ident]
        outputs = {arm: row[arm]["output"] or {} for arm in counts}
        grades = {}
        for arm, score in counts.items():
            grade = grader["classify"](outputs[arm], expected, cases[ident])
            missing = row[arm]["missing"]
            exact = not missing and grade == "exact"
            grades[arm] = grade
            score.update(
                rows=1,
                missing=missing,
                exact=exact,
                validExact=exact and expected["kind"] == "proposal",
                wrong=outputs[arm].get("kind") == "proposal" and grade != "exact",
            )
        if any(row[arm]["missing"] for arm in counts):
            continue
        if grades["previous"] != "exact" and grades["candidate"] == "exact":
            gains.append(ident)
        if grades["previous"] == "exact" and grades["candidate"] != "exact":
            lost.append(ident)
        if outputs["candidate"].get("kind") == "proposal" and grades["candidate"] != "exact":
            same = (
                outputs["previous"].get("kind") == "proposal"
                and grades["previous"] != "exact"
                and grader["proposal_signature"](outputs["candidate"])
                == grader["proposal_signature"](outputs["previous"])
            )
            (retained if same else new_wrong).append(ident)
    reports[study] = dict(counts=counts, gains=gains, lost=lost, newWrong=new_wrong, retainedWrong=retained)
print(json.dumps(reports, indent=2))
