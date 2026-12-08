"""Rebuild both historical source trees and verify the disclosed regression report offline."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
study = here.parent
repository = study.parent.parent
identity = json.loads((study / "identity.json").read_text())
patch = study / "candidate.patch"
assert hashlib.sha256(patch.read_bytes()).hexdigest() == identity["frozenHashes"]["candidate.patch"]
archive = subprocess.check_output([
    "git", "-C", str(repository), "archive", identity["previousSha"], "--",
    "server", "packages", "worker", "eval", "package.json",
])
with tempfile.TemporaryDirectory() as tmp:
    baseline = Path(tmp) / "baseline"
    candidate = Path(tmp) / "candidate"
    for checkout in (baseline, candidate):
        checkout.mkdir()
        subprocess.run(["tar", "-xf", "-", "-C", str(checkout)], input=archive, check=True)
    subprocess.run(["git", "apply", "--whitespace=nowarn", str(patch)], cwd=candidate, check=True)
    for name, expected_hash in identity["candidateFiles"].items():
        assert hashlib.sha256((candidate / name).read_bytes()).hexdigest() == expected_hash
    observed = subprocess.check_output([sys.executable, "-B", str(here / "reproduce.py"),
                                       str(baseline), str(candidate), str(repository)])
    assert json.loads(observed) == json.loads((here / "results.json").read_text())
print("Verified both historical interpreters on 660, 72 and 360 disclosed cases and 292 and 26 controlled comparisons.")
