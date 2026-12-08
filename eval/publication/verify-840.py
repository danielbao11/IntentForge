"""Reproduce the published 840-request study in a full clone, without inference."""
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
STUDY = Path("eval/interpreter-transfer-840")

def main():
    py=[sys.executable, "-B"]
    wrapper=py+[str(HERE/"with-sources.py")]
    checks=[
        ("Preregistration and sources",py+[STUDY/"verify-lock.py"]),
        ("Every archived observation",["node",STUDY/"replay.mjs"]),
        ("Casewise grades",py+[STUDY/"grade.py","--verify"]),
        ("Measured report and release decision",py+[STUDY/"report.py","--verify"]),
        ("Recorded price and source failures",py+["eval/interpreter-transfer-720/inspect-misses.py","--study",STUDY,"--verify"]),
    ]
    for label, command in checks:
        print(label,flush=True)
        subprocess.run(wrapper+command,cwd=REPO,check=True)
    print("Reproduced 1,680 observations from the two frozen sources.")

if __name__=="__main__":
    main()
