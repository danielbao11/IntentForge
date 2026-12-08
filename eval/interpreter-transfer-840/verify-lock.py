"""Compare the replication corpus, methods and interpreter identities with public Git objects."""
import json
from pathlib import Path
import subprocess


STUDY = Path(__file__).resolve().parent
REPO = STUDY.parents[1]
PREFIX = STUDY.relative_to(REPO).as_posix()
CORPUS = "f7c85c46af1a2566b6541ac127f1622366142f60"
RUNTIME = "59a9437b46e31e74d77953c45724a524f577f057"
ARMS = "520f55f6d174f105a38aebbdf6cc800ffc6541df"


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
    if identity["candidateCommit"] != RUNTIME:
        raise ValueError("The locked interpreter identity points to another runtime")
    for name in identity["frozenHashes"]:
        match_blob(ARMS, f"{PREFIX}/{name}")
    for path in identity["sharedHashes"]:
        match_blob(ARMS, path)

    from verify import verify
    verify()
    print(f"Matched {len(paths)} preregistration files, the public arm lock, and both interpreter graphs.")


if __name__ == "__main__":
    main()
