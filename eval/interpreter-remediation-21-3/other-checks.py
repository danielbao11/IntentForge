"""Rerun the two archive checks and controlled destination diagnostics."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path, default=Path.cwd())
    parser.add_argument("--data-root", type=Path)
    args = parser.parse_args()
    source, data = args.source_root.resolve(), (args.data_root or args.source_root).resolve()
    with tempfile.TemporaryDirectory() as tmp:
        for name in ("archive-72", "archive-660", "destination-sqlite", "destination-history"):
            command = ["node", HERE / (name+".mjs")]
            if name.startswith("archive-"):
                actual = subprocess.check_output(command+[source, data])
            else:
                output = Path(tmp) / (name+".json")
                subprocess.run(command+[data, source, output],check=True,capture_output=True)
                actual = output.read_bytes()
            assert json.loads(actual)==json.loads((HERE/(name+".json")).read_bytes()), name
            print(name, "matched its recorded result")


if __name__=="__main__":
    main()
