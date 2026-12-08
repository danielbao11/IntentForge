"""Verify the older archived native responses for each research comparator."""
import argparse
import json
from pathlib import Path
import subprocess

HERE=Path(__file__).resolve().parent
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root",type=Path,default=Path.cwd())
    parser.add_argument("--data-root",type=Path)
    args=parser.parse_args()
    source=args.source_root.resolve()
    data=(args.data_root or source).resolve()
    for version in ("18.1","21.3","22"):
        for size in (72,660):
            result=subprocess.check_output(["node",HERE/f"archive-{size}.mjs",source,data,version])
            expected=json.loads((HERE/f"archive-{size}-{version}.json").read_bytes())
            assert json.loads(result)==expected,(size,version)
            print(size,"archived cases matched against",version)
if __name__=="__main__":
    main()
