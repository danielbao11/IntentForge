"""Run an archived check with its recorded source IDs resolved to verified public trees."""
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys


HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]


def git(*args, data=None):
    return subprocess.check_output(
        ["git", "--no-replace-objects", "-c", "core.logAllRefUpdates=false", *args],
        cwd=REPO, input=data, text=True
    )


def verified_snapshots():
    manifest = json.loads((HERE / "source-trees.json").read_text())
    previous = manifest["base"]
    snapshots = manifest["snapshots"]
    for entry in snapshots:
        public = entry["public"]
        # %P can hide parents in a shallow history. A fresh single-branch
        # clone and the CI fetch both include the ancestry of the selected tip.
        actual = git("show", "-s", "--format=%T %P", public).split()
        if actual != [entry["tree"], previous]:
            raise ValueError(f"Tree or parent mismatch at public commit {public}")
        previous = public
    git("merge-base", "--is-ancestor", previous, "HEAD")
    return snapshots


def main(args):
    snapshots = verified_snapshots()
    if not args or args == ["--check"]:
        print(f"Verified the trees and parents of {len(snapshots)} public commits.")
        return 0
    # Isolate each invocation from normal Git commands and concurrent checks.
    # The ref names contain the old identifiers. The objects target only the
    # public commits and never require the original commit metadata.
    namespace = "refs/intentforge-replay/" + secrets.token_hex(12) + "/"
    refs = [(namespace + e["recorded"], e["public"]) for e in snapshots if "recorded" in e]
    git("update-ref", "--stdin", data="".join(f"create {ref} {oid}\n" for ref, oid in refs))
    try:
        env = dict(os.environ, GIT_REPLACE_REF_BASE=namespace)
        env.pop("GIT_NO_REPLACE_OBJECTS", None)
        return subprocess.run(args, env=env).returncode
    finally:
        git("update-ref", "--stdin", data="".join(f"delete {ref} {oid}\n" for ref, oid in refs))


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
