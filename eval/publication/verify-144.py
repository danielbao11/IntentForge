"""Verify the three frozen interpreters, all recorded observations and the paired report offline."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

REPO = Path(__file__).resolve().parents[2]
STUDY = REPO / "eval/source-intent-144"
PYTHON = [sys.executable, "-B"]

def run(*cmd, quiet=False):
    subprocess.run(cmd, cwd=REPO, check=True, stdout=subprocess.DEVNULL if quiet else None)

def git_bytes(expression):
    return subprocess.check_output(["git", "show", expression], cwd=REPO)

def main():
    lock = json.loads((STUDY / "identity.json").read_bytes())
    freeze = json.loads((STUDY / "manifest.json").read_bytes())
    for name in ["manifest.json", *freeze["hashes"]]:
        recorded = git_bytes(f"{lock['preregistration']}:eval/source-intent-144/{name}")
        if recorded != (STUDY / name).read_bytes():
            raise ValueError(f"Preregistration content differs for {name}")
    receipts = json.loads((STUDY / "result-hashes.json").read_bytes())
    for name, expected in receipts.items():
        if hashlib.sha256((STUDY / name).read_bytes()).hexdigest() != expected:
            raise ValueError(f"Sealed observation differs for {name}")
    run(*PYTHON, STUDY / "freeze.py", REPO, "--verify")
    run(*PYTHON, STUDY / "test_scorer.py")
    run("node", STUDY / "replay.mjs")
    with tempfile.TemporaryDirectory() as tmp:
        independent = Path(tmp) / "independent.json"
        run(*PYTHON, STUDY / "independent.py", STUDY, STUDY / "outcomes.ndjson", "--output", independent, quiet=True)
        if independent.read_bytes() != (STUDY / "independent-results.json").read_bytes():
            raise ValueError("Independent scorer disagrees with the published result")
    run(*PYTHON, STUDY / "report.py", "--verify")
    print("Verified 432 arm outcomes, the saved original calls and both casewise scores.")

if __name__ == "__main__":
    main()
