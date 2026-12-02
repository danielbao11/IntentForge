"""Append hosted measurements and application checks while preserving the archived report."""
import os
from pathlib import Path
import sys
import tempfile

from pypdf import PdfReader, PdfWriter

archive, appendix, output = (Path(arg).resolve() for arg in sys.argv[1:])
if output in {archive, appendix}:
    raise ValueError("The release PDF needs its own output path.")
original, extra = PdfReader(archive), PdfReader(appendix)
if len(original.pages) != 4 or len(extra.pages) != 2:
    raise ValueError("Expected four archived pages and two additional results pages.")
writer = PdfWriter(clone_from=original)
writer.append(extra)
# The archived timestamps apply to the original four-page publication.
writer.metadata = {
    "/Title": "IntentForge Consistency Cases · Evaluation v1.0",
    "/Subject": "Archived offline evaluation, frozen hosted trials and independent application checks",
}
with tempfile.NamedTemporaryFile(dir=output.parent, delete=False) as temporary:
    pending = Path(temporary.name)
try:
    writer.write(pending)
    os.replace(pending, output)
finally:
    pending.unlink(missing_ok=True)
