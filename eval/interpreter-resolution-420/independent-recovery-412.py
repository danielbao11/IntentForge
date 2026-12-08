"""Independently verify the 420 repeat and the untouched 412 cases. Never accepts a partial ledger."""
import argparse
from collections import Counter
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import sys

def load(path):
    return json.loads(path.read_text())

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('holdout',type=Path)
    parser.add_argument('outcomes',type=Path)
    parser.add_argument('unexposed_ids',type=Path)
    parser.add_argument('--output',type=Path)
    parser.add_argument('--scorer',type=Path,default=Path(__file__).resolve().with_name('independent-score-420.py'))
    a=parser.parse_args(); h=a.holdout
    assert digest(a.scorer)=='b3f2abc90f6c101f15eb50f48c7df12d5353f7f1ce359ed5c7c47a667795889b'
    assert digest(a.unexposed_ids)=='4a81806b35da0905d712df4c99f613884d2ba25343d0c688d2821725948ec60b'
    ids=load(a.unexposed_ids)
    assert ids==[f'loom420-{i:03d}' for i in range(9,421)]
    spec=importlib.util.spec_from_file_location('independent_grader',a.scorer)
    g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
    full=json.loads(subprocess.check_output([sys.executable,str(a.scorer),str(h),str(a.outcomes)]))
    assert full['completedObservations']==840
    inputs={r['id']:r for r in load(h/'inputs.json')};gold={r['id']:r for r in load(h/'expected.json')};rows={}
    for line in a.outcomes.read_text().splitlines():
        row=json.loads(line);key=row['id'],row['arm']
        assert key not in rows
        rows[key]=row['result'].get('output') or {}
    arms=('previous','candidate')
    counts={arm:Counter() for arm in arms};new_wrong=[];lost=[];valid_gains=[];all_gains=[];wrong={arm:[] for arm in arms}
    for i in ids:
        e=gold[i]; actionable=e['kind']=='proposal'
        scored={}
        for arm in arms:
            out=rows[i,arm];exact,bad=g.rate(out,e,inputs[i]);scored[arm]=(exact,bad)
            counts[arm].update(cases=1,exact=exact,actionable=actionable,actionableExact=actionable and exact,wrong=bad,
                               proposals=out.get('kind')=='proposal')
            if bad:wrong[arm].append(i)
        (was,old_bad),(now,new_bad)=[scored[z] for z in arms]
        if was and not now:lost.append(i)
        if now and not was:
            all_gains.append(i)
            if actionable:valid_gains.append(i)
        if new_bad and (not old_bad or g.fingerprint(rows[i,'previous'])!=g.fingerprint(rows[i,'candidate'])):new_wrong.append(i)
    kind_counts=Counter(gold[i]['kind'] for i in ids)
    assert kind_counts=={'proposal':246,'clarification':84,'unsupported':82}
    net=counts['candidate']['actionableExact']-counts['previous']['actionableExact']
    fresh_subset_pass=net>=5 and not new_wrong and not lost
    result={'untouchedIdsSHA256':digest(a.unexposed_ids),'fullRunObservations':840,'fullFreshGatePassed':full['freshGatePassed'],
            'formerlyExposedIdsExcluded':8,'untouchedCases':len(ids),'untouchedObservations':2*len(ids),'untouchedKindCounts':kind_counts,
            'untouchedCounts':counts,'untouchedNetActionableExact':net,'untouchedLostCases':lost,'untouchedNewlyWrong':new_wrong,
            'untouchedWrongCases':wrong,'untouchedActionableGains':valid_gains,'untouchedAllGains':all_gains,
            'untouchedGatePassed':bool(fresh_subset_pass),'bothFreshGatesPassed':bool(full['freshGatePassed'] and fresh_subset_pass),
            'separateGateEvidenceRequired':full['separateGateEvidenceRequired']}
    output=json.dumps(result,indent=2)+'\n'
    if a.output:a.output.write_text(output)
    print(output,end='')

if __name__=='__main__':main()
