import runpy
from pathlib import Path

if __name__ == "__main__":
    study = Path(__file__).resolve().parent
    runpy.run_path(str(study.parent / "matched-pricing" / "audit.py"))["run"](study)
