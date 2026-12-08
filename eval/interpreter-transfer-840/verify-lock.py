"""Compare the replication corpus, methods and interpreter identities with public Git objects."""
import json
import os
from pathlib import Path
import subprocess
import sys


STUDY = Path(__file__).resolve().parent
REPO = STUDY.parents[1]
PREFIX = STUDY.relative_to(REPO).as_posix()
CORPUS = "14d8d78cc22d9ca075635a15e0ca9273e45e7681"
RUNTIME = "6916ec9ec212e3637426051c9f659b55ec5c8336"
ARMS = "67eefcc708eef4ee2c541351e1bcda6a84d02de6"


def match_blob(commit, path):
    original = subprocess.check_output(["git", "show", f"{commit}:{path}"], cwd=REPO)
    if (REPO / path).read_bytes() != original:
        raise ValueError(f"{path} differs from the public snapshot {commit}")
    return original


def main():
    for earlier, later in [(CORPUS, RUNTIME), (RUNTIME, ARMS), (ARMS, "HEAD")]:
        subprocess.run(["git", "merge-base", "--is-ancestor", earlier, later], cwd=REPO, check=True)
    # Check every original blob, including the independent oracle and the verifier
    # itself. Additional analyses published after collection can coexist with them.
    paths = subprocess.check_output(
        ["git", "ls-tree", "-r", "--name-only", CORPUS, "--", PREFIX], cwd=REPO, text=True
    ).splitlines()
    for path in paths:
        match_blob(CORPUS, path)

    identity = json.loads(match_blob(ARMS, f"{PREFIX}/identity.json"))
    tree = subprocess.check_output(["git", "--no-replace-objects", "rev-parse", RUNTIME+"^{tree}"],
                                   cwd=REPO, text=True).strip()
    if identity["candidateTree"] != tree:
        raise ValueError("The locked interpreter identity points to another runtime tree")
    for name in identity["frozenHashes"]:
        match_blob(ARMS, f"{PREFIX}/{name}")
    for path in identity["sharedHashes"]:
        match_blob(ARMS, path)

    from verify import verify
    verify()
    print(f"Matched {len(paths)} preregistration files, the public arm lock, and both interpreter graphs.")


if __name__ == "__main__":
    if os.environ.get("GIT_REPLACE_REF_BASE", "").startswith("refs/intentforge-replay/"):
        main()
    else:
        wrapper = STUDY.parent / "publication/with-sources.py"
        raise SystemExit(subprocess.run([sys.executable, "-B", wrapper, sys.executable, "-B", __file__]).returncode)
