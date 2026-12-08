"""Replay historical controls against the exact candidate that faced the blind study."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile


HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
STUDY = HERE.parent / "interpreter-transfer-840"


def run(*command):
    subprocess.run(command, cwd=REPO, check=True)


def main():
    identity = json.loads((STUDY / "identity.json").read_bytes())
    with tempfile.TemporaryDirectory(prefix="intentforge-history-") as tmp:
        source = Path(tmp)
        archive = source / "runtime.tar"
        run("git", "archive", "--output", archive, identity["candidateCommit"],
            "server", "worker", "packages", "tests", "package.json", "eval")
        run("tar", "-xf", archive, "-C", source)
        roots = ["--source-root", source, "--data-root", REPO]
        run(sys.executable, "-B", HERE / "verify.py", *roots)
        run(sys.executable, "-B", HERE / "controlled" / "check.py", *roots)


if __name__ == "__main__":
    main()
