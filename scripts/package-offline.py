"""Build the self-contained reviewer ZIP from this checkout and installed dependencies."""

import argparse
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
HOSTED_WORKSHOP = "https://intentforge.danielb292749.workers.dev"

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output", type=Path, help="destination ZIP")
args = parser.parse_args()

with tempfile.TemporaryDirectory() as temp_directory:
    proof = Path(temp_directory) / "IntentForge-Proof-Sheet.html"
    subprocess.run(
        ["node", "scripts/export-guided.mjs", str(proof), HOSTED_WORKSHOP],
        cwd=ROOT,
        check=True,
    )
    entries = {
        proof.name: proof.read_bytes(),
        "LICENSE": (ROOT / "LICENSE").read_bytes(),
        "README.txt": (
            "Open IntentForge-Proof-Sheet.html to compare the requests, change the inputs, "
            "or export a witness. It runs offline and requires no account. When you have a "
            "connection, choose Full workspace in the navigation to use the live registration app at "
            + HOSTED_WORKSHOP
            + ".\n"
        ).encode("utf-8"),
    }
for package in ("react", "react-dom", "scheduler"):
    entries[f"licenses/{package}.txt"] = (
        ROOT / "node_modules" / package / "LICENSE"
    ).read_bytes()
for font in ("IBM-Plex-Mono", "IBM-Plex-Sans"):
    entries[f"licenses/{font}.txt"] = (
        ROOT / "web" / "public" / "licenses" / (font + ".txt")
    ).read_bytes()

args.output.parent.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=args.output.parent) as temp_directory:
    staged = Path(temp_directory) / "proof.zip"
    with ZipFile(staged, "w") as archive:
        for name, content in sorted(entries.items()):
            # ZIP ordering, timestamps and permissions are independent of the checkout.
            info = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, content, compress_type=ZIP_DEFLATED, compresslevel=9)
    staged.replace(args.output)
