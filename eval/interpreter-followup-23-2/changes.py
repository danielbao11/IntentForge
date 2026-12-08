"""Summarize comparable supported edits by target without reading an undisclosed case."""
from collections import Counter
from pathlib import Path
import argparse
import json

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for n in ['run','repository','out']:parser.add_argument('--'+n,type=Path,required=True)
    a=parser.parse_args()
    read=lambda p:json.loads(p.read_bytes())
    s=read(a.run/'summary.json')
    assert s['cohorts'][-2:]==['source-intent-144','source-intent-240']
    assert set(s['cohorts'][:-2])=={'interpreter-holdout-160','interpreter-confirmation-200','interpreter-citation-240','interpreter-resolution-300','interpreter-resolution-360','interpreter-resolution-420','interpreter-resolution-480','interpreter-confirmation-600','interpreter-transfer-720','interpreter-transfer-840'}
    keys=['gainedValid','lostExact','newOrChangedWrong','resolvedWrong','unchangedWrong']
    totals={};deltas={}; examples={}
    for cohort in s['cohorts']:
        result=read(a.run/(cohort+'.json'))
        inputs={r['id']:r for r in read(a.repository/'eval'/cohort/'expected.json')}
        for arm in ['production','retained']:
            for kind in keys:
                for ident in result['changes'][arm][kind]:
                    case=inputs[ident]
                    target=case.get('op',{}).get('target') or case.get('op',{}).get('op') or case['kind']
                    totals.setdefault(arm,{}).setdefault(target,Counter())[kind]+=1
                    deltas.setdefault(cohort,{}).setdefault(arm,{}).setdefault(target,{}).setdefault(kind,[]).append(ident)
        if cohort=='source-intent-240':
            reason=result['changes']['retained']; cases=set().union(*(reason[k] for k in keys))
            for line in (a.run/(cohort+'.ndjson')).read_bytes().splitlines():
                row=json.loads(line)
                if row['id'] not in cases or row['arm'] not in ('production','retained','candidate'):continue
                x=examples.setdefault(row['id'],{'oracle':inputs[row['id']]})
                x[row['arm']]={'available':row['available'],'output':row.get('output'),'code':row.get('code'),'physicalReceiptIds':row['nativeReceipts']}
    answer={'modernCases':4704,'comparisons':totals,'changeIdsByCohort':deltas,'disclosed240ChangedOrStillWrong':examples}
    with a.out.open('x') as f:f.write(json.dumps(answer,sort_keys=True,indent=2)+'\n')
if __name__=='__main__':main()
