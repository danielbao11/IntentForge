"""Reproduce the disclosed 23.2 retrospective and the exact committed authority tests without inference."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

STUDY=Path(__file__).resolve().parents[1]/'interpreter-followup-23-2'
LOCK='aca638855a2323d5a0bd77db5f59a7ecbe519095'

def read(path):
    return json.loads(path.read_bytes())

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def check_controlled(repo, candidate, controlled, temp):
    project=temp/'controlled';project.mkdir()
    packed=temp/'runtime.tar'
    subprocess.run(['git','archive','--output',packed,candidate],cwd=repo,check=True)
    subprocess.run(['tar','-xf',packed,'-C',project],check=True)
    major=subprocess.check_output(['node','--version'],text=True).strip().split('.')[0]
    if major!='v24':raise ValueError('Use Node 24 for this historical comparison')
    for label,suite in controlled['suites'].items():
        files=sorted(suite['files'])
        for file,digest in suite['files'].items():
            if sha(project/file)!=digest:raise ValueError('Changed test source: '+file)
        original={'ordinary':'ordinary.log','scope-and-authority':'controlled-suite.log'}[label]
        if sha(STUDY/'controlled-logs'/original)!=suite['logSha256']:
            raise ValueError('Recorded controlled run differs: '+label)
        tests=[f for f in files if f!='package.json']
        if not tests or len(files)-len(tests)!=(label=='ordinary'):
            raise ValueError('Unexpected source list in controlled suite')
        result=subprocess.run(['node','--test','--test-reporter=tap',*tests],cwd=project,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        if result.returncode:
            print(result.stdout); result.check_returncode()
        counts={k:int(re.search('^# '+k+r' (\d+)\s*$',result.stdout,re.M)[1]) for k in ('tests','pass','fail','skipped','cancelled')}
        if counts!=suite['result']:raise ValueError(f'{label} test counts differ: {counts}')
        print(f"{label}: {counts['pass']}/{counts['tests']} passed",flush=True)

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--repository',type=Path,default=Path(__file__).resolve().parents[2])
    repo=ap.parse_args().repository.resolve()
    index=read(STUDY/'package-hashes.json')
    present={p.relative_to(STUDY).as_posix() for p in STUDY.rglob('*') if p.is_file() and '__pycache__' not in p.parts and p.name!='package-hashes.json'}
    if set(index)!=present:raise ValueError('Unexpected or missing files in release package')
    for n,expected in index.items():
        if sha(STUDY/n)!=expected:raise ValueError('Historical artifact differs: '+n)
    source=repo/'eval/source-intent-300'
    for name in ('identity.json','historical.json'):
        raw=subprocess.check_output(['git','show',LOCK+':eval/source-intent-300/'+name],cwd=repo)
        if raw!=(source/name).read_bytes():raise ValueError('Changed original confirmation lock: '+name)
    identity=read(source/'identity.json')
    receipt=read(STUDY/'results/historical.json')
    canonical=source/'historical.json'
    if sha(canonical)!=identity['historicalReceiptSha256'] or canonical.read_bytes()!=(STUDY/'results/historical.json').read_bytes():
        raise ValueError('Historical evidence differs from preregistration')
    candidate=receipt['runtimeCommit']
    if (candidate,receipt['candidateSourceGraphSha256'])!=(identity['sourceCommits']['candidate'],identity['sourceGraphs']['candidate']):
        raise ValueError('Study source mismatch')
    for origin in receipt['comparisonSources'].values():
        subprocess.run(['git','merge-base','--is-ancestor',origin['commit'],'HEAD'],cwd=repo,check=True)
    def run(name,*args):
        subprocess.run([sys.executable,'-B',STUDY/name,'--repository',repo,*args],cwd=repo,check=True)
    with tempfile.TemporaryDirectory(prefix='intentforge-23-2-history-') as td:
        temp=Path(td);out=temp/'replayed'
        run('replay.py','--candidate',repo,'--candidate-sha',candidate,'--output',out)
        for name,digest in receipt['resultDigests'].items():
            if sha(out/name)!=digest:raise ValueError(f'Casewise historical comparison changed: {name}')
        changes=temp/'case-changes.json'
        run('changes.py','--run',out,'--out',changes)
        if changes.read_bytes()!=(STUDY/'results/case-changes.json').read_bytes():
            raise ValueError('Per-target and original 240-case comparisons changed')
        sealed=temp/'historical.json'
        run('seal.py','--candidate',repo,'--run',out,'--controlled',STUDY/'controlled.json','--out',sealed)
        if sealed.read_bytes()!=canonical.read_bytes():raise ValueError('Historical gate did not reproduce')
        check_controlled(repo,candidate,read(STUDY/'controlled.json'),temp)
    print('Reproduced 5,436 disclosed cases and the source-bound 13 focused and 385 ordinary tests; zero native calls.')
if __name__=='__main__':main()
