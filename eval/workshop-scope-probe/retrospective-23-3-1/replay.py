"""Replay the disclosed 64 fixed-nomination cases with both historical room implementations."""
import argparse
import hashlib
import importlib.util
import json
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ORIGINAL = "0e7e1da3e2c8940c762c9dc893c3b2591c887dac"
REFERENCE = "ef24a138173f2111ef464046d963d4cd520b6d92"
CANDIDATE = "294abad0de1df9304c2b392abae5ab58ab87f8ff"
EVAL = "eval/workshop-scope-probe"
MODULES = ["server", "packages", "worker", "package.json", "eval/matched-pricing/protocol.mjs",
           "eval/fresh/protocol.mjs", "eval/fresh/inputs.json"]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(value):
    return (json.dumps(value, indent=2, sort_keys=True) + "\n").encode()


def read_original(repo, name):
    return subprocess.check_output(["git", "show", f"{ORIGINAL}:{EVAL}/{name}"], cwd=repo)


def archived_tree(repo, directory, ref):
    directory.mkdir()
    if ref != subprocess.check_output(["git", "rev-parse", ref + "^{commit}"], cwd=repo, text=True).strip():
        raise ValueError("Full commit hash required")
    tar = directory.with_suffix(".tar")
    subprocess.run(["git", "archive", "--output", tar, ref, *MODULES], cwd=repo, check=True)
    subprocess.run(["tar", "-xf", tar, "-C", directory], check=True)
    return subprocess.check_output(["git", "rev-parse", ref + "^{tree}"], cwd=repo, text=True).strip()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--repository", type=Path, default=HERE.parents[2])
    p.add_argument("--out", type=Path, default=HERE / "results")
    p.add_argument("--verify", action="store_true")
    args = p.parse_args()
    repo = args.repository.resolve()
    original_js = read_original(repo, "run.mjs").decode()
    preamble, delimiter, _ = original_js.partition("const observations=[];")
    assert delimiter and "const observations=[];" not in _
    with tempfile.TemporaryDirectory(prefix="intentforge-exposed-scope64-") as tmp:
        t = Path(tmp)
        check = t / "check.py"
        check.write_bytes(read_original(repo, "check.py"))
        spec = importlib.util.spec_from_file_location("frozen_scope", check)
        frozen = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(frozen)
        cases = t / "cases.json"
        cases.write_bytes(read_original(repo, "cases.json"))
        assert digest(cases.read_bytes()) == json.loads(read_original(repo, "manifest.json"))["hashes"]["cases.json"]
        archived = json.loads(read_original(repo, "results/observations.json"))
        ref_obs = {r["id"]: r for r in archived if r["arm"] == "candidate"}
        assert len(ref_obs) == 64
        runner = t / "runner.mjs"
        runner.write_text(preamble + (HERE / "room-arms.mjs").read_text())
        trees = {ref: archived_tree(repo,t/name,ref) for name,ref in (("previous",REFERENCE),("candidate",CANDIDATE))}
        ledger = t / "observations.json"
        subprocess.run(["node",runner,t/"previous",t/"candidate",cases,ledger],check=True)
        rows = json.loads(ledger.read_bytes())
        for row in rows:
            if row["arm"] == "previous":
                old = ref_obs[row["id"]]
                assert row["scope"] == old["scope"] and row["room"] == old["room"], row["id"]
        # The immutable grade function supplies the original casewise and numeric criteria.
        # Both historical transports now support the exact sources, so there is a single room observation.
        g = frozen.grade([dict(r, commonTransport=r["room"]) for r in rows])
        del g["totalsAndSlices"]["commonTransport"], g["paired"]["commonTransport"]
        g.update(sourceTrees=trees, previousCommit=REFERENCE, candidateCommit=CANDIDATE, originalResultCommit=ORIGINAL,
                 exactPreviousRoomAndScopeOutcomesReproduced=64, liveInference=0, fixedNominations=64,
                 observationsSha256=digest(ledger.read_bytes()), casesSha256=digest(cases.read_bytes()))
        outputs = {"observations.json":ledger.read_bytes(),"score.json":encode(g)}
        if not args.verify:
            args.out.mkdir(parents=True,exist_ok=False)
        for name, value in outputs.items():
            if args.verify:
                assert value == (args.out/name).read_bytes(),name
            else:
                (args.out/name).write_bytes(value)
        print(encode({arm:result["totals"] for arm,result in g["totalsAndSlices"]["room"].items()}).decode())


if __name__ == "__main__":
    main()
