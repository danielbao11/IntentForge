"""Verify the public ledger, both independent scores and generated report without any inference."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

if __name__=='__main__':
    study=Path(__file__).resolve().parent
    load=lambda name:json.loads((study/name).read_bytes())
    identity=load('identity.json')
    repo=study.parents[1]
    manifest=load('manifest.json')
    for name in ('manifest.json', *manifest['hashes']):
        original=subprocess.check_output(['git','-C',repo,'show',identity['preregistration']+':eval/source-intent-240/'+name])
        assert original==(study/name).read_bytes(),name
    subprocess.run([sys.executable,'-B',study/'freeze.py',repo,'--verify'],check=True)
    subprocess.run([sys.executable,'-B',study/'test_scorer.py'],check=True)
    for path,wanted in {**identity['frozenHashes'],**load('result-hashes.json')}.items():
        assert sha256((study/path).read_bytes()).hexdigest()==wanted,path
    assert sha256((study/'historical.json').read_bytes()).hexdigest()==identity['historicalReceiptSha256']
    assert all(load('historical.json')['gates'].values())
    subprocess.run(['node',study/'replay.mjs'],check=True)
    subprocess.run([sys.executable,'-B',study/'grade.py','--verify'],check=True)
    other=json.loads(subprocess.check_output([sys.executable,'-B',study/'independent.py',study,study/'outcomes.ndjson']))
    assert other==load('independent-results.json')
    scores=load('score.json')
    assert other['freshGatePassed']==scores['freshEligible']
    subprocess.run([sys.executable,'-B',study/'report.py','--verify'],check=True)
    print(json.dumps({'completed':other['completedObservations'],'releaseThresholdsMet':scores['freshEligible'],
                      'exactSupported':{a:c['validExact'] for a,c in scores['totals'].items()},
                      'wrongProposals':{a:c['wrong'] for a,c in scores['totals'].items()}},indent=2))
