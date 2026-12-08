"""One credential-free verification command for the default, opt-in and contributor workflows."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)

def data(path):
    return json.loads(path.read_bytes())

def main():
    run(sys.executable, "-B", HERE / "study.py")
    with tempfile.TemporaryDirectory(prefix="workshop-offline-check-") as scratch:
        tmp = Path(scratch)
        archive = tmp / "archive.json"
        run(sys.executable, "-B", HERE / "verify-archive.py", "--output", archive)
        assert data(archive) == data(HERE / "archive-results.json")
        run("node", "eval/price-chooser-840-followup/replay.mjs", "--verify")
        run("node", "eval/price-chooser-840-followup/historical.mjs", "--verify")
        older = tmp / "earlier-chooser-cases.json"
        run("node", "eval/price-chooser-words/replay.mjs", "--runtime", "HEAD", "--output", older)
        current = data(older)["arms"]["reviewed"]
        locked = data(ROOT / "eval/price-chooser-words/results.json")["arms"]["reviewed"]
        assert current == locked, "A contributor-directed selection changed on an earlier price cohort"
        enumeration = tmp / "boundary.json"
        run("node", "eval/price-chooser-words/boundaries.mjs", "--runtime", "HEAD", "--output", enumeration)
        bounds = data(enumeration)
        assert bounds["exactCompleteOptions"] == bounds["attempted"] == 10_000
    run("node", "--test", "tests/server-selected-edit-scope.test.ts", "tests/server-human-even-qualifier.test.ts")
    print("Verified the public-source before/after comparison, complete historical archives, and explicit price selections.")

if __name__ == "__main__":
    main()
