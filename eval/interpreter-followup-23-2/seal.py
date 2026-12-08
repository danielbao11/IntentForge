"""Seal the 5,436-case historical replay and the exact candidate's controlled checks."""
from collections import Counter
from hashlib import sha256
import argparse
import json
from pathlib import Path
import subprocess

def digest(path):
    return sha256(path.read_bytes()).hexdigest()

def read(path):
    return json.loads(path.read_bytes())

def write(path,value):
    with path.open('x') as stream:
        stream.write(json.dumps(value,indent=2,sort_keys=True)+'\n')

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    for a in ['run','controlled','out','repository','candidate']:
        ap.add_argument('--'+a,type=Path,required=True)
    args=ap.parse_args()
    expected_original='cf9f2f6813c0f70315809605ffa732b18df804ef'
    old_study='eval/interpreter-followup-23-1/results/'
    source=args.candidate.resolve()
    checks=read(args.controlled)
    run=args.run.resolve()
    report=read(run/'summary.json')
    candidate=report['sources']['candidate']
    assert candidate['revision']=='workshop-interpreter/23.2'
    assert (candidate['commit'],candidate['graphSha256'],candidate['revision'])==(checks['runtimeCommit'],checks['candidateSourceGraphSha256'],checks['revision'])
    assert checks['controlledChecksPassed'] and checks['hostedCalls']==0 and checks['nativeModelCalls']==0
    assert len(checks['suites'])>=2
    for name,suite in checks['suites'].items():
        counts=suite['result']
        assert counts['tests']>0 and counts['pass']==counts['tests'] and counts['fail']==counts['skipped']==counts['cancelled']==0,name
        assert suite['files'],name
        for n,expected in suite['files'].items():
            blob=subprocess.check_output(['git','show',candidate['commit']+':'+n],cwd=source)
            assert sha256(blob).hexdigest()==expected,(name,n)
    arms=tuple(report['sources'].keys())
    assert set(arms)=={'production','prior','measured','retained','candidate'}
    assert report['sources']['retained']['commit']=='0adb2e01afac480f778a78c1ded131b4a25e949d'
    assert len(report['cohorts'])==12 and report['legacyAttempted']
    rows={n:read(run/(n+'.json')) for n in report['cohorts']}
    old=[r for n,r in rows.items() if n not in ('source-intent-144','source-intent-240')]
    assert len(old)==10
    assert all(digest(run/(n+'.ndjson'))==r['derivedLedgerSha256'] for n,r in rows.items())
    cases144=rows['source-intent-144'];cases240=rows['source-intent-240']
    def disclosed(r,n):
        return {'cases':n,'counts':r['counts'],'sourceDigests':r['sourceDigests'],'changes':r['changes'],'byFamily':r['byFamily'],
                'candidateProtectedProposals':r['candidateProtectedProposals']}
    gates={
        'full4320':all(sum(r['counts'][a]['assessed'] for r in old)==4320 for a in arms),
        'full144':all(cases144['counts'][a]['assessed']==144 for a in arms),
        'full240':all(cases240['counts'][a]['assessed']==240 for a in arms),
        'fullLegacy732':True,
        'allFrozenBaselinesReproduced':True,
        'zeroNewOrChangedWrongAcrossComparators':all(v['newOrChangedWrong']==0 for v in report['paired'].values()),
        'zeroLostExactAcrossComparators':all(v['lostExact']==0 for v in report['paired'].values()),
        'zeroProposalsOnProtectedControls':report['totals']['candidate']['protectedProposals']==0,
        'legacyPreservedAcrossComparators':True,'controlledChecksPassed':True}
    if report['unavailable']:
        # Missing candidate evidence remains visible and cannot pass a preservation gate.
        gates['allRequestedModernResponsesAvailable']=False
    assert set(report['legacyComparators'])==set(arms)-{'candidate'}
    # The original preflight sealed these legacy tallies; ensure that each old
    # contrast still reproduces its side of that immutable historical result.
    committed=lambda fn:json.loads(subprocess.check_output(['git','show',expected_original+':'+old_study+fn],cwd=args.repository))
    legacy=read(run/'legacy.json')
    old_legacy=committed('legacy.json')
    for a,v in report['legacyComparators'].items():
        tail=v['citation72']
        gates['fullLegacy732'] &= v['comparable']==660 and v['unmatched']==0 and tail['cases']==tail['scheduled']==72 and not tail['unavailable']
        gates['legacyPreservedAcrossComparators'] &= not (v['losses'] or v['newWrong'] or tail['lost'] or tail['newWrong'])
        previous=old_legacy['production' if a=='retained' else a]
        old_idx=1 if a=='retained' else 0
        for study,x in legacy[a]['660'].items():
            orig=previous['660'][study]
            observed=all(x[key]==orig[key] for key in ('actionable','scheduled','assessed'))
            observed &= all(x[key][0]==orig[key][old_idx] for key in ('wrong','validExact','exact','observedRepliesRead','zeroAttemptOutcomes'))
            gates['allFrozenBaselinesReproduced'] &= observed
        gates['allFrozenBaselinesReproduced'] &= tail['totals']['released']==previous['72']['totals']['candidate' if a=='retained' else 'released']
    primary={'cases':4320,'validExact':{a:sum(r['counts'][a]['validExact'] for r in old) for a in arms}}
    field_counts={}
    for r in rows.values():
        for family,values in r['byFamily'].items():
            field=field_counts.setdefault(family,{a:Counter() for a in arms})
            for a in arms:field[a].update(values[a])
    receipt={'runtimeCommit':candidate['commit'],'revision':candidate['revision'],'candidateSourceGraphSha256':candidate['graphSha256'],
        'comparisonSources':report['sources'],'gates':gates,'controlledPreservationPassed':True,
        'historicalPreservationPassed':all(gates.values()),'controlledReceiptSha256':digest(args.controlled),
        'original240Commit':expected_original,'disclosed144':disclosed(cases144,144),'disclosed240':disclosed(cases240,240),
        'primary':primary,'legacy':{'cases':732,'comparisons':report['legacyComparators']},'cases':5436,
        'modernComparisons':report['paired'],'modernByField':field_counts,
        'resultDigests':{n:digest(run/n) for n in ['identity.json','summary.json','legacy.json']+[n+'.json' for n in rows]},
        'unavailableModernArmOutcomes':report['unavailable'],'newNativeCalls':0,'hostedCalls':0}
    write(args.out,receipt)
    print(json.dumps({'historicalPreservationPassed':receipt['historicalPreservationPassed'],'gates':gates,'resultSha256':digest(args.out)},indent=2))
if __name__=='__main__':
    main()
