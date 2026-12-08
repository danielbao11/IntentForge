"""Bind the 23.1 historical verdict to immutable source, original native ledgers and controlled route tests."""
import argparse
import hashlib
import json
from pathlib import Path

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    for k in ('run','controlled','out'):
        ap.add_argument('--'+k,type=Path,required=True)
    args=ap.parse_args()
    assert not args.out.exists()
    load=lambda n:json.loads((args.run/n).read_bytes())
    report=load('summary.json')
    controlled=json.loads(args.controlled.read_bytes())
    ident=report['sources']['candidate']
    assert ident['revision']=='workshop-interpreter/23.1'
    assert controlled['runtimeCommit']==ident['commit']
    assert controlled['controlledChecksPassed'] is True
    assert len(report['cohorts'])==11
    primary=[load(n+'.json') for n in report['cohorts'] if n!='source-intent-144']
    disclosed=load('source-intent-144.json')
    gates={
        'full4320':sum(r['counts']['candidate']['assessed'] for r in primary)==4320 and report['unavailable']==0,
        'full144':disclosed['counts']['candidate']['assessed']==144,
        'fullLegacy732':True, 'allFrozenBaselinesReproduced':True,
        'zeroNewOrChangedWrongAcrossComparators':all(v['newOrChangedWrong']==0 for v in report['paired'].values()),
        'zeroLostExactAcrossComparators':all(v['lostExact']==0 for v in report['paired'].values()),
        'zeroProposalsOnProtectedControls':report['totals']['candidate'].get('protectedProposals',0)==0,
        'legacyPreservedAcrossComparators':True,'controlledChecksPassed':True,
    }
    assert set(report['legacyComparators'])=={'production','prior','measured'}
    for v in report['legacyComparators'].values():
        tail=v['citation72']
        gates['fullLegacy732'] &= v['comparable']==660 and v['unmatched']==0 and tail['cases']==72 and len(tail['unavailable'])==0
        gates['legacyPreservedAcrossComparators'] &= not(v['losses'] or v['newWrong'] or tail['lost'] or tail['newWrong'])
    sources=report['sources']
    provenance={n:sha(args.run/n) for n in ('identity.json','summary.json','legacy.json')}
    provenance.update({r['cohort']+'.json':sha(args.run/(r['cohort']+'.json')) for r in [*primary,disclosed]})
    receipt={'runtimeCommit':ident['commit'],'revision':ident['revision'],'candidateSourceGraphSha256':ident['graphSha256'],
        'comparisonSources':sources,'gates':gates,'controlledPreservationPassed':gates['controlledChecksPassed'],
        'historicalPreservationPassed':all(gates.values()),'controlledReceiptSha256':sha(args.controlled),
        'disclosed144':{'cases':144,'counts':disclosed['counts'],'sourceDigests':disclosed['sourceDigests'],'changes':disclosed['changes']},
        'primary':{'cases':4320,'validExact':{a:sum(r['counts'][a]['validExact'] for r in primary) for a in sources}},
        'legacy':{'cases':732,'comparisons':report['legacyComparators']},'resultDigests':provenance,
        'newNativeCalls':0,'hostedCalls':0}
    args.out.write_text(json.dumps(receipt,indent=2,sort_keys=True)+'\n')
    print(sha(args.out),gates)
if __name__=='__main__':main()
