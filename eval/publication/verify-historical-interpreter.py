"""Run an original interpreter audit against its own checkout and its original assertions."""
from pathlib import Path
import argparse
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
AUDITS = {
    "22.3": ("c391c88a1a39b8fbb35a17f154abb31325fd224c", "eval/interpreter-remediation-22-3/verify.py"),
    "23": ("27f18813709f0f551b980f69e5e862591108d2ee", "eval/interpreter-source-proof-23/verify.py"),
}

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("revision", choices=AUDITS)
    revision = p.parse_args().revision
    sha, driver = AUDITS[revision]
    subprocess.run(["git", "merge-base", "--is-ancestor", sha, "HEAD"], cwd=ROOT, check=True)
    with tempfile.TemporaryDirectory(prefix="intentforge-archived-runtime-") as scratch:
        checkout = Path(scratch) / "source"
        # A temporary local clone gives legacy drivers their own HEAD and ref
        # namespace. The published source mapping is established inside it.
        subprocess.run(["git","clone","--quiet","--shared","--no-checkout","--no-tags",str(ROOT),str(checkout)],check=True)
        subprocess.run(["git","checkout","--quiet","--detach",sha],cwd=checkout,check=True)
        actual = subprocess.check_output(["git","rev-parse","HEAD"],cwd=checkout,text=True).strip()
        if actual != sha:
            raise ValueError("Temporary checkout differs from the registered audit")
        subprocess.run([sys.executable,"-B","eval/publication/with-sources.py", sys.executable,"-B",driver],cwd=checkout,check=True)
    print(f"Replayed the unchanged {revision} audit on {sha}.")

if __name__=="__main__":
    main()
