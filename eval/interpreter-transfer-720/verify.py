"""Verify the frozen interpreter, public helper dependencies and sampling inputs."""
import hashlib
import json
from pathlib import Path
import posixpath
import re
import subprocess

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
IMPORT = re.compile(r'''(?:from\s*|(?:import|require)\s*\(\s*)["'](\.[^"']+)["']''')

def digest(data):
    return hashlib.sha256(data).hexdigest()

def git(repo, *args):
    return subprocess.check_output(['git', *args], cwd=repo)

def interpreter_sources(repo, commit):
    pending = {'server/ai.ts', 'worker/model-input.ts'}
    hashes = {}
    while pending:
        name = pending.pop()
        blob = git(repo, 'show', commit + ':' + name)
        hashes[name] = digest(blob)
        relative_imports = IMPORT.findall(blob.decode())
        for path in relative_imports:
            resolved = posixpath.normpath(posixpath.join(posixpath.dirname(name), path))
            if resolved not in hashes:
                pending.add(resolved)
    return dict(sorted(hashes.items()))

def graph_hash(sources):
    lines = [f'{p}:{h}' for p, h in sorted(sources.items())]
    return digest('\n'.join(lines).encode())

def verify():
    identity = json.loads((HERE / 'identity.json').read_text())
    manifest = json.loads((HERE / 'manifest.json').read_text())
    assert manifest['inputs'] == 720
    assert identity['manifestSha256'] == digest((HERE / 'manifest.json').read_bytes())
    for name, checksum in {**manifest['hashes'], **identity['frozenHashes']}.items():
        assert digest((HERE / name).read_bytes()) == checksum, name
    for name, checksum in identity['sharedHashes'].items():
        assert digest((REPO / name).read_bytes()) == checksum, name
    for arm, commit in [('previous', identity['previousSha']), ('candidate', identity['candidateCommit'])]:
        graph = interpreter_sources(REPO, commit)
        assert graph == identity['interpreterFiles'][arm], arm
        assert graph_hash(graph) == identity['sourceSha256'][arm], arm
    assert identity['historicalInterpreterSha256'] == identity['sourceSha256']['candidate']
    assert digest((HERE / 'historical.json').read_bytes()) == identity['historicalReceiptSha256']
    assert git(REPO, 'rev-parse', identity['candidateCommit']+'^{tree}').decode().strip() == identity['candidateTree']
    assert git(REPO, 'show', identity['previousSha']+':worker/model-input.ts') == git(REPO, 'show', identity['candidateCommit']+':worker/model-input.ts')
    print('Verified both interpreter import graphs, the archived preservation receipt, physical input settings and frozen study files.')

if __name__ == '__main__':
    verify()
