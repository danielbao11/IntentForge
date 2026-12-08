"""Reconstruct the frozen historical package from its public source and original evidence."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

HERE=Path(__file__).resolve().parent

def read(p):
    return json.loads(p.read_bytes())
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def check(cmd,**kw):
    return subprocess.run(cmd,check=True,**kw)
def controlled(root, receipt):
    # Runs only checked-in Node test files named by the frozen receipt.
    # Unmeasured contextual checks are never substituted for a counted suite.
    for suite in receipt['suites']:
        paths=suite.get('testFiles')
        if not paths:
            continue
        for name in paths:
            assert re.fullmatch(r'tests/[\w.-]+\.test\.(?:ts|mjs)',name),name
            assert (root/name).is_file()
        p=check(['node','--test','--test-reporter=tap',*paths],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
        numbers={k:int(n) for k,n in re.findall(r'^# (tests|pass|fail|skipped) (\d+)$',p.stdout,re.M)}
        assert numbers.get('tests')==suite['total'] and numbers.get('pass')==suite['passed'] and numbers.get('fail')==0,(suite['name'],numbers)
    print('Verified the registered controlled test files with the current local Node runtime.')

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--repository',type=Path,default=HERE.parents[1])
    args=ap.parse_args()
    root=args.repository.resolve()
    frozen=read(HERE/'package-hashes.json')
    for name,checksum in frozen.items():
        assert sha(HERE/name)==checksum,name
    receipt=read(HERE/'historical.json')
    identity=read(HERE/'identity.json')
    testReceipt=read(HERE/'controlled.json')
    assert identity['candidate']['ref']==receipt['runtimeCommit']==testReceipt['runtimeCommit']
    assert all(receipt['gates'].values()) and receipt['controlledPreservationPassed'] and receipt['historicalPreservationPassed']
    with tempfile.TemporaryDirectory() as scratch:
        run=Path(scratch)/'result'
        check([sys.executable,'-B',HERE/'run.py','--evidence',root,'--prior-ref',identity['prior']['ref'],
               '--candidate',root,'--candidate-ref',receipt['runtimeCommit'],'--revision',receipt['revision'],'--legacy','--out',run])
        check([sys.executable,'-B',HERE/'seal.py',run,'--controlled',HERE/'controlled.json','--evidence',root,'--source',root])
        check([sys.executable,'-B',HERE/'report.py',run])
        for name in ['identity.json','summary.json','historical.json','legacy.json','RESULTS.md']:
            assert (run/name).read_bytes()==(HERE/name).read_bytes(),name
        for n,cohort in read(HERE/'cohort-index.json').items():
            assert sha(run/(n+'.json'))==cohort['gradedSha256'] and sha(run/(n+'.ndjson'))==cohort['derivedLedgerSha256'],n
        # The source archive replay pins the interpreter commit. Tests run in
        # the provided checkout and must use those same interpreter bytes.
        for filename,digest in identity['candidate']['files'].items():
            assert sha(root/filename)==digest,filename
        controlled(root,testReceipt)
    print('Verified frozen inputs, source identities, 4,320 fully paired observations, 732 archive cases and casewise gates.')

if __name__=='__main__':
    main()
