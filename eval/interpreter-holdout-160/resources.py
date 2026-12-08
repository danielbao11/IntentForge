"""Summarize physical inference use without double-counting replayed replies."""
import argparse
import json
import statistics
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('study', nargs='?', type=Path, default=Path(__file__).resolve().parent)
args = parser.parse_args()
rows = [json.loads(line) for line in (args.study / 'physical-responses.ndjson').read_text().splitlines() if line]
completed = [r for r in rows if r.get('raw')]
print(json.dumps({
    'physicalReservations': len(rows),
    'completedNativeCalls': len(completed),
    'promptTokens': sum(r['raw']['usage']['prompt_tokens'] for r in completed),
    'completionTokens': sum(r['raw']['usage']['completion_tokens'] for r in completed),
    'medianMs': round(statistics.median(r['ms'] for r in completed), 1) if completed else None,
    'totalPhysicalMs': round(sum(r['ms'] for r in completed), 1),
}, indent=2))
