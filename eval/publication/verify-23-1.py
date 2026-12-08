"""Reproduce the four-runtime retrospective and its controlled checks without new inference."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
STUDY = ROOT / 'eval/interpreter-followup-23-1'
CONFIRMATION = ROOT / 'eval/source-intent-240'


def read(path):
    return json.loads(path.read_bytes())


def run(*args):
    subprocess.run(args, check=True, cwd=ROOT)


def main():
    index = read(STUDY / 'package-hashes.json')
    for name, expected in index.items():
        if hashlib.sha256((STUDY / name).read_bytes()).hexdigest() != expected:
            raise ValueError(f'Historical artifact differs: {name}')

    canonical = CONFIRMATION / 'historical.json'
    if canonical.read_bytes() != (STUDY / 'results/historical.json').read_bytes():
        raise ValueError('The 240-request lock and retrospective have different historical receipts')
    receipt = read(canonical)
    registered = read(CONFIRMATION / 'identity.json')
    if hashlib.sha256(canonical.read_bytes()).hexdigest() != registered['historicalReceiptSha256']:
        raise ValueError('Historical receipt differs from the preregistered 240 digest')
    candidate = receipt['runtimeCommit']
    if candidate != registered['sourceCommits']['candidate'] or receipt['candidateSourceGraphSha256'] != registered['sourceGraphs']['candidate']:
        raise ValueError('The retrospective and confirmation point to different candidate sources')
    for commit in {entry['commit'] for entry in receipt['comparisonSources'].values()}:
        run('git', 'merge-base', '--is-ancestor', commit, 'HEAD')

    with tempfile.TemporaryDirectory(prefix='intentforge-23-1-replay-') as tmp:
        replayed = Path(tmp) / 'replayed'
        run(sys.executable, '-B', STUDY / 'replay.py', '--repository', ROOT, '--candidate', ROOT,
            '--candidate-sha', candidate, '--output', replayed)
        for name, expected in receipt['resultDigests'].items():
            if hashlib.sha256((replayed / name).read_bytes()).hexdigest() != expected:
                raise ValueError(f'Casewise comparison failed to reproduce {name}')
        result = Path(tmp) / 'historical.json'
        run(sys.executable, '-B', STUDY / 'seal.py', '--run', replayed, '--controlled',
            STUDY / 'controlled.json', '--out', result)
        if result.read_bytes() != canonical.read_bytes():
            raise ValueError('Historical verdict did not reproduce')

        tested = Path(tmp) / 'independent-controlled.json'
        run(sys.executable, '-B', STUDY / 'controlled.py', '--repository', ROOT,
            '--candidate-sha', candidate, '--out', tested)
        old, new = read(STUDY / 'independent-controlled.json'), read(tested)
        # Node 24 patch versions can change between CI and the original machine.
        for record in (old, new):
            if not record.pop('node').startswith('v24.'):
                raise ValueError('Independent HTTP/SQLite checks require Node 24')
        if old != new:
            raise ValueError('The recorded test sources, outcomes or control counts differ')
    print('Verified all 5,196 disclosed cases and 77 source-pinned HTTP/SQLite controls.')


if __name__ == '__main__':
    main()
