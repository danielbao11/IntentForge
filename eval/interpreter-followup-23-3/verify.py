"""Reproduce both retrospective repairs, the original 23.3 regression and all three pairwise comparisons."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import tempfile

METHOD=Path(__file__).resolve().parent
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repository',type=Path,default=METHOD.parents[1])
    repo=parser.parse_args().repository.resolve()
    receipt=json.loads((METHOD/'receipt.json').read_bytes())
    for n,h in receipt['sha256'].items():
        if sha256((METHOD/n).read_bytes()).hexdigest()!=h:raise ValueError('Changed published evidence: '+n)
    original=json.loads((METHOD/'original300.json').read_bytes())
    if original['original']!=receipt['original300Commit']:raise ValueError('Original 300 source mismatch')
    def run(method,*args):
        subprocess.run([sys.executable,'-B',METHOD/method,'--repository',repo,*args],cwd=repo,check=True)
    with tempfile.TemporaryDirectory(prefix='workshop-retrospective-') as temp:
        tmp=Path(temp)
        baseline=tmp/'original-23-2'
        run('replay.py','--original-300',receipt['original300Commit'],'--baseline-only','--output',baseline)
        for rev,key in [('23.3','first'),('23.3.1','second')]:
            folder=tmp/key
            run('replay.py','--candidate',repo,'--candidate-sha',receipt[key+'Commit'],'--revision','workshop-interpreter/'+rev,
                '--original-300',receipt['original300Commit'],'--baseline-cache',baseline,'--output',folder)
            if (folder/'results.json').read_bytes()!=(METHOD/(key+'-vs-23-2.json')).read_bytes():
                raise ValueError(f'{rev} comparison with 23.2 changed')
        paired=tmp/'paired.json'
        run('compare-corrections.py','--first',tmp/'first','--second',tmp/'second','--out',paired)
        if paired.read_bytes()!=(METHOD/'second-vs-first.json').read_bytes():raise ValueError('Pairwise correction evidence changed')
        first=json.loads((tmp/'first/results.json').read_bytes())
        del first['historicalPreservationPassed']
        for k in ('allCaseExactLosses','allCaseNewOrChangedWrong'):del first['outcomes'][k]
        raw=(json.dumps(first,indent=2,sort_keys=True)+'\n').encode()
        if sha256(raw).hexdigest()!=receipt['unalteredFirstRunSha256']:
            raise ValueError('The original pre-correction receipt differs')
    print('Reproduced all three pairwise comparisons on 5,736 disclosed cases, including the five original protected proposals and the transfer/t05 regression. No new native requests.')
if __name__=='__main__':main()
