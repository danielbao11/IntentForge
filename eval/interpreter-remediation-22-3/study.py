"""Verify or generate an explicitly retrospective replay from the preserved model responses."""
import argparse
from collections import Counter
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
COHORTS = [
    "interpreter-holdout-160", "interpreter-confirmation-200", "interpreter-citation-240",
    "interpreter-resolution-300", "interpreter-resolution-360", "interpreter-resolution-420",
    "interpreter-resolution-480", "interpreter-confirmation-600", "interpreter-transfer-720",
    "interpreter-transfer-840",
]
BASELINE_STUDY = ROOT / "eval/interpreter-transfer-840"

def read(path):
    return json.loads(path.read_bytes())

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def module(name, file):
    spec = importlib.util.spec_from_file_location(name, file)
    instance = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(instance)
    return instance

def load_ndjson(path):
    return [json.loads(line) for line in path.read_bytes().splitlines()]

def verify_archive(archive):
    hashes = dict(read(archive / "manifest.json")["hashes"])
    if (archive / "result-hashes.json").is_file():
        hashes.update(read(archive / "result-hashes.json"))
    for name, expected in hashes.items():
        assert sha(archive / name) == expected, (archive.name, name)

def grade(archive, observations):
    inputs = {r["id"]:r for r in read(archive / "inputs.json")}
    gold = {r["id"]:r for r in read(archive / "expected.json")}
    assert set(inputs) == set(gold)
    standalone = archive / "independent.py"
    if not standalone.is_file():
        standalone = ROOT / "eval/interpreter-confirmation-600/independent.py"
    independent = module("independent_grade", standalone)
    prior = module("ordinary_grade", ROOT / "eval/interpreter-resolution-300/grade.py")
    arms = ("18.1", "22.2", "22.3")
    counts = {v:Counter() for v in arms}
    judgments = {v:{} for v in arms}
    for r in observations:
        i, v, out = r["id"], r["revision"].split("/")[-1], r["output"] or {}
        assert i not in judgments[v]
        exact, wrong = independent.rate(out, gold[i], inputs[i])
        original = prior.classify(out, gold[i], inputs[i])
        assert (exact,wrong) == (original == "exact", prior.proposes(out) and original != "exact"), i
        signature = independent.fingerprint(out) if wrong else None
        judgments[v][i] = exact, wrong, signature
        supported = gold[i]["kind"] == "proposal"
        counts[v].update(total=1, actionable=supported, exact=exact, valid=exact and supported, wrong=wrong)
    assert all(set(arm) == set(gold) for arm in judgments.values())
    compared = {}
    for baseline in ("18.1","22.2"):
        changes = {k:[] for k in ("gainedValid","lostExact","newOrChangedWrong","resolvedWrong","wrongRemaining")}
        for i in inputs:
            exact_before, wrong_before, sign_before = judgments[baseline][i]
            exact, wrong, sign = judgments["22.3"][i]
            if exact and not exact_before and gold[i]["kind"] == "proposal": changes["gainedValid"].append(i)
            if exact_before and not exact: changes["lostExact"].append(i)
            if wrong and (not wrong_before or sign_before != sign): changes["newOrChangedWrong"].append(i)
            if wrong_before and not wrong: changes["resolvedWrong"].append(i)
            if wrong: changes["wrongRemaining"].append(i)
        compared[baseline] = changes
    result = {"study":archive.name,"newPhysicalCalls":0,"counts":counts,"compared":compared,
              "outcomesSha256":sha(archive/"outcomes.ndjson"),"nativeSha256":sha(archive/"physical-responses.ndjson")}
    if archive == BASELINE_STUDY:
        original = read(archive/"score.json")
        cases = set(original["paired"]["lost"]) | set(original["wrongIds"]["candidate"])
        result["observedFailures"] = [r for r in observations if r["id"] in cases and r["revision"].endswith(("22.2","22.3"))]
    return result

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--record", type=Path, help="Write a separate new result instead of verifying the bundled result")
    args = parser.parse_args()
    original = read(BASELINE_STUDY / "identity.json")
    assert original['revisions']['candidate'] == "workshop-interpreter/22.2"
    # Pin executable source independently of commit metadata, including future imports.
    verifier = module("source_checker", BASELINE_STUDY / "verify.py")
    baseline = original["candidateTree"]
    # The archived tree names the same source even when commit metadata differs.
    assert verifier.interpreter_sources(ROOT, baseline) == original["interpreterFiles"]["candidate"]
    source_lock = read(HERE / "runtime-files.json")
    assert verifier.interpreter_sources(ROOT, "HEAD") == source_lock
    assert all(sha(ROOT / name) == h for name, h in source_lock.items())
    with tempfile.TemporaryDirectory(prefix="workshop-research-replay-") as tmp:
        scratch = Path(tmp)
        tar = scratch / "base.tar"
        subprocess.run(["git","archive","--output",tar,baseline,"packages","server","worker","package.json"],cwd=ROOT,check=True)
        base = scratch / "baseline"; base.mkdir()
        subprocess.run(["tar","-xf",tar,"-C",base],check=True)
        studies = []
        for name in COHORTS:
            archive=ROOT/"eval"/name; verify_archive(archive)
            output=scratch/(name+".ndjson")
            subprocess.run(["node",HERE/"replay.mjs",ROOT,base,ROOT,name,output],check=True)
            studies.append(grade(archive,load_ndjson(output)))
    result={"design":"Retrospective offline comparison against 22.2 and 18.1 on previously recorded native responses. Six errors from the 840-case study informed the repair. Each cohort also requires identical default output, code and native-response references before and after the patch.",
            "studies":studies}
    if args.record:
        with args.record.open("x") as f:
            json.dump(result,f,indent=2); f.write("\n")
    else:
        assert result == read(HERE / "results.json"), "Recorded retrospective comparison changed"
    print(f"{len(studies)} cohorts, {sum(r['counts']['22.2']['total'] for r in studies)} cases, all default comparisons identical.")
    for r in studies:
        old,new = (r['counts'][v] for v in ('22.2','22.3'))
        print(f"{r['study']}: exact supported {old['valid']} -> {new['valid']}/{new['actionable']}, wrong {old['wrong']} -> {new['wrong']}")

if __name__ == "__main__":
    main()
