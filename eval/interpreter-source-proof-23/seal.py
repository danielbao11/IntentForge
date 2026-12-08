"""Bind completed historical comparisons and controlled tests to one immutable runtime."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

from grade import read, module
from run import COHORTS, save, sha

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('result',type=Path)
    parser.add_argument('--controlled',type=Path,required=True)
    parser.add_argument('--evidence',type=Path,required=True)
    parser.add_argument('--source',type=Path,required=True)
    args=parser.parse_args()
    out=args.result
    identity=read(out/'identity.json')
    summary=read(out/'summary.json')
    extra=read(out/'legacy.json')
    controls=read(args.controlled)
    lock=identity['candidate']
    commit=lock['ref']
    assert len(commit)==40 and lock['revision']=='workshop-interpreter/23'
    source=module(args.evidence/'eval/interpreter-transfer-840/verify.py','source_lock')
    graph=source.interpreter_sources(args.source,commit)
    assert graph==lock['files']
    assert controls['runtimeCommit']==commit
    assert isinstance(controls['controlledChecksPassed'],bool)
    assert controls['suites'], 'No controlled tests recorded'
    passed=controls['controlledChecksPassed'] and all(s['passed']==s['total'] and s['total']>0 for s in controls['suites'])
    paired=summary['paired']
    legacy={}
    for base,old in extra.items():
        a,b=old['660'],old['72']
        legacy[base]={
            'scheduled':sum(r['scheduled'] for r in a.values())+b['scheduled'],
            'assessed':sum(r['assessed'] for r in a.values())+b['cases'],
            'unavailable':sum(len(r['unmatched']) for r in a.values())+len(b['unavailable']),
            'lostExact':sum(len(r['losses']) for r in a.values())+len(b['lost']),
            'newOrChangedWrong':sum(len(r['newWrong']) for r in a.values())+len(b['newWrong']),
        }
    assert set(legacy)=={'production','prior'}
    # The grade engine asserts all five reference totals independently on each
    # cohort, and verifies original output, code and receipts on matching arms.
    baselineCheck=True
    oldScores={r['study']:r for r in read(args.evidence/'eval/interpreter-remediation-22-3/results.json')['studies']}
    for study in summary['studies']:
        measured=read(out/(study+'.json'))
        for name,rev in [('prior','22.3'),('production','18.1')]:
            prev=oldScores[study]['counts'][rev]
            for newField,oldField in [('valid','valid'),('wrong','wrong'),('exact','exact'),('scheduled','total'),('supported','actionable')]:
                baselineCheck &= measured['totals'][name][newField]==prev[oldField]
    gates={
        'full4320':list(COHORTS)==summary['studies'] and all(s['assessed']==s['scheduled']==4320 and not s.get('unavailable',0) for s in summary['totals'].values()),
        'bothBaselineCountsReproduced':baselineCheck,
        'zeroNewWrongVs22_3':paired['prior']['newOrChangedWrong']==0,
        'zeroLostExactVs22_3':paired['prior']['lostExact']==0,
        'zeroNewWrongVs18_1':paired['production']['newOrChangedWrong']==0,
        'zeroLostExactVs18_1':paired['production']['lostExact']==0,
        'zeroCandidateProtected':summary['protectedEmissions']['candidate']==0,
        'bothLegacy732Complete':all(r['scheduled']==r['assessed']==732 and not r['unavailable'] for r in legacy.values()),
        'legacyZeroLossOrNewWrongVsBoth':all(not r['lostExact'] and not r['newOrChangedWrong'] for r in legacy.values()),
        'controlledChecksPassed':passed,
    }
    record={
        'design':'Development-set preservation checks. The candidate implementation was informed by some or all of the earlier published cases. No new native inference occurred.',
        'revision':lock['revision'],'runtimeCommit':commit,'candidateSourceGraphSha256':source.graph_hash(graph),
        'historicalPreservationPassed':all(v for k,v in gates.items() if k!='controlledChecksPassed'),
        'controlledPreservationPassed':passed,'gates':gates,
        'primary':{'cases':4320,'supported':2596,'totals':summary['totals'],'casewise':paired,'protected':summary['protectedEmissions']},
        'legacy':{'cases':732,'comparisons':legacy},
        'controlled':{'sha256':sha(args.controlled),'suites':controls['suites']},
        'sourceIdentitySha256':sha(out/'identity.json'),'summarySha256':sha(out/'summary.json'),'legacySha256':sha(out/'legacy.json'),
        'newNativeCalls':0,
    }
    save(out/'historical.json',record)
    print(sha(out/'historical.json'),gates)

if __name__=='__main__':
    main()
