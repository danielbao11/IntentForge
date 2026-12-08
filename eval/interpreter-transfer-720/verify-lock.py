"""Compare the working study files with the two pre-collection public Git snapshots."""
import hashlib
import json
from pathlib import Path
import subprocess


HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
PREFIX = HERE.relative_to(REPO).as_posix() + "/"
CORPUS = "3ba9d51210afcb256de0f2bf7ad8f8609a22846f"
ARMS = "069dfbdafe2fca32e003561b28dee7698fb3b738"


def original(commit, path):
    return subprocess.check_output(["git", "show", f"{commit}:{path}"], cwd=REPO)


def verify(commit, checks):
    for path, expected in checks.items():
        blob = original(commit, path)
        if (REPO / path).read_bytes() != blob or hashlib.sha256(blob).hexdigest() != expected:
            raise ValueError(f"{path} differs from the frozen bytes in {commit}")


def manifest_at(commit, name):
    path = PREFIX + name
    blob = original(commit, path)
    if blob != (REPO / path).read_bytes():
        raise ValueError(f"{name} differs from the public pre-collection version")
    return json.loads(blob)


def main():
    corpus = manifest_at(CORPUS, "manifest.json")
    arms = manifest_at(ARMS, "identity.json")
    verify(CORPUS, {PREFIX + k: v for k, v in corpus["hashes"].items()})
    verify(ARMS, {PREFIX + k: v for k, v in arms["frozenHashes"].items()})
    verify(ARMS, arms["sharedHashes"])
    print("The corpus, original labels, candidate identity, collection and scoring files match their public pre-collection commits.")


if __name__ == "__main__":
    main()
