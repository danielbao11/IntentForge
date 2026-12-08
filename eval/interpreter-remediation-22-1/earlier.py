"""Compare the selected baseline and 22.1 on the earlier seven disclosed corpora, offline."""
import argparse
import importlib.util
import json
from collections import Counter
from pathlib import Path
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
STUDIES = ["interpreter-holdout-160", "interpreter-confirmation-200",
           "interpreter-citation-240", "interpreter-resolution-300",
           "interpreter-resolution-360", "interpreter-resolution-420",
           "interpreter-resolution-480"]


def load(path):
    return json.loads(path.read_bytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path, default=Path.cwd())
    parser.add_argument("--data-root", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--baseline", choices=["18.1","21.3","22"], default="18.1")
    args = parser.parse_args()
    source, data = args.source_root.resolve(), (args.data_root or args.source_root).resolve()
    findings = {}
    with tempfile.TemporaryDirectory() as tmp:
        for study in STUDIES:
            folder, path = data / "eval" / study, Path(tmp) / study
            subprocess.run(["node", HERE / "replay.mjs", source, data, path, study, args.baseline], check=True)
            items = {r["id"]:r for r in load(folder / "inputs.json")}
            gold = {r["id"]:r for r in load(folder / "expected.json")}
            checks = [json.loads(line) for line in path.read_text().splitlines()]
            module = importlib.util.spec_from_file_location("rubric", data / "eval/interpreter-resolution-300/grade.py")
            rubric = importlib.util.module_from_spec(module)
            module.loader.exec_module(rubric)
            metrics, changed = Counter(), []
            for a,b in zip(checks[::2],checks[1::2]):
                ident = a["id"]
                assert ident == b["id"]
                before, after = a["output"] or {}, b["output"] or {}
                status = [rubric.classify(v,gold[ident],items[ident]) for v in (before,after)]
                exact = [g == "exact" for g in status]
                wrong = [v.get("kind") == "proposal" and not e for v,e in zip((before,after),exact)]
                metrics.update(cases=1,
                               identical=(before==after and a["code"]==b["code"]),
                               previousExact=exact[0], currentExact=exact[1],
                               lostExact=exact[0] and not exact[1],
                               newWrong=wrong[1] and (not wrong[0] or before.get("ops")!=after.get("ops") or before.get("refs")!=after.get("refs")))
                if before!=after or a["code"]!=b["code"]:
                    changed.append({"id":ident, "previous":a, "current":b})
            assert len(items)*2==len(checks)
            findings[study] = {"counts":dict(metrics), "changes":changed}
    report = {"design":"Archived native receipt replay on disclosed samples; no new inference.", "studies":findings}
    content = json.dumps(report,indent=2)+"\n"
    if args.output:
        with args.output.open("x") as dest:dest.write(content)
    else:
        assert (HERE/("earlier-"+args.baseline+".json")).read_text()==content
    print({k:v["counts"] for k,v in findings.items()})


if __name__=="__main__":
    main()
