"""Independently verify each new local transport decision and exact price citation."""
import argparse
import json
from pathlib import Path
import runpy

study=Path(__file__).resolve().parent
if __name__=='__main__':
    arg=argparse.ArgumentParser(description=__doc__);arg.add_argument('scores',nargs='?',type=Path,default=study/'results/local-scores.json')
    grade=runpy.run_path(str(study.parent/'price-transfer-17/audit.py'))['audit']
    print(json.dumps(grade(arg.parse_args().scores,study,64),indent=2))
