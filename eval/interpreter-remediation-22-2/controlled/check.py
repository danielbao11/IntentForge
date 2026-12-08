"""Re-run fixed provider and SQLite scope controls without hosted state."""
import argparse
import json
from pathlib import Path
import sys
import subprocess
import tempfile

HERE=Path(__file__).resolve().parent
FIXTURES=HERE/"fixtures"
def run(*a):
    p=subprocess.run(["node",*map(str,a)],capture_output=True,text=True)
    if p.returncode:
        sys.stderr.write(p.stderr);sys.stderr.write(p.stdout)
        raise SystemExit(p.returncode)
    return p.stdout
def get(p):return json.loads(p.read_bytes())
def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--source-root",type=Path,default=Path.cwd())
    cli.add_argument("--data-root",type=Path,default=Path.cwd())
    cli.add_argument("--old-root",type=Path,help="A local checkout of the sealed 22.1 runtime. Defaults to its immutable Git source.")
    a=cli.parse_args();source=a.source_root.resolve();data=a.data_root.resolve()
    with tempfile.TemporaryDirectory() as d:
        scratch=Path(d)
        if a.old_root:old=a.old_root.resolve()
        else:
            old=scratch/"runtime";old.mkdir(); archive=scratch/"old.tar"
            with archive.open("wb") as file:subprocess.run(["git","-C",str(data),"archive","7070d923f7283efddef9756eb6c08bdb3b4cf4d3","server","worker","eval","packages","package.json","tests"],stdout=file,check=True)
            subprocess.run(["tar","-xf",archive,"-C",old],check=True)
        for n in (26,292):
            assert json.loads(run(FIXTURES/f"scope-{n}.mjs",old,source))==get(HERE/f"{n}.json")
        run(FIXTURES/"reviewer-probes.mjs",old,source,scratch/"141.json")
        assert get(scratch/"141.json")==get(HERE/"141.json")
        assert json.loads(run(FIXTURES/"supplemental.mjs",source,scratch/"86.json"))==get(HERE/"86.json")
        assert json.loads(run(FIXTURES/"scope24/check.mjs",source).splitlines()[-1])==get(HERE/"24.json")
        run(FIXTURES/"destination-sqlite.mjs",data,source,scratch/"sqlite.json")
        assert get(scratch/"sqlite.json")==get(HERE/"sqlite.json")
        run(FIXTURES/"calendar-review.mjs",source,scratch/"calendar.json")
        assert get(scratch/"calendar.json")==get(HERE/"calendar-review.json")
    print("The 26, 292, 141, 86 and 24 controls, 20 matched room cases and five calendar cases reproduced.")
if __name__=="__main__":main()
